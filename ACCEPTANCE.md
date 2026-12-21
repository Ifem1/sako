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

## Final completion matrix

The following gates cover the current completion brief. “Verified” applies only to the stated evidence; a local/controlled test is not a hosted or live test. Open items are tracked independently instead of being counted as passes.

| Gate | Priority | State | Evidence or exact next step |
|---|---|---|---|
| F01 Release baseline, links and evidence | P0 | Verified | Exact SHA and hosted production checked in [TEST_RESULTS.md](TEST_RESULTS.md). |
| F02 Temporary Testnet wallet | P0 | Verified | Hosted browser create/fund/sign and separate full signed lifecycle in [EVIDENCE.md](EVIDENCE.md). |
| F03 Encrypted persistent wallet, lock/reload/backup | P0 | Verified | Hosted Chrome reloaded and unlocked same address; genuine signed quote in EVIDENCE.md; independent backup round trip tested. |
| F04 Varial interactive popup | P0 | Blocked | Cloud Chrome cannot install the official extension; maintained no-extension path is verified. Confirm in extension-capable Chrome separately; no claim of popup verification. |
| F05 Public address inspection | P0 | Verified | Read-only lookup used public Stellar RPC; no signing authority and no automatic lookup. |
| F06 Official Testnet USDC and trustlines | P0 | Blocked | Separate V3 passed local tests; live depositor trustline/funding did not complete through free infrastructure. UI remains XLM-only until signed payout/refund and balance proof. |
| F07 Genuine archival restore | P0 | Blocked | Known records still live; first-party Testnet must expose genuine archived reference. Controlled SDK restoration checks are separate. |
| F08 Storage-only scope and quote | P0 | Verified | Verbose key binding, exact fee cap, and explicit authorization tested; no settlement or refund is included. |
| F09 V1/V2 preservation and payout/refunds | P0 | Verified | [Accepted XLM flows](EVIDENCE.md), original contract unchanged, independent ledger verifier passed. |
| F10 Weighted-majority consent and exact boundaries | P0 | Verified | Rules pinned and tested. Single contributor above half has authority; wallets are not people. [Security](SECURITY.md). |
| F11 Transaction ambiguity and refresh reconciliation | P0 | Partial | Both paths persist hashes and preserve unresolved state; V1 reload and transport outcomes verified with local fault tests, not forced on live Testnet. No automatic retry. |
| F12 Protected-first public copy and navigation | P0 | Partial | Implemented protected-first home, useful new routes and legacy links; final public smoke follows deployment. |
| F13 Consumer dashboard with truthful totals | P1 | Partial | Saved invite status refreshed on demand, bounded. No global discovery or cross-device commitment totals. |
| F14 Refund and transaction history views | P1 | Partial | Checks entered wallet’s exact claimable amount and links to signing flow; receipt history is device-local, not universal. |
| F15 Wallet/settings/help/security controls | P1 | Verified | Public address preference, local wallet controls and helpful route journeys tested. |
| F16 Supplier role workspace | P1 | Partial | Existing connected supplier role can accept terms and declare fulfillment; verify status groups and receipts. |
| F17 Typed SDK and actual Testnet example | P1 | Verified | [SDK](SDK.md), [signed quote](https://stellar.expert/explorer/testnet/tx/f798109bc88623ef38006511844a25e3b5ef6b8b8fc9bb21ea9008d8941ffbb8) plus public verified reads. |
| F18 Evidence and independently reproducible measurements | P1 | Verified | XLM-only observations with method and sample sizes; [BENCHMARKS.md](BENCHMARKS.md), verified through real network transactions. |
| F19 Direct user and market validation | P1 | Partial | Organizer story and researched alternatives, not a merchant adoption claim. Ask permission before contacting anyone beyond known participants. |
| F20 Three separate judge experiences | P1 | Verified | [Public judge workspace](https://sako-group-orders.vercel.app/judge) distinguishes simulated demo, historical Testnet proof, and fresh Testnet wallet flow. |
| F21 Desktop, narrow layout and accessibility | P1 | Partial | Existing 360/390/430/768px hosted frame checks passed; new routes and signing controls need recheck. Not physical-phone or cross-browser proof. |
| F22 GitHub CI and final Vercel/main match | P0 | Partial | Baseline CI verified; final checkpoint still needs its own proof. |
| F23 Final-release video and pitch | P1 | In progress | Prior private demo relates to baseline protected release; record changed screens only after final build verified. |
| F24 Alternate approval policies | P2 | Deferred | Not needed for consensus clarity; introducing immutable policies would require separate contract version, distinct tests and disclosure. Strict majority remains explicit. |
| F25 Zero budget, Testnet only, no submission | P0 | Verified | Public scope only; no real funds, paid hosting, mainnet, or entry submission authorized in this work. |

Do not equate this matrix with the separately weighted competition rubric. A category with a blocked sub-check may still work through a verified alternate path, but its missing check remains stated.
