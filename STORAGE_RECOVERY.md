# Protected order storage recovery

Sako's contracts use Stellar persistent storage. An on-chain record can leave the active ledger after its lifetime expires, and a plain missing lookup does not establish why. The release candidate never treats a generic missing lookup, a Testnet reset, a preflight failure, or archived state as a verified zero. An authoritative invocation of the pinned contract's `participant` method can report `None` for a genuinely absent record.

## Optional SDK flow

1. Call `prepareProtectedRestore({orderId, source, participant})` with the connected **Stellar Testnet** wallet public key as `source`; omit `participant` to inspect the order itself, or make `participant` the same public key to inspect that wallet's record. This is an unsigned probe.
2. A `kind: 'archive-restore'` result is a short-lived quote with the payer, order, exact storage labels, fee in stroops, expiry, and unsigned transaction hash. It is not a signed or submitted transaction. If the result is `readable`, `not-recorded`, or `unavailable`, there is no action to sign.
3. Show the exact quote and ask for a separate confirmation. Use `submitProtectedRestore(plan, {signer, authorize, onPending, onFinal})`; the approval callback must return literal `true` only after the user reviews the fee and approves restoration. The signer must still approve the exact transaction. Restoration is a separate operation and cannot send funds to an order, pay a supplier, or claim a refund. Testnet fees may be charged.
4. Save the transaction hash through `onPending` before sending. When Stellar confirms it, refresh both the order and participant separately. An uncertain submission must be checked by hash rather than retried automatically.

The SDK handles both older RPC `restorePreamble` notifications and current auto-restore indices. It uses a fresh simulation of the explicit `RestoreFootprint` operation, not a payment call's fee quote. Only ledger keys for the configured version's WASM, this order's instance, and (optionally) the connected wallet's record may be restored; any unverified or extra keys, Mainnet RPC, or a fee above 10 test XLM are rejected. The approved transaction's network, source, body and fee must match the returned signature. Direct single-key signing is supported; custom account/multisig flows are outside this release.

Expected persistent entries may still fail to restore if the RPC and history archive cannot service the request, fee exceeds the safety cap, dependencies are missing, or the Testnet resets. The protocol cannot reconstruct erased Testnet history. A local test verifies TTL maintenance, and deterministic SDK tests exercise legacy and current archive indications, scoped fees, signature checks, and uncertain submission; no genuine archived-entry restoration was signed or recorded for this release. A payment or refund is never silently retried as part of recovery.

Official references: [Stellar storage types](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage), [restore footprint](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations#restore-footprint), [CAP-0066 archive index specification](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0066.md).

## Reproduce the expired-record boundary locally

With Node.js and the same Rust toolchain used by the contract tests:

```sh
npm ci
node scripts/verify-local-archive-fixture.mjs
```

The script reads the exact V2 WASM from Stellar Testnet (or accepts the exact local bytes via `SAKO_RECOVERY_WASM`) and verifies its SHA-256 before running it in the SDK's Soroban test host. A signed-in wallet, funds, writes to Testnet, and a public deployment are not needed. The real contract first records 41 units in a local fixture. Its order remains readable, a never-recorded participant explicitly returns `None`, and advancing the ledger past the fixture's participant lifetime causes the host to reject that archived record. A second local snapshot emulates restored TTL metadata and invokes the same WASM to confirm the contribution, approval, and refund state are unchanged. The test host does not execute a real `RestoreFootprint` transaction: the second snapshot is intentional test setup and establishes no network restoration or fee outcome.

A bounded read at Testnet ledger 6,368,258 observed both known protected order instances and the pinned WASM live through ledger 6,595,309, and all four known contributor records live through at least ledger 6,485,815. The older verified sample was also live. There was no legitimate archived Sako fixture to restore in that check, so no restoration was signed or sent.

### Fresh disposable instance TTL

At observed ledger 6,371,634, the new [encrypted-backup test order](evidence/encrypted-backup-testnet.json) showed its instance live through ledger **6,492,570**. The shared V2 WASM was separately live through **6,595,309**. The fresh order has no member deposits and is not a deadline guarantee or full archival fixture. Recheck by ledger rather than force expiry on a judge order. A recorded TTL is not a restoration.
