# Verification results

The independently reviewed baseline was `ca772300b07b8086e9832707bdd9248310a7692f` ([passing CI](https://github.com/Ifem1/sako/actions/runs/50886361030)). The checks below keep controlled browser tests, local Soroban execution and genuine Stellar Testnet evidence separate.

| Check | Reproduction | Result |
|---|---|---|
| JavaScript and Testnet read checks | `SAKO_TESTNET_READ=1 npm test` | 102 passed, 0 failed, 0 skipped. Includes fresh V2/V3 signed-receipt reads and controlled journal, wallet adapter, recovery and supplier-discovery tests. |
| Frontend bundle and dependencies | `npm ci && npm run build`; `npm audit --omit=dev --audit-level=high` | Build passed; production dependency audit found zero known vulnerabilities in the npm advisory result. It is not a comprehensive security audit. |
| Protected XLM verifier | `node scripts/verify-protected-evidence.mjs` | 17 checks passed. No failures or unavailable checks. |
| Official USDC verifier | `node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc` | 19 checks passed. No failures or unavailable checks. Confirmed conditions, transfers and exact terminal balances. |
| XLM SDK examples | [Reproduction and signed journals](evidence/SDK_LIFECYCLE.md) | Three distinct signed scenarios: protected payout, funding-timeout refunds and fulfillment-timeout refunds. |
| Contract releases | [Pinned hashes/build instructions](README.md), [GitHub Actions](https://github.com/Ifem1/sako/actions) | V1, V2 and V3 deployed contracts are unchanged. CI runs locked V2/V3 tests and checks both protected WASM hashes; V1 has a separately pinned compatibility host test. |
| Supplier workspace | [Read-only discovery scope](DISCOVERY.md) | Genuine unsigned Horizon/RPC reads rediscovered an order the supplier had not accepted and a separate settled order. No global supplier inbox or plaintext invitation recovery. |
| Recovery | [Storage recovery tests and live TTLs](STORAGE_RECOVERY.md) | Scoped V2/V3 review, signer and quote tests passed. Actual archived-entry restoration remains unverified; a real live TTL read does not establish restoration. |

The shared journal is browser-local. Controlled faults cover mismatched, interrupted and unresolved outcomes, but no write was resent to force a failure on Stellar Testnet. Browser width testing is not physical-device or screen-reader certification. See [evidence types and receipts](EVIDENCE.md) and the [acceptance matrix](ACCEPTANCE.md) for open checks. Compare the exact new production revision against its workflow before using these results for submission.
