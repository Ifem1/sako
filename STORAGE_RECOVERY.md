# Protected order storage recovery

Sako's contracts use Stellar persistent storage. An on-chain record can leave the active ledger after its lifetime expires, and a plain missing lookup does not establish why. Sako never treats a generic missing lookup, a Testnet reset, a preflight failure, or archived state as a verified zero. An authoritative invocation of the pinned contract's `participant` method can report `None` for a genuinely absent record.

## Optional SDK flow

1. Call `quoteStorageRecovery({orderId, source, participant, version})` from the SDK with the connected **Stellar Testnet** wallet public key as `source`; omit `participant` to inspect the order itself, or make `participant` the same public key to inspect that wallet's record. Use version `2` for protected XLM or `3` for protected official Testnet USDC. The default stays `2` for existing SDK clients. This is an unsigned probe.
2. A `kind: 'archive-restore'` result is a short-lived quote with the payer, order, exact storage labels, fee in stroops, expiry, and unsigned transaction hash. It is not a signed or submitted transaction. If the result is `readable`, `not-recorded`, or `unavailable`, there is no action to sign.
3. Show the exact quote and ask for a separate confirmation. Use `restoreStorage(plan, {signer, authorize, onPending, onFinal})`; the approval callback must return literal `true` only after the user reviews the fee and approves restoration. The signer must still approve the exact transaction. Restoration is a separate operation and cannot send funds to an order, pay a supplier, or claim a refund. Testnet fees may be charged.
4. Save the transaction hash through `onPending` before sending. When Stellar confirms it, refresh both the order and participant separately. An uncertain submission must be checked by hash rather than retried automatically.

The SDK handles both older RPC `restorePreamble` notifications and current auto-restore indices. It uses a fresh simulation of the explicit `RestoreFootprint` operation, not a payment call's fee quote. Only ledger keys for the configured version's WASM, this order's instance, and (optionally) the connected wallet's record may be restored; any unverified or extra keys, Mainnet RPC, or a fee above 10 test XLM are rejected. The approved transaction's network, source, body and fee must match the returned signature. The protected order page exposes this separate review for both versions. A funded temporary wallet, an unlocked and funded encrypted Sako wallet, or a connected compatible extension can sign the exact reviewed storage transaction. Direct single-key signing is supported; custom account/multisig flows are outside this release.

Expected persistent entries may still fail to restore if the RPC and history archive cannot service the request, fee exceeds the safety cap, dependencies are missing, or the Testnet resets. The protocol cannot reconstruct erased Testnet history. A local test verifies TTL maintenance, and deterministic SDK tests exercise legacy and current archive indications, scoped fees, signature checks, and uncertain submission; no genuine archived-entry restoration was signed or recorded for this release. A payment or refund is never silently retried as part of recovery.

Official references: [Stellar storage types](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage), [restore footprint](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations#restore-footprint), [CAP-0066 archive index specification](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0066.md).

## Reproduce the expired-record boundary locally

With Node.js and the same Rust toolchain used by the contract tests:

```sh
npm ci
node scripts/verify-local-archive-fixture.mjs --v2
node scripts/verify-local-archive-fixture.mjs --v3
```

The script reads the exact selected WASM from Stellar Testnet (or accepts the exact local bytes via `SAKO_RECOVERY_WASM`) and verifies its SHA-256 before running it in the SDK's Soroban test host. The V3 fixture uses the official Stellar USDC asset identity in the local host, and checks that a restored-metadata member can claim their exact deposit once, with zero residual escrow and no supplier payment. A signed-in wallet, funds, writes to Testnet, and a public deployment are not needed. The real contract first records 41 units in a local fixture. Its order remains readable, a never-recorded participant explicitly returns `None`, and advancing the ledger past the fixture's participant lifetime causes the host to reject that archived record. A second local snapshot emulates restored TTL metadata and invokes the same WASM to confirm the contribution, approval, and refund state are unchanged. The test host does not execute a real `RestoreFootprint` transaction: the second snapshot is intentional test setup and establishes no network restoration or fee outcome.

A bounded read at Testnet ledger 6,368,258 observed both known protected order instances and the pinned WASM live through ledger 6,595,309, and all four known contributor records live through at least ledger 6,485,815. The older verified sample was also live. There was no legitimate archived Sako fixture to restore in that check, so no restoration was signed or sent.

### Fresh disposable instance TTL

At observed ledger 6,371,634, the new [encrypted-backup test order](evidence/encrypted-backup-testnet.json) showed its instance live through ledger **6,492,570**. The shared V2 WASM was separately live through **6,595,309**. The fresh order has no member deposits and is not a deadline guarantee or full archival fixture. Recheck by ledger rather than force expiry on a judge order. A recorded TTL is not a restoration.


### V3 signed-execution boundary

At Testnet ledger **6,372,819**, an unsigned V3 probe found the published USDC payout order's instance and known WASM both live through ledger **6,571,867**. The order read succeeded; the organizer wallet, which never contributed, independently returned no member record. No restoration was necessary, signed, or broadcast. No existing evidence was altered. Live TTL and a successful read are not proof of archive restoration. Controlled V3 tests verify exact version scope, explicit fee review, local signing, and no financial action; wait for an isolated archived fixture to verify an actual network restoration.

A separate, freshly created hosted Testnet fixture was inspected at ledger **6,372,832** without signing or writes: its instance remained live through **6,493,784**, its V3 WASM through **6,571,867**, and the organizer’s never-recorded contribution was affirmatively absent. No immediate disposable archive was available for a live restoration.

## December 22 recheck

[Fresh RPC ledger record and exact deployed WASM fixture verification](evidence/ARCHIVE-VERIFICATION-2026-12-22.md) confirm that both disposable instances remained live at ledger 6,380,797. Both controlled V2/V3 host fixtures passed again. To repeat the read-only TTL inspection, run `node scripts/inspect-archive-ttl.mjs` after `npm ci`. It reports live entries and distinguishes a missing entry from authoritative archival indications. No live restore was warranted.

A separate, confirmed, storage-only [TTL maintenance receipt](https://stellar.expert/explorer/testnet/tx/502bb7c5d0cd20e1ed53b0b3a38dfd5f4ddea4564d7595583e237e1e5af9ab8f) extended the four at-risk historical V2 participant entries through ledger 6,580,837. Their values were unchanged, fee was 0.0708201 test XLM and no payments were made. This preserves the existing judge data; it is not archival restoration. [Exact before/after records](evidence/ttl-maintenance-report.json).
