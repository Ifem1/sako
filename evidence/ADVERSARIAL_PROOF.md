# Sako: adversarial boundary proof (December 23, 2026)

**Result: PASS. One fresh, isolated protected XLM order; eight genuinely signed confirmed contract actions, three unsigned RPC preflight rejections, no payout, two individual refunds, no principal missing, zero terminal escrow.** A separate read-only verifier re-read all eight signed receipts and the terminal contract identity/state: **9 pass, 0 fail, 0 unavailable**.

## Why this experiment

Existing Rust tests already cover approval before fulfillment, the strict majority boundary, supplier ineligibility, exactly-once refunds and concurrent contributions. The previously published live evidence proves 40% approval holds funds before a successful payout, as well as individual timeout refunds and one simultaneous last-contribution race. What was missing was a single live order with **exactly 50% approval** and real deadline refunds, plus explicit attempts to take unauthorized actions. This is one gap-specific experiment, not an attempt to inflate reliability counts.

## Method and limits

- Source baseline: [review-readiness 7550e04](https://github.com/Ifem1/sako/commit/7550e0407b7725d1fe5387b52a8f1e346e5cd4c1); V2 XLM WASM identity `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276` verified against the previously published V2 instance, read-only.
- Four newly generated, independent disposable test accounts funded only by official Friendbot. New contract instance [CCUDWUJSGGFQHYUPS4D6SHBYZZOEMZ353DR2LH4C4VHKYWEWG6AOYSU2](https://stellar.expert/explorer/testnet/contract/CCUDWUJSGGFQHYUPS4D6SHBYZZOEMZ353DR2LH4C4VHKYWEWG6AOYSU2). Testnet XLM only, no real funds, no USDC or mainnet experiment. Existing judge fixtures and production remained untouched.
- Target 10 test XLM, two 5-XLM installments from distinct contributors. Funding cutoff 2026-12-23 17:24:23 UTC, approval cutoff 17:25:08 UTC. Supplier declaration references a fixture and does not prove physical delivery. Each signed action is broadcast once by the unchanged SDK after recording its pending hash; eight pending hashes matched eight confirmed receipts. Three forbidden actions use actual network simulation, **not signed or broadcast**; no transaction hash/ledger fee exists for these probes. Their unsigned draft hashes and error text are archived only for traceability, not explorer links.
- Pre/post public simulations read the contract order, both participant records, escrow and all three relevant wallet balances. Reads may span adjacent ledgers; these are observed historical snapshots from fresh isolated actors, not atomic snapshots, current balance claims, or independently replayable historical reads. The separate verifier checks genuine signed receipt identity, method, signer, fee, transfer events, time boundaries and later terminal contract storage.

## Expected versus observed

| Step | Expected | Observed |
|---|---|---|
| Both 5 XLM installments | Exactly 10 held, zero payout/weight | 10 held, weight 0, not settled |
| Buyer approval before supplier declaration | Reject `WrongState` | Actual unsigned RPC preflight rejected contract error #4; all snapshotted order, participant, and wallet/escrow values unchanged |
| Supplier declaration | Does not release escrow | Confirmed receipt, zero transfer |
| Supplier approving their own address | Reject `NotContributor` | Actual unsigned RPC preflight rejected #6, all values unchanged |
| First buyer approves exactly 50% | Approval succeeds but 10 stays held | Confirmed receipt, weight 5 of 10, escrow 10, supplier unchanged, no payout transfer |
| After deadline, first refund | Exactly first buyer's 5 paid back | Confirmed receipt, escrow 5, total refunded 5 |
| First buyer tries duplicate refund | Reject `NotContributor` | Actual unsigned RPC preflight rejected #6, all values unchanged |
| Second refund | Exactly second buyer's 5 paid back | Confirmed receipt, escrow 0, total refunded 10, not settled |

This proof distinguishes a **successful approval that is insufficient for payment** from a rejected call. Neither funding nor the supplier declaration guarantees payment. At exactly half, the contract remains protected; the other contributor's refusal or inactivity means deadline refunds become available. An arbitrator and independently verified physical delivery are not implemented; supplier risk remains.

## Exact reconciliation

All values below are test XLM; fees are separate from principal.

| Observed phase | Escrow | Supplier wallet | First buyer wallet | Second buyer wallet | Approval weight | Total refunded |
|---|---:|---:|---:|---:|---:|---:|
| Fully funded, before early probe | 10 | 9999.9995894 | 9994.9736428 | 9994.9939480 | 0 | 0 |
| After early probe | 10 | 9999.9995894 | 9994.9736428 | 9994.9939480 | 0 | 0 |
| Supplier declaration | 10 | 9999.9984153 | 9994.9736428 | 9994.9939480 | 0 | 0 |
| After supplier self-approval probe | 10 | 9999.9984153 | 9994.9736428 | 9994.9939480 | 0 | 0 |
| Exactly half approved | 10 | 9999.9984153 | 9994.9730800 | 9994.9939480 | 5 | 0 |
| First refund | 5 | 9999.9984153 | 9999.9720712 | 9994.9939480 | 5 | 5 |
| After duplicate refund probe | 5 | 9999.9984153 | 9999.9720712 | 9994.9939480 | 5 | 5 |
| Second refund, terminal | 0 | 9999.9984153 | 9999.9720712 | 9999.9929392 | 5 | 10 |

Each actual refund transfers 5 test XLM and charges 0.0010088 test XLM in network fee; net wallet increase is 4.9989912. The supplier's only observed debit between full funding and expiry is its own declaration fee (0.0011741 XLM), not a principal transfer. The preflight-rejected probes are not signed transactions and incur no transaction fees. Eight confirmed contract actions charged a total of **0.0517848 test XLM**, including contract creation but excluding the free Friendbot grant. This is a testnet-specific sample, not a mainnet fee forecast.

## Real receipts and read-only verification

| Action | Ledger | Fee (stroops) | Receipt |
|---|---:|---:|---|
| Create | 6,404,577 | 152105 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/21623bf4bf55f36cf9c05c5046a6549220b7d7fdaafbb10eaf94931eb87387ad) |
| Supplier accepts | 6,404,578 | 4106 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/18350a41041e5c98840c36e7ad83cf98ebeefe5033966384af3cb43dd2e251dc) |
| First contribution | 6,404,579 | 263572 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/ab2dd6e93a07d72c583dac231ee938dee94dc74797bf0f6d0a6304d9e611c68a) |
| Second contribution | 6,404,580 | 60520 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/81f43c27ca22390915f55437f9904691f8986207376b3c3f073a0be992461673) |
| Supplier declaration | 6,404,582 | 11741 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/1791a7f996ad390c136fa7f72f6ab7df749c119a19072e5824416cc60517d560) |
| Exact 50% approval | 6,404,591 | 5628 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/29b756ede00c8fd4dece30e38f1a07458e0c7c70fea261da2bd9bb1cdf609929) |
| First refund | 6,404,611 | 10088 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/d97b723df0022b5e06d4707b576078fab8ab0a258dfb47e82e0c4fa428b6a02e) |
| Second refund | 6,404,619 | 10088 | [Stellar Explorer](https://stellar.expert/explorer/testnet/tx/3ecdc2ca1782ab2e526efb69da87e075fee69f69cf3dab2a1b65d3c658793e1a) |

The [sanitized observation journal](adversarial-testnet-2026-12-23.jsonl) carries public addresses, archived signed envelope/result XDR, exact fees, transfer amounts, ledger numbers, preflight errors and snapshots. No seed words, keys, passwords, private orders, or personal information. Test account keys existed only in process memory.

```sh
npm ci
node scripts/verify-adversarial-proof.mjs
```

The [saved verifier output](adversarial-verifier-2026-12-23.txt) records 9 pass, 0 fail, 0 unavailable. A later Testnet ledger reset, receipt retention expiry or archival can prevent reproduction; unavailable is not success. Historical preflight and balance observations are not independently replayed by this verifier.

To reproduce a fresh **bounded Testnet-only experiment** with new disposable accounts and a new order, explicitly opt in:

```sh
SAKO_ADVERSARIAL_TESTNET=1 node scripts/adversarial-testnet.mjs > fresh-adversarial-evidence.jsonl
node scripts/verify-adversarial-proof.mjs fresh-adversarial-evidence.jsonl
```

Do not run against a production or existing judge order. The script never signs or broadcasts the three known-invalid preflight calls. A run may be interrupted by public Testnet availability or timing; preserve partial evidence and reconcile any pending hash, do not blindly resend. One completed isolated case does not establish system-wide security, adoption, throughput, real-money protection, or USDC behavior.

This one additional completed V2 order is separate from the earlier nine-order reconciliation and the concurrent last-contribution experiment. It must not be retrospectively included in their original sample counts or measured fee totals.
