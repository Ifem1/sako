# Sako

**Chip in over time. Pay the supplier only when the group reaches its goal.**

Built for **Stellar Hacks: Full Orbit**. Sako grew out of a group trip that fell through. Some friends had already sent their share, but the group fell short and getting refunds meant chasing the organizer. Sako puts the payment rule in a Stellar smart contract instead of leaving the money in one person’s wallet.

[Live app](https://sako-group-orders.vercel.app/) · [Try the trip dashboard](https://sako-group-orders.vercel.app/orders#demo) · [Testnet payout](https://stellar.expert/explorer/testnet/tx/8d9e1cd8e79a5d39b10031c773de7458eb8fd01741fcf42b8d0f7688ab58ee23) · [Testnet refund](https://stellar.expert/explorer/testnet/tx/dd427182c10466be45bdd55a6a5beac835661930a23f892846498cfb28e0039d)

## Protected settlement

Standard orders pay when the target is reached. **Protected orders do not.** The supplier signs the exact quote before anyone funds it. Once the target is reached, the money stays in the contract. The supplier declares fulfillment, then contributors who together paid **more than half** of the target must approve before the contract pays the named supplier. If funding or approval misses the applicable cutoff, individual contributors can claim their own payment. This is not identity checks, a delivery guarantee or one-person-one-vote.

This protected mode is live on the public site and uses Stellar Testnet only. [Open the public judge walkthrough](https://sako-group-orders.vercel.app/judge). [Verified Testnet receipts](EVIDENCE.md) · [Judge walkthrough](JUDGES.md) · [Architecture](ARCHITECTURE.md) · [Security limits](SECURITY.md) · [Acceptance checks](ACCEPTANCE.md) · [Developer SDK](SDK.md) · [Wallet safety and backup](TESTNET_WALLET.md) · [Market comparison](MARKET.md).

```sh
./contract-v2/build-wasm.sh
cargo +1.90.0 test --locked --manifest-path contract-v2/Cargo.toml
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
```

The expected protected contract hash is `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276`. This differs from the historical immediate-settlement contract hash. The two versions have separate routes and source. The protected build uses bounded renewals on writes; persistent entries can still archive. The UI does not claim an unavailable archived contribution is zero. The optional [storage recovery review](STORAGE_RECOVERY.md) signs a separate Testnet storage-only transaction through Varial. It was tested against controlled archive responses; real archived entries were not restored in verification. No USDC, early withdrawal, arbitration, real-money support or verified native-wallet popup is claimed.

## 60-second judge walkthrough (no wallet)

1. **Try installments.** Open the [trip dashboard](https://sako-group-orders.vercel.app/orders#demo) and click **Add demo credits**. The group goes from 2,100 to 2,225 of 5,000; your share goes from 50 to 175 of 500. Open **Updates** to see the remaining 325 credits.
2. **Try both outcomes.** On the [homepage demo](https://sako-group-orders.vercel.app/#order), click **Contribute the final 20** to pay the supplier the full 100. Then click **Try a missed deadline → Claim your 20 credits** to try a separate underfunded order. Both demos use simulated credits; neither sends a transaction.
3. **Check live proof.** From the homepage, open **View a real Stellar order**. This separate, paid Classroom supplies order is read from Stellar Testnet without a wallet. Its own receipt is linked on the order page. The two receipt links above show a separate multi-wallet payout and a refund from an expired order.

## What works on Stellar

- **Create and share.** Pick the items, payout wallet, funding target, deadline, and optional suggested amount per member. Share the link anywhere. Recipients can read the order without a wallet. The app checks the contract code and matches the link’s description to what the order recorded on Stellar.
- **Contribute in installments.** A connected testnet wallet can see its own progress without signing. Any member can contribute a different amount, up to what the group still needs. The final contribution and the full supplier payout happen in the same transaction.
- **Claim a missed-deadline refund.** If the group falls short, open the order and choose **Check my refund**. See the wallet’s claimable amount before approving a separate **Claim refund** transaction. Only the original contributor can claim it, once.
- **See changes.** The order page checks for updates while open and when you return to the tab; **Refresh order** checks on demand. If a check fails, Sako labels the last verified state instead of presenting it as current. **My Orders** saves links in this browser. Its in-app Updates bell shows deadline, outstanding share, payout, or possible refund.

## Verify the implementation

- [Two-wallet order creation](https://stellar.expert/explorer/testnet/tx/f9c20dbc1a6c257e521a049a1e93597725fce587476eb77cf8c6e2a13a70daa7) → [final contribution and payout](https://stellar.expert/explorer/testnet/tx/8d9e1cd8e79a5d39b10031c773de7458eb8fd01741fcf42b8d0f7688ab58ee23).
- [Missed-deadline refund](https://stellar.expert/explorer/testnet/tx/dd427182c10466be45bdd55a6a5beac835661930a23f892846498cfb28e0039d): a contributor claimed exactly 1.2345678 test XLM from a separate underfunded order.
- [Contract upload](https://stellar.expert/explorer/testnet/tx/0786bd4d40515046740051037d816a81a50d4471aef0e33cf3ebaa354ab9b347). The browser uses Stellar RPC and a fixed Soroban WASM hash. Each order is an instance with an immutable payout destination, target, deadline, and commitment to the shareable description.
- Signed tests exercised Sako’s transaction flows with disposable Stellar Testnet SDK signers. They did not exercise the Varial extension’s interactive signing popup. The automated web tests also cover public order reads, stale-state recovery, long multilingual links, refund checks, and wallet refusal paths.

## Run locally

Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run build
npx --yes serve -s web
```

Run `SAKO_TESTNET_READ=1 npm test` to include a live testnet read. To sign a new order from the site, use the official Varial (formerly Freighter) browser wallet on Stellar Testnet with a disposable faucet-funded account. Enter a testnet payout address, approve the transaction, then copy the order link. No recovery phrase is needed by Sako.

The protected workspace can also create a short-lived Testnet wallet without an extension. It uses free faucet test XLM, requires a separate approval for each transaction, and is erased on reload or close. Use a separate tab for each role and keep those tabs open. Existing Varial wallets can still connect when no temporary wallet is active.

### Build and test the Soroban contract

```sh
rustup target add wasm32v1-none --toolchain 1.90.0
cargo +1.90.0 build --manifest-path contract/Cargo.toml --release --target wasm32v1-none --locked
cargo +1.90.0 test --manifest-path contract/Cargo.toml --locked
sha256sum contract/target/wasm32v1-none/release/sako.wasm
```

Expected SHA-256: `d4c9186bc371e9cd571406b488deadb43cd84a5062af34c65857e1e3e1204f98`.

## Limits

**Testnet only. Do not send real funds.** Choose a short deadline when testing. A distant deadline does not keep Stellar Testnet data alive: records and code can archive, and the test network can reset. Sako does not currently restore archived records from the web app. Groups still need to verify who controls the payout wallet and whether the supplier delivers. There is no early withdrawal, cross-browser order sync, email or push notification, or mainnet support.

[MIT License](LICENSE)
