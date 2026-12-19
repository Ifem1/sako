# Sako

**Buy together. Pay the supplier only when the group reaches its target.**

[Try the live demo](https://sako-group-orders.vercel.app/#order) · [Verify a Stellar Testnet payout](https://stellar.expert/explorer/testnet/tx/8886ce8460d10173c18f9051025693414e8c0f25a7212e001a5d1c42e256466a)

A parent group collecting for classroom supplies doesn't just need to know who paid. It needs a rule for when the supplier can get the money and a way for members to get their own share back if the order falls short. Sako gives the group one shareable order with an agreed item list, supplier, target, and deadline. The same flow works for any bundle of items.

## Judge walkthrough (no wallet needed)

1. Open the [live demo](https://sako-group-orders.vercel.app/#order) and select **Classroom supplies**. The order starts at **80 / 100**.
2. Click **Contribute the final 20**. The demo shows the full 100 paid to the stationery shop, not just the last contribution.
3. Click **Try a missed deadline**, then **Claim your 20 credits** to see the other outcome. This is an alternative scenario, not a refund of an already paid order.
4. Open the [signed payout](https://stellar.expert/explorer/testnet/tx/8886ce8460d10173c18f9051025693414e8c0f25a7212e001a5d1c42e256466a) and [refund receipt](https://stellar.expert/explorer/testnet/tx/fa5bd5ea42e3d725909ba049b82cdbf5a0b0d7a676fdac7b76ccc0301add9360). The walkthrough uses simulated credits; these receipts are separate, real testnet transactions.

## Open a real order without a wallet

Click **View a real Stellar order** on the [public site](https://sako-group-orders.vercel.app/). The Classroom supplies example displays the actual paid order, items, fixed supplier wallet, target, and deadline from Stellar Testnet, plus a link to its payout receipt. This is separate from the December provisions simulation.

Any Sako order link can be read without connecting a wallet. The app reads the contract instance over Stellar RPC, verifies that it uses the deployed Sako code, and compares the shared item list to the commitment on-chain. A wallet is still required to create an order, contribute, or claim a refund. The displayed supplier wallet is the recorded destination, not identity verification.

## My Orders and deadline updates

- **Home** keeps the original simulated payout and refund. [Try the trip dashboard](https://sako-group-orders.vercel.app/orders#demo) without a wallet: it starts at 2,100 of 5,000 credits for the group and 50 of 500 for you. Add 125 to see both totals and the update change.
- **Create order** sets the group target, payment wallet, deadline and optional same-for-everyone share. The share is part of the order details pinned on-chain, not a payment limit. Contributors may pay different amounts in separate installments until the group target is reached.
- **Order page** opens from a link anywhere. Anyone can see verified group progress, terms and deadline. A testnet wallet can look up its own contribution without signing, or sign when contributing or claiming. Existing order links still work.
- **My Orders** keeps links saved on this browser and refreshes from Stellar when opened. The Updates bell shows time remaining, an outstanding share when your wallet is connected, a completed payout, or a possible refund. It does not send emails or push notifications. Your order list does not sync across browsers. Wallets and private keys are never stored by Sako.
- Live orders are **Stellar Testnet only**. The app offers deadlines up to 90 days, but testnet resets and archived records can interrupt access. This is not a long-term service for holding money. Do not send real funds. If a ledger record cannot be verified, Sako does not present an unverified update as proof.

## My Refund

If a testnet order expires below its target, each contributor can open the shared order and click **Check my refund**. After the wallet shares its public address, Sako reads that address’s contribution from Stellar and shows the exact test XLM amount before asking for a signature. A separate **Claim refund** action rechecks the amount and opens the wallet approval. No signed transaction is needed to check the amount. The same on-chain refund rules still apply.

A disposable testnet wallet saw `1.2345678 test XLM` before any signature, signed once to claim it, and then had nothing left to claim. [Verified testnet refund](https://stellar.expert/explorer/testnet/tx/a271182c6a9b41f84962286fb9b9f558d91925db73f7b09d2b7c5ee9d666e8be). The test ran Sako’s handlers with an SDK test signer; it did not exercise the browser wallet popup.

## Why Stellar?

A spreadsheet can track contributions; it cannot enforce release or repayment. Sako uses a Soroban contract to hold test funds and enforce the agreed supplier, funding target, and deadline. It pays the supplier within the final contribution transaction. If the order expires underfunded, the original contributors can claim their own shares without asking the organizer. This verifies payment rules, not whether physical goods were delivered. Sako is a testnet prototype, not a real-money service.

## Run the web app
Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run build
npx --yes serve -s web
```

**Stellar Testnet only:** To create a new signed order, use the official Varial (formerly Freighter) browser wallet with a disposable, faucet-funded testnet account. Enter an order, items, a testnet supplier address, target and deadline. Approve in the wallet, then copy the order link. The app uses the wallet for signing. It never requests recovery phrases, supports mainnet or promises delivery by the supplier.

## Verify on Stellar Testnet

The simulated demo does not submit transactions. These are separate live testnet receipts. The [two-person acceptance run](https://stellar.expert/explorer/testnet/tx/f9c20dbc1a6c257e521a049a1e93597725fce587476eb77cf8c6e2a13a70daa7) verified two uneven installments from one wallet and a [final contribution from a different wallet that triggered the payout](https://stellar.expert/explorer/testnet/tx/8d9e1cd8e79a5d39b10031c773de7458eb8fd01741fcf42b8d0f7688ab58ee23). It also checked that a declined signature sent nothing and repeated clicks did not duplicate payment.

- [Signed classroom-supplies order creation](https://stellar.expert/explorer/testnet/tx/7f901eeaba578731192927c62c79c1f2819d9076dd44a69582231717f1ce6487)
- [Signed contribution and supplier payout](https://stellar.expert/explorer/testnet/tx/8886ce8460d10173c18f9051025693414e8c0f25a7212e001a5d1c42e256466a)
- [Refund of an expired order](https://stellar.expert/explorer/testnet/tx/fa5bd5ea42e3d725909ba049b82cdbf5a0b0d7a676fdac7b76ccc0301add9360)
- [Testnet upload of the compiled contract](https://stellar.expert/explorer/testnet/tx/0786bd4d40515046740051037d816a81a50d4471aef0e33cf3ebaa354ab9b347)

Example order contract: `CC7ADRNSL5NB3FP7BX5HDRRDX25CX6JTWVSXSBKSN4NM3M33APVSXC32`. The signed walkthrough exercised the site's create and contribute handlers with real testnet transactions and a disposable SDK signer. It did not exercise Varial's interactive extension popup.

## Build and verify the contract

The recovered Rust source builds byte-for-byte to the existing testnet WASM hash. Use Rust 1.90.0 and the locked dependencies:

```sh
rustup target add wasm32v1-none --toolchain 1.90.0
cargo +1.90.0 build --manifest-path contract/Cargo.toml --release --target wasm32v1-none --locked
cargo +1.90.0 test --manifest-path contract/Cargo.toml --locked
sha256sum contract/target/wasm32v1-none/release/sako.wasm
```

Expected SHA-256: `d4c9186bc371e9cd571406b488deadb43cd84a5062af34c65857e1e3e1204f98`.

Each order is a contract instance with an immutable supplier, funding target, deadline and SHA-256 commitment to the item list. The last contribution pays the agreed supplier atomically. Before sending anything, the web app reads the on-chain terms and checks that the shared item list matches its commitment. Refunds are available to the original contributors only after an underfunded order has expired. No production custody, delivery guarantee, or mainnet support.
