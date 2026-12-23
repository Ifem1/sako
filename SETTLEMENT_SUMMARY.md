# Protected-order settlement summary

This view adds no contract method, payout authority, transaction or fee. The existing protected-order link still resolves the same fixed manifest against the configured contract hash on Stellar Testnet. The view uses the existing verified order read and participant read.

- Recorded held principal = funded minus recorded refunds and the settled payout. If settled, the funded amount is recorded as paid to the supplier; if unsettled, paid is zero. This describes the order accounting, not a separate token balance check or independently verified delivery.
- Immutable recipient, UTC deadlines, goal, funding and exact contribution-weighted approval remain visible together. A full goal alone is not payable. No independent dispute service is implied.
- Next steps distinguish the named supplier, verified contributors, guests, pending transactions, and unresolved participant records. Final on-chain preflight still determines authorization.
- Copy verified summary creates dated plain text with the public recipient, amounts, deadlines, policy, refund conditions, and original verification link. The timestamp is when the local read completed, not the ledger close. The text is a snapshot and can go stale. Copy is disabled during a refresh or failed read, and the user must refresh after 60 seconds. On clipboard denial, the read-only selectable text is shown; nothing is sent externally.
- Existing saved link and copy-link functions remain available. Signing, refund and supplier acceptance behavior are unchanged.

Verify with `SAKO_TESTNET_READ=1 npm test` and `npm run build`. The tests include exact principal reconciliation across states, denied clipboard and failed/in-progress refresh, and wallet role transitions. Live read checks are opt-in; no new signed transaction was needed. Production deployment and historical evidence remain untouched.
