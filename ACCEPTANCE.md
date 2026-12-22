# Sako protected settlement acceptance

Runtime baseline for the December 22 final verification pass: `5acb2856eb158f2b81d50d30696db9e23a0a5de9`. Verify the latest production Git revision independently; documentation and evidence-only updates do not change deployed contract identities. Simulation, controlled tests, live read-only queries and signed Testnet receipts are separate kinds of proof.

| ID | Priority | Requirement | Where and how to check | Baseline / release gate |
|---|---|---|---|---|
| S01 | P0 | Existing immediate XLM settlement and deadline refunds still work | v1 deterministic suite and existing public Stellar receipts | Passed V1 web regression and existing live read; Rust 1/1 with compatible temporary host-test lock |
| S02 | P0 | Exact terms fixed before funding; supplier signs acceptance | v2 contract tests plus Testnet constructor and accept envelope | Verified locally and on Testnet; see the evidence registry |
| S03 | P0 | Unequal installments and no overfunding | v2 contract tests and signed Testnet contributions | Passed locally and in signed V2 Testnet installments |
| S04 | P0 | Funding alone does not release payment | Check signed last contribution, ledger escrow balance and absence of outgoing token event | Verified locally and on Testnet; see the evidence registry |
| S05 | P0 | Only after supplier declaration and strict majority of paid weight can supplier receive exact total, once | v2 role, boundary and threshold tests plus signed majority transaction and token event | Verified locally and on Testnet; see the evidence registry |
| S06 | P0 | After an underfunded deadline, each original contributor can reclaim exact share once | v2 timing/auth tests; verify v1 receipt independently | V2 local underfunded case plus two fresh signed V2 refunds; V1 evidence remains separate |
| S07 | P0 | A fully funded order with no approval by cutoff can refund each original contributor; payout and refunds are exclusive | v2 timeout tests plus two genuine Testnet claims and transfer events | Verified locally and on Testnet; see the evidence registry |
| S08 | P0 | Unavailable/archived information cannot be presented as a verified zero or followed by a signature request | Safe reads in SDK, unavailable UI, TTL tests; separately label live restoration evidence | Separate storage-only recovery and fail-closed responses tested; real archive restoration not verified |
| S09 | P0 | Guest can inspect verified terms and status; clear supplier/contributor next action | Fresh signed-out browser on desktop and mobile, including v1 route regressions | Hosted preview showed both outcomes without a wallet; 360/390/430/768px frames were readable with no horizontal overflow (not physical-device testing) |
| S10 | P0 | Signing uses Stellar Testnet only; declined signature sends nothing; account and network checked | Browser facade tests, disposable signed test evidence, separately identify real extension tests | Hosted temporary-wallet review and signature plus complete signed lifecycle via app handlers verified; native Varial popup not verified |
| S11 | P0 | Release candidate remains on separate branch and preview pending all core checks | Compare GitHub branch and Vercel deployments, then verify signed-out preview | The reviewed runtime baseline is on production; final evidence and documentation checkpoints are tested separately before promotion. Compare exact CI and Vercel Git metadata. |
| S12 | P1 | Evidence reproducible without trust in a screenshot or demo | Run read-only verifier and compare every transaction, invocation and native transfer | 17 XLM and 19 official Circle Testnet USDC ledger checks passed |
| S13 | P1 | Prototype limitations and role assumptions clear | README, threat-model review, guest walkthrough | Documented; not an independent audit |
| S14 | P1 | Demo, READMEs, submission describe the same release | Verify before merging/submitting; no stale demo/claims | Exact-release pitch, rendered 108-second private MP4, captions and source package are verified; the video has not been published. |
| S15 | P1 | Optional stablecoin is verified, not an arbitrary lookalike | Confirm official Testnet issuer, faucet, trustline, and signed proof first | Official Circle Testnet asset verified with a signed V3 payout and separate signed refunds. |
| S16 | P1 | Deterministic checks run in CI | GitHub Actions Node and Rust locked test/build | Pinned GitHub Actions and hosted CI passed on the production baseline; inspect the exact current revision for each release. |
| S17 | P1 | Judge can independently reproduce product checks | Install/build instructions and standalone evidence utility | V2 evidence and read commands reproduced locally |
| S18 | P1 | Measure product behavior transparently | Compare observed test outcomes versus explicit simulated baseline, no adoption claims | Two Testnet cases with fee and ledger-time totals in BENCHMARKS.md; no real-world benchmark |

No mainnet, real funds, database subscription, or public submission is in this test plan. A supplier declaration is an attestation, not delivery evidence. Approval is weighted by paid amounts, not personhood. A majority can approve early or withhold approval; a fixed cutoff prevents indefinite waiting and enables refunds. Never call the work an independent security audit.

## Final completion matrix

The following gates cover the current completion brief. “Verified” applies only to the stated evidence; a local/controlled test is not a hosted or live test. Open items are tracked independently instead of being counted as passes.

| Gate | Priority | State | Evidence or exact next step |
|---|---|---|---|
| F01 Release baseline, links and evidence | P0 | Verified | Exact SHA and hosted production checked in [TEST_RESULTS.md](TEST_RESULTS.md). |
| F02 Temporary Testnet wallet | P0 | Verified | Hosted browser create/fund/sign and separate full signed lifecycle in [EVIDENCE.md](EVIDENCE.md). |
| F03 Encrypted persistent wallet, lock/reload/backup | P0 | Verified | Hosted reload and clean-profile Firefox export/restore/unlock verified the same address. A rejected review sent nothing; separately approved fee-only quote confirmed. See [evidence](EVIDENCE.md). |
| F04 Varial interactive popup | P0 | Partial | [Genuine native Varial 5.54.0](evidence/NATIVE_VARIAL.md): signed package, Test Net selection, Main Net rejection, three actual Sako permissions/address matches and reconnect after reload verified. Transaction popup did not appear after reviewed create action; no native signature/settlement verified. |
| F05 Public address inspection | P0 | Verified | Read-only lookup used public Stellar RPC; no signing authority and no automatic lookup. |
| F06 Official Testnet USDC and trustlines | P0 | Verified | V3 passed 17 local tests; canonical faucet and bounded acquisition, official trustlines, full fresh hosted browser 1-USDC payout and two timeout refund claims reconciled. Both escrows zero; all 26 fresh independent public checks passed. [Evidence and issuer](USDC.md). |
| F07 Genuine archival restore | P0 | Blocked | Pinned fixtures and the new disposable instance still have live TTLs. Read-only TTL probes show disposable V3 state is still live. The explicit V2/V3 recovery path and controlled fixtures are not live archived-entry restoration. Recheck an actually archived disposable instance, not judge evidence. |
| F08 Storage-only scope and quote | P0 | Verified | Pinned V2 and V3 ledger keys, exact signed transaction review, fee cap and local signer restrictions tested. No settlement or refund is included. |
| F09 V1/V2 preservation and payout/refunds | P0 | Verified | [Accepted XLM flows](EVIDENCE.md), original contract unchanged, independent ledger verifier passed. |
| F10 Weighted-majority consent and exact boundaries | P0 | Verified | Rules pinned and tested. Single contributor above half has authority; wallets are not people. [Security](SECURITY.md). |
| F11 Transaction ambiguity and refresh reconciliation | P0 | Partial | Both paths persist hashes before broadcast. Matching-receipt and expiry checks, same-origin journal locking where supported, and controlled network fault tests cover duplicate-send prevention. No forced end-to-end Testnet fault injection. |
| F12 Protected-first public copy and navigation | P0 | Verified | Protected-first home and judge page, short links and separate held/final receipts; verified browser paths. |
| F13 Consumer dashboard with truthful totals | P1 | Partial | Cross-device lookup verifies recent signed actions, current protected status and exact personal paid/approval state where available. It cannot inventory all commitments or reconstruct old/private invites. See [scope](DISCOVERY.md). |
| F14 Refund and transaction history views | P1 | Partial | Cross-device history lists multiple confirmed actions; live claimable amounts are checked for protected contributors. Signing still requires the original invite and pending references are browser-local. |
| F15 Wallet/settings/help/security controls | P1 | Verified | Public address preference, local wallet controls and helpful route journeys tested. |
| F16 Supplier role workspace | P1 | Partial | Organizer-assisted lookup can find untouched quotes without the supplier signing first. It requires the organizer address, recent history and a separate original invite for signing; no universal inbox. |
| F17 Typed SDK and actual Testnet example | P1 | Verified | [SDK](SDK.md) exercised complete signed protected payout and both timeout refund lifecycles through the documented SDK; separate fee-only quote and public reads also remain available. |
| F18 Evidence and independently reproducible measurements | P1 | Verified | XLM-only observations with method and sample sizes; [BENCHMARKS.md](BENCHMARKS.md), verified through real network transactions. |
| F19 Direct user and market validation | P1 | Partial | Organizer story and researched alternatives, not a merchant adoption claim. Ask permission before contacting anyone beyond known participants. |
| F20 Three separate judge experiences | P1 | Verified | [Public judge workspace](https://sako-group-orders.vercel.app/judge) distinguishes simulated demo, historical Testnet proof, and fresh Testnet wallet flow. |
| F21 Desktop, narrow layout and accessibility | P1 | Partial | Hosted Chromium and Firefox each passed 13 routes at 360, 768 and 1440px on the baseline. The protected/judge phone header was improved. WebKit support and comprehensive screen-reader / physical-device testing are not verified. |
| F22 GitHub CI and final Vercel/main match | P0 | Verified | Compare the Vercel production revision and public GitHub Actions result; do not count a deployment merely queued or a docs-only descendant as an unverified runtime. |
| F23 Final-release video and pitch | P1 | Verified | [Pitch](SUBMISSION.md) and [rendered video manifest](DEMO_STORYBOARD.md) cover both assets, original 3D scenes, fresh hosted USDC creation, acceptance, contribution, payout and refund captures and separately identified historical XLM proof. Full 108-second MP4 decode and visual review passed; private file not published. |
| F24 Alternate approval policies | P2 | Deferred | Not needed for consensus clarity; introducing immutable policies would require separate contract version, distinct tests and disclosure. Strict majority remains explicit. |
| F25 Zero budget, Testnet only, no submission | P0 | Verified | Public scope only; no real funds, paid hosting, mainnet, or entry submission authorized in this work. |

Do not equate this matrix with the separately weighted competition rubric. A category with a blocked sub-check may still work through a verified alternate path, but its missing check remains stated.
