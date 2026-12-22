# Official Circle USDC on Stellar Testnet

Protected orders can use native test XLM (V2) or official Circle test USDC (V3). Standard immediate orders remain XLM-only. V3 accepts only the pinned Testnet network and official asset identity; the version and asset are bound into the invite digest. The issuer is `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` and the Stellar Asset Contract is `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. V3 WASM: `e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4`. [Stellar’s issuer and asset reference](https://developers.stellar.org/docs/build/agentic-payments/x402).

## Try it

1. Open Protected and select **USDC**. Connect a Testnet wallet, or create a disposable or encrypted saved Testnet wallet.
2. Check the official trustline. If it is missing, review the exact test XLM fee, asset issuer, limit and reserve before signing the separate trustline transaction. Sako will not alter an existing trustline. The trustline does not give you a balance.
3. Use the [official Circle faucet](https://faucet.circle.com/) with the public address and verify the credit before contributing. With separate wallets, the named supplier also needs an authorized trustline with capacity to receive payment. Funding can be delayed even after the faucet shows success. Test XLM covers transaction fees and reserves.
4. Review and sign each order action. The contract holds the full target until contributor approval. A refund must be separately claimed in the original asset if a cutoff is missed. Receiving capacity and issuer restrictions can change; the actual ledger result controls, not the preflight.

## Independently verifiable Testnet proof

- [Official faucet credit](https://stellar.expert/explorer/testnet/tx/5cc95680bf0a7d7e1bf052eec47b5dace0c6bfa491751fde9512f116f12a1d7a) and [app signing adapter’s separate trustline](https://stellar.expert/explorer/testnet/tx/b44a16d338fb7e62090c0eec3db41992da8f0375aff189cd6f43f31134d412c5).
- **Paid:** `CDOZAJPTI6YNL7CAVEWUOIPKBQTY5QFW6JMQ55TDHOR7POPORETGEFGC`. [Full funding stayed held](https://stellar.expert/explorer/testnet/tx/08498dc199b8f123a4b48cf9036d7d01cd7fde5d16b22a851585abe2c431ce56); [the qualifying approval paid exactly 1 test USDC](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) to the named supplier. Both contributors and the supplier reconciled; escrow was zero afterward.
- **Deadline missed:** `CBGHW5JA2O3QK3OQN6KFMTM3LR4WENPVFXNUS5QBIMQYH3GZP4BWHGBZ`. A separate fully funded order missed approval. Its two members claimed [0.2 test USDC](https://stellar.expert/explorer/testnet/tx/5bf4dfaee0d59ba37612551e74d572c2c3dc6cbb50ae277eea928c7e153910c8) and [0.3 test USDC](https://stellar.expert/explorer/testnet/tx/0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6); the escrow emptied and buyers’ balances matched their pre-timeout amounts.
- [Exact public receipt and balance registry](evidence/official-usdc-testnet.json). [Reproducibility guide](EVIDENCE.md). No real funds, exchange value, redeemability, supplier identity or physical-delivery proof is claimed. The V3 storage-only recovery workflow is implemented and locally verified; actual restoration of an archived Testnet entry has not been demonstrated. See [storage recovery](STORAGE_RECOVERY.md).
