# Test Results

## Verified starting release: 3010a8fddd554e6db9bc7c4470da5fe753d504c2

- [Production](https://sako-group-orders.vercel.app/judge) resolves to Vercel production deployment `dpl_48m6QPCja66it8bJRh7RVZkkxVtX` and the exact starting Git revision.
- GitHub public API returned success for [workflow run 50792439129](https://github.com/Ifem1/sako/actions/runs/50792439129) and [workflow run 50785060280](https://github.com/Ifem1/sako/actions/runs/50785060280) on the starting SHA. Connector returned an empty list; the public GitHub API was the independent source.
- Local JavaScript/Web checks: 53 passed, no failures, no skips with the live read enabled. App built successfully. Host contract tests: 10 V2 and 1 V1 with the compatible test-only dependency pin, historical code and lock unchanged.
- Public ledger verifier: 17 passed, 0 failed, 0 unavailable. Real signed XLM Testnet payout and two refunds, with separate disposable-wallet and hosted Chrome checks; the actual Varial extension popup remains unverified.
- Real past TTL extension kept the demo instances and code live. Mock archive restoration and local host experiments must not be reported as a live archive restoration.

## Submission checkpoint: current method and observations

The candidate adds bounded wallet discovery, defense-in-depth browser headers, fresh signed SDK fixtures and an encrypted-backup Testnet example. It does not change the V1 or V2 contract sources.

- **JavaScript/build:** `SAKO_TESTNET_READ=1 npm test` passed 77 checks without a skip, and the browser bundle built. `npm audit --omit=dev --audit-level=high` reported zero production dependency findings in the tested snapshot.
- **V2 contract:** 11 normal Rust tests passed. The intentionally isolated archival test passed separately using `scripts/verify-local-archive-fixture.mjs`, which verified and loaded the exact 28,396-byte Testnet WASM. This locally reproduced the expired-versus-absent behavior and same-value restoration; it did not broadcast a restoration.
- **Hosted Chrome QA:** 13 direct route frames at 360 and 1,120 CSS pixels had no measured horizontal overflow. Visual review sampled the home and judge views. The hosted history screen found five verified actions across two contracts from the known public evidence wallet, without a connected signer. The separate previously verified hosted reload and new Node Web Crypto backup tests both led to successful Testnet signatures. This does not establish physical-device, screen-reader or cross-browser coverage.
- **Ledger proof:** the established read-only evidence suite checked 17 public facts; the [three new SDK journals](evidence/SDK_LIFECYCLE.md) include 23 signed contract interactions across payout, funding timeout and approval timeout, with exact receipt and balance verification. The encrypted-backup example separately confirmed a new signed fee-only quote, not a contribution or payout.
- **USDC:** V3 passed 17 local Rust tests. After delayed official faucet credit, the separate V3 protected payout and timeout-refund cases completed with exact receipt and balance reconciliation. The scoped production signing path added a separate real trustline. See [official-asset evidence](USDC_PREVIEW.md).

Run each verifier using the commands in [EVIDENCE.md](EVIDENCE.md). Do not count browser visits, mock responses, or a simulation as new signed transactions. GitHub Actions verifies the locked frontend and Rust build; compare the exact public deployment revision in the Vercel production record before shipping.

**Integrated XLM + USDC release candidate:** 89 JavaScript checks passed with both opt-in live reads and no skips; the build passed. Read-only USDC tests verified both canonical V3 invitation fixtures from the same source used by the hosted app. V3's independent Rust build reproduced the pinned Testnet WASM exactly; 17 V3 contract tests passed. The local demo command was exercised against the judge, protected, refunds and history routes.
