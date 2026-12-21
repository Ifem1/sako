# Sako Protected V3: Stellar Testnet assets

This is a new Rust package; V1 and V2 remain unchanged. Do not replace existing contract versions or enable a new option in the live app until independently signed version-specific evidence is available.

The V3 constructor keeps V2's argument and result shape. It stores the selected token immutably with the organizer, supplier, terms hash, and cutoffs. It permits only Stellar Testnet's native XLM asset contract and the canonical Circle USDC Stellar Asset Contract:

| Property | Value |
|---|---|
| Network | Stellar Testnet only (the constructor checks the exact network ID) |
| Asset code | USDC |
| Circle Testnet issuer | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Stellar Asset Contract | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |
| Ledger precision | 7 decimal places, encoded as exact integer units; 1.0000001 is 10,000,001 |
| Fees | The network still uses test XLM for fees and account/trustline reserves |
| Economic value | Test assets have no cash value; Sako does no price conversion |

Suppliers of USDC orders must have an authorized USDC trustline when accepting (error 9 if unavailable). USDC contributors also need the trustline and enough test USDC when contributing, and usable trustline capacity when receiving refunds. A transfer failure rolls back any accompanying contract accounting atomically. Supplier authorization at acceptance is not a guarantee of later availability or available capacity. A failed payout does not consume approval weight; contributors may reclaim their own deposits when the applicable deadline passes, subject to Stellar availability, the issuer's settings and valid trustlines. Sako does not waive issuer restrictions or guarantee delivery.

Stellar's Rust host tests exercise classic account/trustline data and the real built-in Stellar Asset Contract at the official address. Balances and signatures in that fixture are local, not faucet grants or live Testnet transactions. Use `cargo +1.90.0 test --locked --manifest-path contract-v3/Cargo.toml` and `contract-v3/build-wasm.sh` to verify. The release build normalizes absolute source paths.

For a legitimate live Testnet trial, use fresh disposable Stellar Testnet keys, obtain free test XLM, authorize the official issuer's USDC trustlines, and use the [Circle Faucet](https://faucet.circle.com/) to request test USDC for the contributors' **public** addresses. Do not paste a secret or recovery phrase into the faucet. Any faucet challenge must be completed through the site's official controls. No paid service, mainnet, or live USDC verification is required for these deterministic tests.

Primary references: [Stellar Testnet USDC identity](https://developers.stellar.org/docs/build/agentic-payments/x402), [Circle's USDC addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses), [Stellar Testnet trustline setup](https://developers.stellar.org/docs/build/agentic-payments/x402/quickstart-guide), [Stellar issued-asset transfer and trustline behavior](https://developers.stellar.org/docs/build/guides/tokens/pay-out-from-a-contract).

