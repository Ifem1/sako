# Sako continuation

Sako runs on Stellar Testnet at [sako-group-orders.vercel.app](https://sako-group-orders.vercel.app/). Use `main` for public source and check the current Vercel production alias for the deployed revision. A docs-only change can lead production without changing the runtime. Never turn on mainnet or ask for existing wallet secrets.

## Known verified baseline

- Running release `c7c4af42c760b18f9864ce6dc5511018186d6bda` was deployed as `dpl_4PgJ62p3gLd5CcAf2qSKdMyNM44e`. The [matching CI run](https://github.com/Ifem1/sako/actions/runs/50829730498) passed. `2cf303314feb24079c297dc159db70a141b5eac3` changed only the public README, not the build.
- V1 and V2 deployed byte identities and links are distinct. Do not change those identities or replace existing receipts. See [EVIDENCE.md](EVIDENCE.md), [SDK.md](SDK.md), and [TEST_RESULTS.md](TEST_RESULTS.md).
- Protected orders hold funds after reaching the target. The named supplier declares fulfillment; approval strictly above half the group target releases the full payout. An attestation is not verified delivery. An expired eligible contributor makes an individual signed claim.
- The hosted saved wallet previously reopened the same address after a reload and signed a fee-only order. Native Varial signing was not exercised in the managed browser; keep this limitation distinct from browser-local signing. Real restoration of archived Testnet records has not been demonstrated.

## Reproduce

```sh
npm ci
SAKO_TESTNET_READ=1 npm test
npm run build
node scripts/verify-protected-evidence.mjs
node examples/read-verified-orders.mjs
cargo +1.90.0 test --locked --manifest-path contract-v2/Cargo.toml
./contract-v2/build-wasm.sh
```

See [STORAGE_RECOVERY.md](STORAGE_RECOVERY.md) for the separate, opt-in local archival fixture. Genuine writes require explicit Testnet opt-in, free faucet funds, temporary accounts, and a persisted transaction hash before submission. Keep credentials, wallet backups, unsigned authorization material, and caches out of Git. Never retry a submitted operation while its outcome is unknown.

## Release boundaries

- The supported V3 asset is only official Circle Testnet USDC. Keep any future asset out until trustlines, signed settlement and signed refunds reconcile independently. Do not replace the official asset with a lookalike.
- Age and refresh the documentation using current on-chain and CI evidence. Use [ACCEPTANCE.md](ACCEPTANCE.md) for what is verified, partial, blocked, or deferred, not the wording from prior prototypes.
- Use the public judge workspace and the matching final recording or storyboard. Do not use an older demo as proof of features that appeared later. Build preparation does not grant authorization to upload externally or submit the contest entry.
