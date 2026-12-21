# Sako protected settlement acceptance

Release baseline: `68c9164547de7ff1f079dd66c09cb9906157b446` (production stays on this release during the protected settlement work). The existing order and refund design remain supported. A demo run, local tests, signed Testnet receipts, and a hosted guest walkthrough are separate kinds of proof.

| ID | Priority | Requirement | Where and how to check | Baseline / release gate |
|---|---|---|---|---|
| S01 | P0 | Existing immediate XLM settlement and deadline refunds still work | v1 deterministic suite and existing public Stellar receipts | Baseline verified; rerun on integration |
| S02 | P0 | Exact terms fixed before funding; supplier signs acceptance | v2 contract tests plus Testnet constructor and accept envelope | Not in v1 |
| S03 | P0 | Unequal installments and no overfunding | v2 contract tests and signed Testnet contributions | Baseline v1 verified; v2 pending |
| S04 | P0 | Funding alone does not release payment | Check signed last contribution, ledger escrow balance and absence of outgoing token event | Not in v1 |
| S05 | P0 | Only after supplier declaration and strict majority of paid weight can supplier receive exact total, once | v2 role, boundary and threshold tests plus signed majority transaction and token event | Not in v1 |
| S06 | P0 | After an underfunded deadline, each original contributor can reclaim exact share once | v2 timing/auth tests; verify v1 receipt independently | Baseline v1 verified; v2 pending |
| S07 | P0 | A fully funded order with no approval by cutoff can refund each original contributor; payout and refunds are exclusive | v2 timeout tests plus two genuine Testnet claims and transfer events | Not in v1 |
| S08 | P0 | Unavailable/archived information cannot be presented as a verified zero or followed by a signature request | Safe reads in SDK, unavailable UI, TTL tests; separately label live restoration evidence | V1 archives not restored; v2 pending |
| S09 | P0 | Guest can inspect verified terms and status; clear supplier/contributor next action | Fresh signed-out browser on desktop and mobile, including v1 route regressions | V1 verified; v2 pending |
| S10 | P0 | Signing uses Stellar Testnet only; declined signature sends nothing; account and network checked | Browser facade tests, disposable signed test evidence, separately identify real extension tests | V1 SDK signer verified; real Varial popup unverified |
| S11 | P0 | Release candidate remains on separate branch and preview pending all core checks | Compare GitHub branch and Vercel deployments, then verify signed-out preview | Baseline pinned; preview pending |
| S12 | P1 | Evidence reproducible without trust in a screenshot or demo | Run read-only verifier and compare every transaction, invocation and native transfer | v2 evidence pending |
| S13 | P1 | Prototype limitations and role assumptions clear | README, threat-model review, guest walkthrough | Protected design pending |
| S14 | P1 | Demo, READMEs, submission describe the same release | Verify before merging/submitting; no stale demo/claims | v1 video current for v1 only |
| S15 | P1 | Optional stablecoin is verified, not an arbitrary lookalike | Confirm official Testnet issuer, faucet, trustline, and signed proof first | Not in baseline; do not promise |
| S16 | P1 | Deterministic checks run in CI | GitHub Actions Node and Rust locked test/build | Pending |
| S17 | P1 | Judge can independently reproduce product checks | Install/build instructions and standalone evidence utility | v1 documented; v2 pending |
| S18 | P1 | Measure product behavior transparently | Compare observed test outcomes versus explicit simulated baseline, no adoption claims | Not measured for v2 |

No mainnet, real funds, database subscription, or public submission is in this test plan. A supplier declaration is an attestation, not delivery evidence. Approval is weighted by paid amounts, not personhood. A majority can approve early or withhold approval; a fixed cutoff prevents indefinite waiting and enables refunds. Never call the work an independent security audit.
