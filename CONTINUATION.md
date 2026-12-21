# Protected settlement continuation

- Baseline main `68c9164547de7ff1f079dd66c09cb9906157b446`; release URL https://sako-group-orders.vercel.app/. Do not move main, redeploy production or submit until the protected version is verified.
- The v2 prototype uses a separate code identity. V1 existing order links, Testnet receipts and settlement semantics stay intact.
- Protected order: named supplier accepts immutable terms first; two or more wallets can fund in unequal installments; target attainment holds funds; supplier declares fulfillment; explicit approval strictly above half of the contributed value pays the fixed recipient. Without timely approval, contributors claim their own funds after the cutoff. An attestation is not verified delivery.
- Verified: production stayed on v1. The protected candidate is deployed separately on Vercel. Full Node suite passed 34/34 including the V1 live read; V2 Rust 10/10; two path-normalized WASM builds matched; 17 evidence checks passed. Direct browser review on the preview showed 10 test XLM settled and all contributions refunded on the timeout order, both without connecting a wallet.
- Hosted no-extension wallet creation, funding, review and signing passed; automated app handlers separately completed the full no-extension payout lifecycle. See EVIDENCE.md. Native Varial can be checked only from an extension-capable browser. Hosted CI and video still need attention. The separate QA preview passed fixed-width browser tests (360, 390, 430 and 768px) on judge, create, paid and refunded routes. The tracked production build excludes the temporary fixture files; they can be regenerated with the published QA script. Do not claim archive restoration or stablecoins. Submission is still pending.
- Commands: `SAKO_TESTNET_READ=1 npm test`; `npm run build`; `SAKO_TESTNET_WRITE=1 node scripts/protected-testnet.mjs <compiled-v2-wasm>`; `node scripts/verify-protected-evidence.mjs <public-testnet-evidence-json>`.
- Testnet suite uses only the official no-cost faucet. Keep no wallet seeds, XDR bearing credentials, local caches, or environment files in Git. Record only the evidence necessary for independence.
- See [acceptance](ACCEPTANCE.md) for gates. Existing demo stays valid only for baseline. Do not use the upgraded demo until evidence and production match.

## Final completion checkpoint

Continuation branch: `final-completion`. Current preview: https://sako-group-orders-q7iyyk6ws-ifem1s-projects.vercel.app/judge (integration checkpoint `314ee4a69eefc70cc9f8caa07b86b93e14a15aa8`). Production baseline is `3010a8fddd554e6db9bc7c4470da5fe753d504c2` until superseded by a verified Vercel deployment.

Commands: `npm ci`, `SAKO_TESTNET_READ=1 npm test`, `npm run build`, `node scripts/verify-protected-evidence.mjs`, `node examples/read-verified-orders.mjs`, `cargo +1.90.0 test --locked --manifest-path contract-v2/Cargo.toml`, and the opt-in archive fixture in [STORAGE_RECOVERY.md](STORAGE_RECOVERY.md).

Completed in this checkpoint: encrypted wallet create/reload/unlock and genuine hosted Testnet quote; protected-first workspace; remembered public address preferences; immediate-order uncertainty reconciliation; typed SDK with read and signed example; exact-WASM archive fixture; market and evidence reconciliation. Do not list the isolated USDC prototype as available in the product unless supported by signed official-USDC balance, payout and refund tests. No new submission was authorized.
