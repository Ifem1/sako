# Sako — simultaneous last-contribution experiment

**Result: PASS (one isolated live Stellar Testnet experiment, December 22, 2026).**

## Why this test
The existing V2 Rust test `competing_last_installments_never_charge_the_loser_in_either_apply_order` covers both serialized application orders locally. Existing pending-journal tests also prevent duplicate broadcasts within one application. Neither proves that two independently signed contributions reaching the public network together preserve funds. This experiment closes the specific live XLM gap; it is not a new aggregate reliability claim or a USDC concurrency test.

## Fixed test design
- Pinned release: [ec93f172ef60e75c449e43ff6ee1ec96dc480587](https://github.com/Ifem1/sako/commit/ec93f172ef60e75c449e43ff6ee1ec96dc480587).
- Same V2 protected XLM WASM as the deployed app: `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276`.
- Fresh disposable Testnet participants and supplier, funded with Friendbot only. A completely separate contract instance; no existing judge order changed. No mainnet, real funds or additional service costs.
- Create one order for 10 test XLM; supplier accepts; organizer deposits 7 test XLM.
- Independent A and B each prepare and sign a 3 XLM contribution using the unchanged Sako SDK. A shared barrier holds both until signed; each is submitted **once**. Both requests must overlap, both outcomes must reconcile, only one principal transfer may succeed, order can never exceed 10 XLM, and the supplier must receive nothing before fulfillment approval.
- Original evidence, production application and GitHub main remain untouched. No payout or refund was triggered here: the test ends with the new order fully funded and held in escrow.

## Observations
| Metric | Before | After |
|---|---:|---:|
| Escrow token balance | 7 XLM | 10 XLM |
| Contributor A wallet | 20 XLM | 19.9990377 XLM |
| Contributor A personal deposit | 0 XLM | 0 XLM |
| Contributor B wallet | 20 XLM | 16.9880295 XLM |
| Contributor B personal deposit | 0 XLM | 3 XLM |
| Organizer recorded deposit | 7 XLM | 7 XLM |
| Supplier wallet | 19.9995894 XLM | 19.9995894 XLM |

All amounts are Testnet XLM. Actual network fees: A 0.0009623 XLM (failed), B 0.0119705 XLM (success). The losing wallet retained all 3 XLM principal, but paid a small network fee. The winner lost exactly 3 XLM principal plus its fee. No overfunding; no unauthorized payout. Escrow: 7 + 3 + 0 = 10 XLM. The final verified order state was Funded, no approvals, no settlement, no refund.

Both submissions returned PENDING. Their client send starts were **0.608 ms apart**, with **120.43 ms of overlapping RPC requests**. Both were recorded in **the same ledger, 6,389,066** (B application order 15; A application order 26). The failed invocation trapped with contract error 4 (WrongState); independent re-read confirmed the ledger outcomes and fees. This is genuine overlapping submission, not simultaneous execution inside Stellar: the ledger applies transactions in an order. No retries, one pair, two attempts.

## Independent receipts
- [Separate order contract CDA4YP7WHYACDIQD36IXKKEI56LE65PHTLTR6NMIBUJU6WK42ZUGTYHK](https://stellar.expert/explorer/testnet/contract/CDA4YP7WHYACDIQD36IXKKEI56LE65PHTLTR6NMIBUJU6WK42ZUGTYHK)
- [Order creation](https://stellar.expert/explorer/testnet/tx/04198502ed42123520c3a9b86fcb755b8523f8ebd2ee231ca4a118286c2240d2)
- [Supplier acceptance](https://stellar.expert/explorer/testnet/tx/73dbc2a58d4914bf67d5f961032f0e05be42169538b1dabe85a70e7c3c580fc3)
- [Organizer's prefill](https://stellar.expert/explorer/testnet/tx/a542aaf00316ec0d2f6b301c06a1328726fca34acb9ece83b90243afac777415)
- [A: rejected, no principal debited](https://stellar.expert/explorer/testnet/tx/b4582ecc00bc83b83d3ce5c0f19196f8f3b0bb8b6f467aaa15a95af35a543136)
- [B: successful, 3 XLM credited to escrow](https://stellar.expert/explorer/testnet/tx/b4ccb7547b10d110503b4461d09e686f53e3e8cf83c0ffcbab131536689a492f)

The run journal retained public transaction XDR, confirmed fees, event movements, setup and snapshot records. Its subsequent independent re-read recorded actual application order and diagnostics; the sanitized results and public receipt links are shown here. Snapshots at ledgers 6,389,064 and 6,389,066 directly read the XLM SAC balance and account balances.

## Reproduce the receipt checks (read-only)

Open the A and B receipt hyperlinks above, or fetch the public Horizon endpoints at `https://horizon-testnet.stellar.org/transactions/<hash>`. Both should report ledger 6,389,066. A is unsuccessful with a fee of 9,623 stroops, B is successful with a fee of 119,705 stroops. The successful transaction's historical Soroban asset transfer and failed transaction metadata establish actual principal movements. The balance snapshots are historical observations, not a claim that a current contract remains in the same state. No new transaction is needed to check these receipts. The original live script was archived separately; do not rerun against existing judge orders.

## Scope and limitations
A single same-ledger competing pair using V2 XLM establishes this case only. It does not prove every possible contention scenario, quantify a production error rate, verify USDC-specific concurrent trustline changes, or establish browser-level concurrency across devices. The new account keys were generated only in process memory and are not part of the package. The disposable order is intentionally not added to the existing nine completed judge orders or their receipt total. Its held balance is the point of the observation; no further transactions were authorized or initiated. GitHub main was rechecked at the pinned commit.
### December 23 read-only receipt check

Both A and B receipts were fetched again from Horizon. They matched the archived hash, success flag, ledger and charged fee: A failed in ledger 6,389,066, fee 9,623 stroops; B succeeded in the same ledger, fee 119,705 stroops. No new transaction was signed, and current escrow state was not inferred from this historical receipt-only check.
