# Sako
A shared-purchase order for any group of items. Set a supplier, total and deadline. People contribute to one order. The supplier is paid when the funding target is reached. If the order expires underfunded, each contributor can claim their own share.

## Run the web app
Requires Node.js 22 or newer.

```sh
npm ci
npm test
npm run build
npx --yes serve web
```

Open the site and choose **Classroom supplies**. Click **Contribute the final 20** to see the simulated payout. Click **Try a missed deadline** to see the simulated refund. No account or wallet is required for the simulation.

**Stellar Testnet only:** To create a new signed order, use the official Varial (formerly Freighter) browser wallet with a disposable, faucet-funded testnet account. Enter an order, items, a testnet supplier address, target and deadline. Approve in the wallet, then copy the order link. The app uses the wallet for signing. It never requests recovery phrases, supports mainnet or promises delivery by the supplier.

## Verify on Stellar Testnet

The simulated demo does not submit transactions. These are separate live testnet receipts.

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
