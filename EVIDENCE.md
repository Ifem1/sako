# Verified Stellar Testnet evidence

Two independent protected orders were exercised on Stellar Testnet with fresh faucet-funded wallets, using the Stellar SDK, not the Varial popup. Paid and refunded states were also read without an app wallet from the separate Vercel preview. Contract compilation was byte-identical across two separate paths. At the time of verification, all 17 independent ledger checks passed.

| Observed outcome | Evidence |
|---|---|
| Reproducible protected WASM was uploaded | [Upload receipt](https://stellar.expert/explorer/testnet/tx/d01671a4918e6f31f1ebe856f8c64267b0114719762f42a85400d699cc87672c) |
| Named supplier signed the pinned terms | [Acceptance receipt](https://stellar.expert/explorer/testnet/tx/020cede849d6a78822ae45709a0d880a4dbf8c075aa7eebb358c77f0c2f2ea28) |
| Final installment reached 10 test XLM with no outgoing transfer | [Final contribution](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c) |
| Supplier declared; 4 of 10 approval weight kept funds held | [Declaration](https://stellar.expert/explorer/testnet/tx/881c4c854cf36bd36554880dd598ce74abbbf8a235cf2dd3f8cb0a7aa69b3ae6) · [Minority approval](https://stellar.expert/explorer/testnet/tx/3f296a9e1b9f5f8ce3b9b7878fa713755f15ce1997136f5fef8e247f507dcd8f) |
| Subsequent approval released exactly 10 test XLM to the named supplier | [Approval and payout](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) |
| Different fully funded order missed its approval deadline; each contributor claimed exactly their share, 2 and 3 test XLM | [First refund](https://stellar.expert/explorer/testnet/tx/c4b76b6b2a2be99fbbac85e07bf23064ba74dba9691780ebb78c12c034e9c11d) · [Second refund](https://stellar.expert/explorer/testnet/tx/49febeff21f7badb91fe764e54d32d0db4d26cdfa8d981e1c3d7d8648a154268) |

[Separate storage-lifetime transaction](https://stellar.expert/explorer/testnet/tx/48cd2326fd277bb52d45f2c2de05b151b8250eb3f601cf0e548d1eedee80dd32) extended the known demo order instances and their exact WASM through ledger 6,595,309. At the observed Testnet ledger pace that covers the judging cutoff, absent a network reset. This was a time-to-live extension, not recovery of archived data or a settlement.

Full receipts, exact amounts, ledgers, fees and public test accounts are in [the evidence registry](evidence/protected-testnet.json). No recovery material is in the registry. To reproduce the ledger verification:

```sh
npm ci
node scripts/verify-protected-evidence.mjs
node scripts/protected-link.mjs evidence/protected-testnet.json settled
```

The outcome checks make no claim of proof of delivery, assurance of long-term availability, SDK-free signing, or suitability for any real funds.
