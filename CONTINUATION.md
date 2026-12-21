# Protected settlement continuation

- Baseline main `68c9164547de7ff1f079dd66c09cb9906157b446`; release URL https://sako-group-orders.vercel.app/. Do not move main, redeploy production or submit until the protected version is verified.
- The v2 prototype uses a separate code identity. V1 existing order links, Testnet receipts and settlement semantics stay intact.
- Protected order: named supplier accepts immutable terms first; two or more wallets can fund in unequal installments; target attainment holds funds; supplier declares fulfillment; explicit approval strictly above half of the contributed value pays the fixed recipient. Without timely approval, contributors claim their own funds after the cutoff. An attestation is not verified delivery.
- Integration checkpoints: run v1 suite and build; combine contract/UI commits; run v2 deterministic tests; perform disposable signed Testnet program; reproduce its ledger evidence independently; exercise a signed-out hosted preview at desktop and phone widths. Record explicit gaps.
- Commands: `SAKO_TESTNET_READ=1 npm test`; `npm run build`; `SAKO_TESTNET_WRITE=1 node scripts/protected-testnet.mjs <compiled-v2-wasm>`; `node scripts/verify-protected-evidence.mjs <public-testnet-evidence-json>`.
- Testnet suite uses only the official no-cost faucet. Keep no wallet seeds, XDR bearing credentials, local caches, or environment files in Git. Record only the evidence necessary for independence.
- See [acceptance](ACCEPTANCE.md) for gates. Existing demo stays valid only for baseline. Do not use the upgraded demo until evidence and production match.
