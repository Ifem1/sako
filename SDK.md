# Integrating Sako on Stellar Testnet

The repository exports a small typed ES-module interface at `sdk/index.mjs`. It is versioned with this project, not distributed as a third-party npm package. Install the pinned dependency with `npm ci` and use Node 22 or newer. The default RPC endpoint and pinned contract version references are exposed through the modules and `release`. Do not target mainnet. All amounts use integer stroops (`bigint`; seven decimals), not floating point.

- `createOrder` creates a protected quote. `verifyQuote` and `readOrder` compare a shared manifest with the loaded contract and chain data before returning state.
- `submitOrderAction` supports supplier acceptance, contributions, the fulfillment reference, buyer approval and refunds. The qualifying approval triggers settlement on-chain; there is no separate arbitrary payout call.
- `quoteStorageRecovery` and `restoreStorage` are separate from payment actions. Require explicit approval of the exact scope and fee. Actual archived restoration may be unavailable; see [Storage recovery](STORAGE_RECOVERY.md).
- `verifyInvocation` checks a specific successful contract invocation. It is not proof of delivery or an amount check. Use the [ledger evidence verifier](EVIDENCE.md) for payment and refund amounts.
- In signed integrations, persist the `onPending` transaction hash and expiry **before** broadcasting. On timeout or ambiguous transport, check the original hash; do not issue an automatic second transaction. Keep external signer secrets outside your application when possible.

```sh
npm ci
node examples/read-verified-orders.mjs
# Optional, creates one fee-only Testnet quote via an in-memory faucet account:
SAKO_TESTNET_WRITE=1 node examples/create-protected-testnet.mjs ./testnet-pending.json
```

The read example uses real orders and does not sign. The signed example uses no real money and does not accept or fund the quote. Its local reference contains only the public hash and expiry; the disposable signing key is never saved or displayed. This is a first-party integration example, not third-party adoption.

Verified integration execution: [quote creation](https://stellar.expert/explorer/testnet/tx/f798109bc88623ef38006511844a25e3b5ef6b8b8fc9bb21ea9008d8941ffbb8), order `CCHQPT5H6XM3FEIZDIX6YF527DN3X4RDOBGCZ52VHHXGBNXAFU4K7R36`. A public read confirmed `AwaitingAcceptance` and zero deposited. The read example also verified a historical payout approval on its expected contract.

## Complete protected lifecycle example

The optional bounded integration creates one isolated Testnet quote per invocation, uses one official Friendbot request, and funds two secondary disposable wallets from the first. The organizer also contributes. Use a **new empty path** per run; wallets are in memory only. Nothing runs on import, and no wallet recovery material is written. The example writes transaction hashes and expiry to an append-only public journal before submission and stops on uncertainty; never automatically repeat a pending operation.

```sh
SAKO_TESTNET_WRITE=1 node examples/protected-lifecycle-testnet.mjs settlement ./sako-testnet-settlement
node examples/verify-sdk-lifecycle-testnet.mjs ./sako-testnet-settlement/public-journal.jsonl
```

Use `funding-timeout` or `fulfillment-timeout` instead of `settlement` to test the refund path. Each takes a few minutes because it waits for Stellar ledger time to pass the deadline. The journal includes the deployed order ID/version, explorer links, verified call order and amounts, exact fee stroops, live account-balance snapshots, and reconciliation. It also labels SDK authorization refusals separately; these are not claimed to be failed on-chain transactions. The independent reader rereads the public envelopes, fees, asset events and terminal order state within the provider's retention window.

## Official USDC

Use `readOfficialUsdcTrustline(address)` for a public balance and `createOfficialUsdcTrustline(signer, {onPending})` for the exact official trustline only after the user reviews the fee and reserve. It never modifies an existing trustline or funds the wallet. The protected SDK accepts an explicit V3 manifest with `asset: "USDC"`. The digest includes the asset and the V3 code hash pins the official Circle Stellar Testnet issuer/SAC. Use seven-decimal integer asset units just as for XLM stroops; never add amounts across assets. Fees remain native test XLM. See [official asset setup and receipts](USDC.md). Native XLM remains the default, and archive recovery accepts explicit version 3 for USDC or version 2 for XLM.
