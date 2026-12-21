# Sako

**Chip in over time. On protected orders, reaching the goal holds the funds. It doesn’t pay the supplier.**

Built for **Stellar Hacks: Full Orbit**. Sako grew out of a group trip that fell through. Some friends had already sent their share, but the group fell short and getting refunds meant chasing the organizer. Sako puts the payment rule in a Stellar smart contract instead of leaving the money in one person’s wallet.

[Start here: 60-second judge walkthrough](https://sako-group-orders.vercel.app/judge) · [Live app](https://sako-group-orders.vercel.app/) · [How to verify the receipts](EVIDENCE.md)

## Protected settlement

Standard orders pay when the target is reached. **Protected orders do not.** The supplier signs the exact quote before anyone funds it. Once the target is reached, the money stays in the contract. The supplier declares fulfillment, then contributors who together paid **more than half** of the target must approve before the contract pays the named supplier. If funding or approval misses the applicable cutoff, individual contributors can claim their own payment. This is not identity checks, a delivery guarantee or one-person-one-vote.

This protected mode is live on the public site and uses Stellar Testnet only. [Open the public judge walkthrough](https://sako-group-orders.vercel.app/judge). [Verified Testnet receipts](EVIDENCE.md) · [Judge walkthrough](JUDGES.md) · [Architecture](ARCHITECTURE.md) · [Security limits](SECURITY.md) · [Acceptance checks](ACCEPTANCE.md) · [Developer SDK](SDK.md) · [Wallet safety and backup](TESTNET_WALLET.md) · [Market comparison](MARKET.md).

```sh
./contract-v2/build-wasm.sh
cargo +1.90.0 test --locked --manifest-path contract-v2/Cargo.toml
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
```

The expected protected contract hash is `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276`. This differs from the historical immediate-settlement contract hash. The two versions have separate routes and source. The protected build uses bounded renewals on writes; persistent entries can still archive. The UI does not claim an unavailable archived contribution is zero. The optional [storage recovery review](STORAGE_RECOVERY.md) signs a separate Testnet storage-only transaction through Varial. It was tested against controlled archive responses; real archived entries were not restored in verification. No early withdrawal, arbitration, real-money support or verified native-wallet popup is claimed.

## 60-second judge walkthrough (no wallet)

Start at [For judges](https://sako-group-orders.vercel.app/judge). The demo uses simulated credits; the two order views below read real Stellar Testnet transactions.

1. **Try installments (simulation).** Click **Try the wallet-free demo**, then **Add demo credits**. The group goes from 2,100 to 2,225 of 5,000; your share goes from 50 to 175 of 500. No transaction is sent.
2. **Check the protected payout (historical Testnet evidence).** Click **Open the verified order**. The [final installment hit 10 test XLM and left the funds held](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c). After the supplier declared fulfillment, [contributor approval released exactly 10 test XLM](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) to the named supplier.
3. **Check the timeout (a separate historical Testnet order).** Click **Open the refunded order**. This order was fully funded but missed the approval deadline; each contributor claimed their own share: [2 test XLM](https://stellar.expert/explorer/testnet/tx/c4b76b6b2a2be99fbbac85e07bf23064ba74dba9691780ebb78c12c034e9c11d) and [3 test XLM](https://stellar.expert/explorer/testnet/tx/49febeff21f7badb91fe764e54d32d0db4d26cdfa8d981e1c3d7d8648a154268).

**Try a fresh Testnet order:** open [Protected](https://sako-group-orders.vercel.app/protected) and use a temporary or encrypted saved Testnet wallet. Free test XLM is needed for fees and reserves. Select XLM or official Testnet USDC on a protected order; follow the separate trustline/faucet steps for USDC. [USDC guide and verified receipts](USDC_PREVIEW.md).

## What works on Stellar

- **Create and share.** Pick the items, payout wallet, funding target, deadline, and optional suggested amount per member. Share the link anywhere. Recipients can read the order without a wallet. The app checks the contract code and matches the link’s description to what the order recorded on Stellar.
- **Contribute in installments.** A connected testnet wallet can see its own progress without signing. Any member can contribute a different amount, up to what the group still needs. Only **Standard** orders pay out in the same transaction as the final contribution. Protected orders require a supplier declaration and contributor approval.
- **Claim a missed-deadline refund.** If the group falls short (or a Protected order misses the approval deadline), open the order and choose **Check my refund**. See the wallet’s claimable amount before approving a separate **Claim refund** transaction. Only the original contributor can claim it, once.
- **See changes.** The order page checks for updates while open and when you return to the tab; **Refresh order** checks on demand. If a check fails, Sako labels the last verified state instead of presenting it as current. **My Orders** saves links in this browser. Its in-app Updates bell shows deadline, outstanding share, payout, or possible refund.

**On another device?** [Find recent confirmed activity by public address](https://sako-group-orders.vercel.app/history). This bounded read-only scan does not replace the invitation or expose its original item list. See [discovery coverage](DISCOVERY.md).

## Earlier proof: Standard (immediate settlement)

- [Two-wallet order creation](https://stellar.expert/explorer/testnet/tx/f9c20dbc1a6c257e521a049a1e93597725fce587476eb77cf8c6e2a13a70daa7) → [final contribution and payout](https://stellar.expert/explorer/testnet/tx/8d9e1cd8e79a5d39b10031c773de7458eb8fd01741fcf42b8d0f7688ab58ee23).
- [Missed-deadline refund](https://stellar.expert/explorer/testnet/tx/dd427182c10466be45bdd55a6a5beac835661930a23f892846498cfb28e0039d): a contributor claimed exactly 1.2345678 test XLM from a separate underfunded order.
- [Contract upload](https://stellar.expert/explorer/testnet/tx/0786bd4d40515046740051037d816a81a50d4471aef0e33cf3ebaa354ab9b347). The browser uses Stellar RPC and a fixed Soroban WASM hash. Each order is an instance with an immutable payout destination, target, deadline, and commitment to the shareable description.
- Signed tests exercised Sako’s transaction flows with disposable Stellar Testnet SDK signers. They did not exercise the Varial extension’s interactive signing popup. The automated web tests also cover public order reads, stale-state recovery, long multilingual links, refund checks, and wallet refusal paths.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run demo
```

Run `SAKO_TESTNET_READ=1 npm test` to include a live Testnet read. Sako never asks for an existing recovery phrase.

- **Temporary Testnet wallet:** no extension; disappears when you reload or close the tab. Use a separate tab for each role and keep those tabs open.
- **Encrypted saved Testnet wallet:** no extension; created and stored encrypted on this device, then unlocked with your password after reload. Supports explicit encrypted backup and restore. The hosted app was tested by unlocking the same public address after reload and [signing a new Testnet quote](https://stellar.expert/explorer/testnet/tx/96eb03b29658af7fda3bace518281f71f2b759d58cc041c841396d344f67e5b7). See [wallet safety and backup](TESTNET_WALLET.md).
- **Existing Varial (formerly Freighter) Testnet wallet:** an external signing path is available; the native popup was not verified. Use disposable test accounts only.

Funding and signature approval are separate actions. Public inspection does not grant signing authority.

### Build and test the Soroban contract

```sh
rustup target add wasm32v1-none --toolchain 1.90.0
cargo +1.90.0 build --manifest-path contract/Cargo.toml --release --target wasm32v1-none --locked
cargo +1.90.0 test --manifest-path contract/Cargo.toml --locked
sha256sum contract/target/wasm32v1-none/release/sako.wasm
```

Expected SHA-256: `d4c9186bc371e9cd571406b488deadb43cd84a5062af34c65857e1e3e1204f98`.

## Limits

**Testnet only. Do not send real funds.** Choose a short deadline when testing. A distant deadline does not keep Stellar Testnet data alive: records and code can archive, and the test network can reset. The storage-only recovery review was tested with controlled archive responses; restoring a genuinely archived Testnet record has not been verified. Groups still need to verify who controls the payout wallet and whether the supplier delivers. There is no early withdrawal, cross-browser order sync, email or push notification, or mainnet support.

[Submission packet](SUBMISSION.md) · [Final-release storyboard](DEMO_STORYBOARD.md) · [MIT License](LICENSE)
