# Sako protected settlement acceptance

Release baseline: `68c9164547de7ff1f079dd66c09cb9906157b446` (production stays on this release during the protected settlement work). The existing order and refund design remain supported. A demo run, local tests, signed Testnet receipts, and a hosted guest walkthrough are separate kinds of proof.

| ID | Priority | Requirement | Where and how to check | Baseline / release gate |
|---|---|---|---|---|
| S01 | P0 | Existing immediate XLM settlement and deadline refunds still work | v1 deterministic suite and existing public Stellar receipts | Passed V1 web regression and existing live read; Rust 1/1 with compatible temporary host-test lock |
| S02 | P0 | Exact terms fixed before funding; supplier signs acceptance | v2 contract tests plus Testnet constructor and accept envelope | Verified locally and on Testnet; see the evidence registry |
| S03 | P0 | Unequal installments and no overfunding | v2 contract tests and signed Testnet contributions | Passed locally and in signed V2 Testnet installments |
| S04 | P0 | Funding alone does not release payment | Check signed last contribution, ledger escrow balance and absence of outgoing token event | Verified locally and on Testnet; see the evidence registry |
| S05 | P0 | Only after supplier declaration and strict majority of paid weight can supplier receive exact total, once | v2 role, boundary and threshold tests plus signed majority transaction and token event | Verified locally and on Testnet; see the evidence registry |
| S06 | P0 | After an underfunded deadline, each original contributor can reclaim exact share once | v2 timing/auth tests; verify v1 receipt independently | Passed V2 local underfunded case; V1 genuine refund remains separately verified |
| S07 | P0 | A fully funded order with no approval by cutoff can refund each original contributor; payout and refunds are exclusive | v2 timeout tests plus two genuine Testnet claims and transfer events | Verified locally and on Testnet; see the evidence registry |
| S08 | P0 | Unavailable/archived information cannot be presented as a verified zero or followed by a signature request | Safe reads in SDK, unavailable UI, TTL tests; separately label live restoration evidence | Separate storage-only recovery and fail-closed responses tested; real archive restoration not verified |
| S09 | P0 | Guest can inspect verified terms and status; clear supplier/contributor next action | Fresh signed-out browser on desktop and mobile, including v1 route regressions | Hosted preview showed both outcomes without a wallet; 360/390/430/768px frames were readable with no horizontal overflow (not physical-device testing) |
| S10 | P0 | Signing uses Stellar Testnet only; declined signature sends nothing; account and network checked | Browser facade tests, disposable signed test evidence, separately identify real extension tests | Hosted temporary-wallet review and signature plus complete signed lifecycle via app handlers verified; native Varial popup not verified |
| S11 | P0 | Release candidate remains on separate branch and preview pending all core checks | Compare GitHub branch and Vercel deployments, then verify signed-out preview | Preview READY and verified; main unchanged |
| S12 | P1 | Evidence reproducible without trust in a screenshot or demo | Run read-only verifier and compare every transaction, invocation and native transfer | 17 independent ledger checks passed |
| S13 | P1 | Prototype limitations and role assumptions clear | README, threat-model review, guest walkthrough | Documented; not an independent audit |
| S14 | P1 | Demo, READMEs, submission describe the same release | Verify before merging/submitting; no stale demo/claims | V1 video is stale for V2; recut before submitting |
| S15 | P1 | Optional stablecoin is verified, not an arbitrary lookalike | Confirm official Testnet issuer, faucet, trustline, and signed proof first | Official Testnet asset exists; not in this XLM release; do not promise |
| S16 | P1 | Deterministic checks run in CI | GitHub Actions Node and Rust locked test/build | Workflow added; hosted CI result not verified |
| S17 | P1 | Judge can independently reproduce product checks | Install/build instructions and standalone evidence utility | V2 evidence and read commands reproduced locally |
| S18 | P1 | Measure product behavior transparently | Compare observed test outcomes versus explicit simulated baseline, no adoption claims | Two Testnet cases with fee and ledger-time totals in BENCHMARKS.md; no real-world benchmark |

No mainnet, real funds, database subscription, or public submission is in this test plan. A supplier declaration is an attestation, not delivery evidence. Approval is weighted by paid amounts, not personhood. A majority can approve early or withhold approval; a fixed cutoff prevents indefinite waiting and enables refunds. Never call the work an independent security audit.
