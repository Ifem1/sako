# Observed Testnet runs

These are two signed verification cases, not a performance benchmark, real-money cost estimate, or market study. The cases and assertions are in `scripts/protected-testnet.mjs`. The input ledger numbers, close times, and fees are in [the saved registry](evidence/protected-testnet.json). Run `node scripts/evidence-metrics.mjs` to recalculate.

| Case | Confirmed transactions | Actual charged fees on these Testnet transactions | First to last confirmed ledger |
|---|---:|---:|---:|
| One protected payout after three installments and two approval votes | 8 | 0.1800235 test XLM | 35 seconds |
| One fully funded timeout and two individual refunds | 6 | 0.1760903 test XLM | 140 seconds, including the programmed cutoff |

The one-time code upload was 18.3927633 test XLM and is excluded from both rows. These runs used scripted wallets and a short Testnet cutoff; elapsed time measures ledger close time, not real group behavior, wallet screen latency, or end-to-end user time. Mainnet fees, congestion, and wallet behavior may differ. Sample size is one order per case.

A conventional organizer-controlled collection is a conceptual comparison, not a measured control group. It can be simpler when the organizer already has a trusted system, but refund execution usually depends on the person holding the funds. In Sako’s two tests, contributors authenticated their own refunds; no organizer payout was used. Escrow doesn't verify supplier identity or delivery.

### Repeated SDK cases

See [the three new lifecycle journals](evidence/SDK_LIFECYCLE.md) for measured repeats: one protected payout and two different deadline failures, with 8, 7 and 8 confirmed contract actions respectively. The timing windows include intentionally waiting for a cutoff where applicable. Do not average them into a network-speed claim or use the Testnet fees as a mainnet forecast.


### Expanded reconciliation (December 22)

The [nine-order reconciliation](evidence/RECONCILIATION-2026-12-22.md) covers selected completed V2/V3 XLM and USDC runs: 64 successful order actions, 1.7701645 test XLM charged in action fees, 4 payouts and 5 timeout-refund orders with zero terminal escrow. Setup fees are separate. No broad throughput, reliability, production fee or adoption claim follows from this sample. The [isolated concurrent contribution](evidence/CONTRIBUTION_RACE.md) adds one overlapping same-ledger pair (one accepted, one rejected, no excess principal taken) and is not counted as one of those nine terminal cases.
