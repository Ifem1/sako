# Test Results

## Verified starting release: 3010a8fddd554e6db9bc7c4470da5fe753d504c2

- [Production](https://sako-group-orders.vercel.app/judge) resolves to Vercel production deployment `dpl_48m6QPCja66it8bJRh7RVZkkxVtX` and the exact starting Git revision.
- GitHub public API returned success for [workflow run 50792439129](https://github.com/Ifem1/sako/actions/runs/50792439129) and [workflow run 50785060280](https://github.com/Ifem1/sako/actions/runs/50785060280) on the starting SHA. Connector returned an empty list; the public GitHub API was the independent source.
- Local JavaScript/Web checks: 53 passed, no failures, no skips with the live read enabled. App built successfully. Host contract tests: 10 V2 and 1 V1 with the compatible test-only dependency pin, historical code and lock unchanged.
- Public ledger verifier: 17 passed, 0 failed, 0 unavailable. Real signed XLM Testnet payout and two refunds, with separate disposable-wallet and hosted Chrome checks; the actual Varial extension popup remains unverified.
- Real past TTL extension kept the demo instances and code live. Mock archive restoration and local host experiments must not be reported as a live archive restoration.
