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

See [ACCEPTANCE.md](ACCEPTANCE.md) for current gates, [TEST_RESULTS.md](TEST_RESULTS.md) for verification scope, and [SUBMISSION.md](SUBMISSION.md) for the public deliverables. Entry [#56032](https://dorahacks.io/build/56032) was submitted December 22 with the [proof-first video](DEMO_EVIDENCE.md). Do not automatically submit again or promote an unreviewed branch. The December 22 production revision `21e6a787240926a91bc3108f2edc04c0b739f0b4` is the review baseline; inspect deployment metadata again before any promotion.

## December 23 verified Testnet release

The live release combines the protected homepage simulation, shareable settlement summary, independent exact-half and individual refund evidence, and V4 native-XLM immutable approval policies. V1–V3 remain pinned. Run `node scripts/verify-v4-policy-evidence.mjs evidence/v4-policy-testnet.json contract-v4/target/wasm32v1-none/release/sako_protected_policy.wasm` and `cargo +1.90.0 test --locked --manifest-path contract-v4/Cargo.toml`. [V4 proof and limitations](contract-v4/README.md). Hosted two-thirds creation-to-payout passed all five signed app actions; all four prior orders read correctly in the hosted browser. Application CI passed all four jobs on 1568b1edba23b1e592cdb4c8376e7fa4de4e59a4. Read-only reproduction: `node scripts/verify-hosted-v4.mjs`. Owner-approved production runtime was promoted to `2508de5d55c81b25aa9079c0d6318f028175cdbe`; [post-merge CI](https://github.com/Ifem1/sako/actions/runs/51401810153) passed all four jobs. The subsequent documentation-only correction changes no runtime or contract code. Leave production and the entry frozen unless a material problem is found.
