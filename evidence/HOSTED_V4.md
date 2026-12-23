# Hosted V4 browser settlement — December 23
The isolated Vercel preview at commit `1568b1edba23b1e592cdb4c8376e7fa4de4e59a4` executed a separate two-thirds XLM order through the actual app controls, not a mocked signer or an SDK-only execution. Two disposable browser-local wallets were funded by Friendbot; one was both organizer and buyer, the other supplier. No actual goods or money were exchanged. The order was completely settled, leaving no funds trapped in the disposable wallet workflow.

[Contract](https://stellar.expert/explorer/testnet/contract/CCBYJHUJIHTJVLKZRVBR2Q4LHQVP4NWNAZQEONKGF5DXSMIHLOYBBLV5) · [Exact application verification CI](https://github.com/Ifem1/sako/actions/runs/51396636154)

| Action | Receipt | Confirmed ledger | Fee (stroops) |
|---|---|---:|---:|
| Create, rule two-thirds | [327ae193…](https://stellar.expert/explorer/testnet/tx/327ae19326352e0ed012685af77574ff44dd1bf78bb871996437fbcecdcb3589) | 6404785 | 158054 |
| Accept | [60b6e52a…](https://stellar.expert/explorer/testnet/tx/60b6e52a4228e792307b3b14c7e3f07b3c9c917cf674e9f29ba8a848f197c869) | 6404790 | 4119 |
| Contribute 1 XLM | [1b9c1348…](https://stellar.expert/explorer/testnet/tx/1b9c13481ecaeaabbcee431bee3fb55b2549fe47984c5f74ac2bbfa0fda87997) | 6404795 | 264975 |
| Declare fulfillment | [e2dedd97…](https://stellar.expert/explorer/testnet/tx/e2dedd97e26ff84bc6720da95b6162366de36712db6a7a418a8d219d39899853) | 6404804 | 11810 |
| Approve and settle | [25be230e…](https://stellar.expert/explorer/testnet/tx/25be230e491259b92486e7ea46087735506d0e700b5de21b6892dd7e9572b943) | 6404812 | 10391 |

The live browser displayed 1 XLM held and 0 paid at full funding and again after the labeled supplier declaration. The approved receipt transferred exactly 1 test XLM to the named supplier. Zero escrow, zero refunds; total action fees 0.0449349 test XLM (excluding faucet funding). Read-only independent verification checked all five envelopes, signers, asset transfers, manifest digest, pinned WASM, and resulting order and escrow state. Reproduce with `node scripts/verify-hosted-v4.mjs`.

All four earlier V4 experiments were also opened as signed-out hosted reads; three showed 10 XLM settled and the timeout showed 5 XLM fully refunded. These are separate from the multi-contributor SDK proof, the original submitted video, and the prior nine-order reconciliation. This is not native extension signing, a hosted V4 refund signing test, or human market validation.
