# Sako protected V4 (isolated XLM policy prototype)

**Experimental; not enabled by any production route.** V1, V2, V3 remain untouched. The protected application still uses the existing V2 XLM / V3 USDC strict-majority mechanism.

V4 adds an immutable integer policy in the constructor and stored order. It accepts only the native XLM asset contract and exact Stellar Testnet network ID. Existing protected order behavior is unchanged except for the approval condition; the final eligible approval pays the fixed supplier atomically.

| Policy | Encoded value | Exact approval threshold in smallest units |
|---|---:|---|
| Strict majority by contributed value | 0 | floor(target/2) + 1 |
| At least two-thirds by contributed value | 1 | target - floor(target/3) |
| All contributed value | 2 | target |

These conditions are based on deposited money, **not** on headcounts or unique humans. A dominant contributor may satisfy a threshold alone. Higher requirements can prevent payout even when the supplier has declared fulfillment; after the immutable expiry, contributors must personally claim eligible refunds. Sako does not independently verify fulfillment or arbitrate disputes. Never use a test token as real money.

A V4 link binds the selected policy in the versioned manifest digest **and** the on-chain order. The SDK verifies both before preparing an operation. A caller must separately pin the reproduced V4 WASM hash; the hash cannot come from the invitation itself. The supplier accepts the exact digest. No mutation method is provided.

## Verification

Use Rust 1.90.0 and install the wasm32v1-none target before running:

```sh
cargo +1.90.0 test --locked --manifest-path contract-v4/Cargo.toml
contract-v4/build-wasm.sh
sha256sum contract-v4/target/wasm32v1-none/release/sako_protected_policy.wasm
```

If `CARGO_TARGET_DIR` is set, the WASM is under that directory. The compiler retains path normalization. The 14 passing local contract tests cover exact policy boundaries (including odd targets), insufficient approval with held funds, duplicate and unauthorized approvals, all policies, failed payout rollback, exact deadline refunds, TTL maintenance, network and asset checks, and invalid policy rejection. These are deterministic Soroban host tests, not network evidence.

The optional `scripts/v4-policy-testnet.mjs` proof requires explicit `SAKO_TESTNET_WRITE=1` and accepts a release WASM path and output JSON path. It funds only disposable wallets with official Friendbot test XLM. It uses fresh orders, never modifies historical evidence, stops on a failed assertion and does not automatically retry submissions. Keep the output as evidence only when the full run completes, and independently verify its actual receipt hashes.

Do not enable V4 in the application until signed Testnet payout/refund proof, independent reconciliation, version-aware UI, wallet discovery, history, restoration and browser verification are complete. This prototype does not alter historical deployments or enable V4 USDC.
