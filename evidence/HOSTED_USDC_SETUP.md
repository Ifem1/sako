# Hosted USDC setup verification

Production: https://sako-group-orders.vercel.app/protected
Release exercised: `ca772300b07b8086e9832707bdd9248310a7692f`
Network: Stellar Testnet, December 21, 2026. All accounts were disposable browser-created Testnet wallets funded with free test XLM. No real money or secret material was used or collected.

## Observed in the hosted browser

1. Three separate browser tabs created three temporary wallets with explicit consent and obtained free test XLM for fees.
2. Each wallet established a new official Circle USDC trustline through the browser review dialog. The dialog named the issuer, receive limit and maximum test XLM fee; it stated that no USDC was moved. One abandoned review returned “Wallet signature was declined. No transaction was sent by Sako”; a later explicitly reviewed signature confirmed.
3. The organizer selected official USDC, entered a 1 test USDC goal and a separate supplier, reviewed both deadlines and signed. The application displayed the saved transaction reference while confirmation was pending, did not ask to sign again, and resolved to **Awaiting supplier acceptance**.
4. In the supplier’s separate tab, opening the invite exposed the named supplier action. The supplier reviewed and signed, and the order moved to **Collecting**. The organizer’s view also picked up acceptance and displayed contribution controls in test USDC.

## Independent ledger reconciliation

Public Stellar RPC independently returned `SUCCESS` for each hash below. It confirmed the exact source and canonical issuer for the trustlines; it returned the deployed order ID and matching V3 WASM hash on creation and the `accept` invocation to that same order. Fees below are charged fees in test XLM stroops (10,000,000 stroops per test XLM).

| Browser action | Public receipt | Ledger | Fee |
| --- | --- | ---: | ---: |
| Organizer trustline | [7fdde2ee…](https://stellar.expert/explorer/testnet/tx/7fdde2ee8de8105163087197f38ceb531e2c3c3f970f985a740cd47eba269365) | 6372810 | 100 |
| Supplier trustline | [97fe9c5b…](https://stellar.expert/explorer/testnet/tx/97fe9c5b6caec2a7a726f97296ed797c4999b5377d1293f8908d8a4ac8f011df) | 6372818 | 100 |
| Create protected order | [88fcf8e0…](https://stellar.expert/explorer/testnet/tx/88fcf8e0d2c074df61d11e6ea24a1dca7304fb4b5fb52d4f3216e667932e56a8) | 6372825 | 639157 |
| Named supplier accepts | [75146636…](https://stellar.expert/explorer/testnet/tx/7514663618d94dbb27f83dd638b2a2b2b4079e1db1d50bb5f9272a5cfd45a439) | 6372834 | 5242 |
| Second contributor trustline | [1110522f…](https://stellar.expert/explorer/testnet/tx/1110522f2945ba0b37ba72848433d16713cf35bcb76b34aa01234c9948c41620) | 6372835 | 100 |

- [Disposable contract](https://stellar.expert/explorer/testnet/contract/CAWDTT5NNUPMZUQSSQASJVAHZ7FM72S2OVU5DQQTTPUK6MEFYCFW3VXG), V3 WASM SHA-256 `e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4`.
- Official Circle issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, Stellar Asset Contract `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. The constructor target was exactly 10,000,000 base units (1 test USDC).
- At RPC ledger 6372863, all three official USDC trustlines were authorized, each with zero balance and no observed deposit. Receipt availability and account balances are time-sensitive on Testnet.

## Boundary of this test

The Circle faucet acknowledged the first Testnet token request but the final read above did not yet show credit. The managed Chromium renderer then crashed, and the temporary signing sessions could not be resumed. This test does **not** establish that the hosted browser completed USDC contributions, approval, payout or refunds. It does not establish that an interactive wallet extension signed. No replacement token or simulated transaction was used.

Separately, the published complete USDC payout and individual refunds were **reverified on public Testnet**, not inferred from this partial browser run. The read-only command returned **19 passed, 0 failed, 0 unavailable**:

```sh
npm ci
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
```

That run checks the pinned code, official asset, exact token transfer events, remaining escrow balances, and payout/refund receipts. It confirmed the historical [1 test USDC payout](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) and separate [0.2](https://stellar.expert/explorer/testnet/tx/5bf4dfaee0d59ba37612551e74d572c2c3dc6cbb50ae277eea928c7e153910c8) and [0.3](https://stellar.expert/explorer/testnet/tx/0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6) test USDC refunds.
