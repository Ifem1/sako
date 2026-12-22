# Maintaining Sako

The public frontend at [sako-group-orders.vercel.app](https://sako-group-orders.vercel.app/) must point only to Stellar Testnet. Compare [GitHub main](https://github.com/Ifem1/sako/commits/main), the Git source of the production alias in Vercel, and the exact [GitHub Actions run](https://github.com/Ifem1/sako/actions). Do not assume that a queued deployment or preview alias is production.

Keep the V1 standard XLM, V2 protected XLM, and V3 protected official Circle USDC code identities and receipts intact. [Evidence](EVIDENCE.md) records those identities and distinguishes a simulation, a read-only ledger check, a local host test, and a signed Testnet transaction.

## Reproduce

```sh
npm ci
npm run build
SAKO_TESTNET_READ=1 npm test
npm audit --omit=dev --audit-level=high
node scripts/verify-protected-evidence.mjs
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
node scripts/inspect-archive-ttl.mjs
for journal in evidence/sdk-lifecycle-testnet/*.jsonl; do
  node examples/verify-sdk-lifecycle-testnet.mjs "$journal" || exit
done
```

The [README](README.md) has locked WASM build commands. [Storage recovery](STORAGE_RECOVERY.md) describes the controlled archive fixtures. Test live archive restoration only against a disposable, verifiably archived instance; keep the exact fee, pre/post balances, record and receipt. Do not alter the published judge cases to force an expiry. Do not retry a payment with an unresolved submission. Never commit seed material, test wallet backups or signing artifacts.

See [ACCEPTANCE.md](ACCEPTANCE.md) for current gates, [TEST_RESULTS.md](TEST_RESULTS.md) for verification scope, and [SUBMISSION.md](SUBMISSION.md) for the public deliverables. Preparing a submission or recording does not publish it or submit the entry.
