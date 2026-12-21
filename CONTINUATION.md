# Protected settlement continuation

- Baseline main `68c9164547de7ff1f079dd66c09cb9906157b446`; release URL https://sako-group-orders.vercel.app/. Do not move main, redeploy production or submit until the protected version is verified.
- The v2 prototype uses a separate code identity. V1 existing order links, Testnet receipts and settlement semantics stay intact.
- Protected order: named supplier accepts immutable terms first; two or more wallets can fund in unequal installments; target attainment holds funds; supplier declares fulfillment; explicit approval strictly above half of the contributed value pays the fixed recipient. Without timely approval, contributors claim their own funds after the cutoff. An attestation is not verified delivery.
- Verified: production stayed on v1. The protected candidate is deployed separately on Vercel. Full Node suite passed 34/34 including the V1 live read; V2 Rust 10/10; two path-normalized WASM builds matched; 17 evidence checks passed. Direct browser review on the preview showed 10 test XLM settled and all contributions refunded on the timeout order, both without connecting a wallet.
- Next: verify native Varial signing from an extension-capable Chrome session or implement and independently verify a safe testnet-only onboarding path; check narrow phone layout, hosted CI, and video. Do not claim archive restoration or stablecoins. Submission is still pending.
- Commands: `SAKO_TESTNET_READ=1 npm test`; `npm run build`; `SAKO_TESTNET_WRITE=1 node scripts/protected-testnet.mjs <compiled-v2-wasm>`; `node scripts/verify-protected-evidence.mjs <public-testnet-evidence-json>`.
- Testnet suite uses only the official no-cost faucet. Keep no wallet seeds, XDR bearing credentials, local caches, or environment files in Git. Record only the evidence necessary for independence.
- See [acceptance](ACCEPTANCE.md) for gates. Existing demo stays valid only for baseline. Do not use the upgraded demo until evidence and production match.
