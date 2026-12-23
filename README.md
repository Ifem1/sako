# Sako

**Buy together. Pay only when the agreed conditions are met.**

A group trip fell through after some friends had already sent money. Getting their contributions back meant chasing the organizer. Sako puts the rules for a shared purchase in a Soroban smart contract instead of leaving everyone’s money with one person.

[Open Sako](https://sako-group-orders.vercel.app/) · [Try the judge walkthrough without a wallet](https://sako-group-orders.vercel.app/judge) · [Independently verify the Testnet receipts](EVIDENCE.md) · [Submitted demo and exact receipt map](DEMO_EVIDENCE.md)

## Try protected settlement in 30 seconds

[Open the live interactive homepage demo](https://sako-group-orders.vercel.app/#order) to rehearse full funding held in escrow, premature approval rejection, sufficient weighted approval, and separate individual refunds using simulated credits only. The original standard mode is still accessible. The [demo walkthrough](HOMEPAGE_DEMO.md) describes the exact sequence and the [judge page](https://sako-group-orders.vercel.app/judge) links genuine Stellar Testnet receipts. The interactive demo is live; alternatively run the local demo as described below.

## How a protected order works

1. **Organizer:** create a quote with the items, supplier’s public Stellar address, funding target and deadlines. Share the link. Anyone can inspect the verified terms without connecting a wallet.
2. **Supplier:** verify and sign acceptance of those exact terms. They cannot be changed after the order is created.
3. **Contributors:** chip in with one payment or several installments. Reaching the target holds the funds in Soroban; it does not pay the supplier.
4. **Settlement:** after the supplier declares fulfillment, contributors must meet the **immutable contribution-weighted approval requirement** (strict majority by default). The qualifying approval pays only the supplier recorded in the quote.
5. **Refunds:** if funding or approval misses its cutoff before settlement, each contributor can sign a separate claim for their own payment. The organizer cannot claim another person’s refund.

Protected orders support **test XLM** and **official Circle test USDC**. The live Testnet application offers three choices for native XLM: original strict majority, V4 at least two-thirds or V4 unanimity; V2 XLM and V3 USDC retain strict majority. The chosen rule is locked on-chain and included in the verified shared terms. [V4 signed proof and exact thresholds](contract-v4/README.md). Higher thresholds may increase the chance of supplier non-payment if contributors withhold approval; there is no independent dispute resolver. The homepage simulation and submitted video are the original strict-majority teaching examples. [USDC setup and issuer details](USDC.md). The earlier Standard mode remains XLM-only and pays immediately when fully funded.

## Verify the exact boundary

An isolated, faucet-funded [adversarial Testnet experiment](evidence/ADVERSARIAL_PROOF.md) demonstrated that an exact 50% approval holds the full 10 test XLM; after the cutoff, two contributors each claimed 5 and escrow returned to zero. Early approval, supplier self-approval and repeat refund were rejected during unsigned RPC preflight (not failed on-chain broadcasts). This is an engineering check, not user adoption. The new [copyable order summary](SETTLEMENT_SUMMARY.md) shows the actual recorded order state, threshold, deadlines and principal with a dated snapshot.

## Try it

- **No wallet:** [open the judge page](https://sako-group-orders.vercel.app/judge). Try a simulated installment, then inspect real paid and refunded Testnet orders in both assets. Each genuine case links to independent ledger receipts.
- **Fresh Testnet order:** [open Protected](https://sako-group-orders.vercel.app/protected), generate a temporary or password-encrypted Testnet wallet, and fund it with free test XLM. Review each transaction before signing. USDC wallets also need the official trustline and, for contributors, faucet credit.
- **Returning on another device:** [look up recent verified activity](https://sako-group-orders.vercel.app/history) with a public address only. The scan is bounded and cannot recover the private details shared in a saved invitation. Keep the original link for the item list and signing flow.

[Wallet types and encrypted backups](TESTNET_WALLET.md) · [Read-only discovery coverage](DISCOVERY.md) · [Judge verification steps](JUDGES.md)

## Verified on Stellar Testnet

A fresh hosted browser run confirmed the complete USDC payout and individual refund journeys with three separate encrypted Testnet wallets: funding alone held the balance, minority approval did not release it, the supplier received exactly 1 test USDC, and a separate expired order returned 0.2 and 0.3 test USDC. Both escrows ended at zero. [Read the measured browser evidence](evidence/HOSTED_USDC.md) and run the public verifier (26 checks). Native Varial connection and reconnection passed; [native signing remains unverified](evidence/NATIVE_VARIAL.md). The supported embedded Testnet wallet completes the actual lifecycle.

## Run and reproduce

Use Node.js 24 to match CI. Run the local app at `http://127.0.0.1:4173/judge`.

```sh
npm ci
npm test
npm run demo
```

Run `SAKO_TESTNET_READ=1 npm test` to add live Testnet reads. To independently verify the published XLM and USDC receipts without a wallet:

```sh
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
node scripts/verify-adversarial-proof.mjs
node scripts/verify-hosted-v4.mjs
```
For all four V4 policy experiments, reproduce the V4 WASM below and run `node scripts/verify-v4-policy-evidence.mjs evidence/v4-policy-testnet.json contract-v4/target/wasm32v1-none/release/sako_protected_policy.wasm`.

### Reproduce the contract builds

```sh
rustup toolchain install 1.90.0 --profile minimal --target wasm32v1-none
./contract/build-wasm.sh
./contract-v2/build-wasm.sh
./contract-v3/build-wasm.sh
./contract-v4/build-wasm.sh
sha256sum contract/target/wasm32v1-none/release/sako.wasm \
  contract-v2/target/wasm32v1-none/release/sako_protected.wasm \
  contract-v3/target/wasm32v1-none/release/sako_protected_assets.wasm \
  contract-v4/target/wasm32v1-none/release/sako_protected_policy.wasm
```

| Version | Settlement | Recorded Testnet WASM SHA-256 |
|---|---|---|
| V1 | Standard XLM | `d4c9186bc371e9cd571406b488deadb43cd84a5062af34c65857e1e3e1204f98` |
| V2 | Protected XLM | `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276` |
| V3 | Protected official USDC | `e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4` |
| V4 | Protected XLM with immutable approval policies | `07606ff0fec2f1afaa8b1c9716af35693fc879c044d74b03b398382d0de647a6` |

See [Evidence](EVIDENCE.md) for contract addresses and verification; see the [CI workflow](.github/workflows/verify.yml) for the historical V1 host-test compatibility pin. See the [SDK](SDK.md) for typed APIs and a complete Testnet integration example.

## Limits

**Stellar Testnet only. Never send real funds.** Contributors must verify who controls the supplier address and whether the supplier delivered. Approval is by amount paid, not by person: one address that contributes enough to meet the selected threshold can authorize payment alone. Buyers may withhold approval after a supplier incurs costs, so suppliers should understand and explicitly accept that risk. There is no automatic refund, early withdrawal, identity check or arbitration. For positioning and limitations, see [competitive analysis](COMPETITIVE_ANALYSIS.md).

Testnet code and records can archive or reset. See [storage recovery and verification limits](STORAGE_RECOVERY.md), [security boundaries](SECURITY.md) and the [acceptance matrix](ACCEPTANCE.md). Consult the [wallet guide](TESTNET_WALLET.md) for platform-specific verification and recovery limits.

[Architecture](ARCHITECTURE.md) · [Development provenance](DEVELOPMENT_TIMELINE.md) · [Submission materials](SUBMISSION.md) · [Demo storyboard](DEMO_STORYBOARD.md) · [MIT License](LICENSE)
