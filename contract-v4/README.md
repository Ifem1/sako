# Sako protected V4 (experimental XLM policy contract on Stellar Testnet)

**Experimental, enabled in the live Testnet application as of December 23, 2026.** V1, V2 and V3 remain untouched. The protected application defaults to V2 strict-majority XLM, uses V3 strict-majority official USDC, and offers V4 two-thirds or unanimity for new XLM orders.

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

V4's release was gated on signed Testnet payout and refund proof, independent reconciliation, version-aware UI and local regression tests, plus a genuine hosted creation-to-payout journey. Live archival restoration and native extension signing remain unverified. V4 does not alter historical deployments or enable V4 USDC.


## Signed disposable Testnet experiment

Two independent path-normalized release builds reproduced SHA-256 `07606ff0fec2f1afaa8b1c9716af35693fc879c044d74b03b398382d0de647a6`. Testnet upload [receipt](https://stellar.expert/explorer/testnet/tx/cbf6c422823afa026c7c79608040f67c4bc5fe598c8539491266a4522af36605).

The independently checked [evidence ledger](../evidence/v4-policy-testnet.json) contains 30 signed transaction receipts across four fresh orders. Read-only verification passed 30/30 receipt checks, with every actual transfer, code pin, policy, immutable terms and current terminal escrow independently authenticated. No prior judge record was touched.

| Policy | Target | Held after insufficient approval | Terminal result | Order |
|---|---:|---:|---|---|
| Strict majority | 10 test XLM | **10 test XLM** held with 5 approved | 10 XLM payout, 0 escrow | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CBBJZ23OKMRMM2OCLQWMJHQXEWLZL6J3WEBUMYZUIZSPSWBHAOLX5QD4) |
| Two-thirds | 10 test XLM | **10 test XLM** held with 6.6666666 approved | 10 XLM payout, 0 escrow | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CCZFAR74HIDQTEBQZEG2Z7MQ2MBBNZGRSHR4IZK6VVT5RWMTJ2KXHPBV) |
| Unanimity | 10 test XLM | **10 test XLM** held with 9.9999999 approved | 10 XLM payout, 0 escrow | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CBDEZFRFICOFLUAQHEJGZOEOTAZ2K4MAMK4KDNUISJXFTWAKMF7GXTHT) |
| Unanimity timeout | 5 test XLM | **5 test XLM** held with 4 approved | 4 + 1 XLM individual refunds, 0 escrow | [Testnet contract](https://stellar.expert/explorer/testnet/contract/CC76JCYETUJ6MXC4SS6GW46OGBTQUYKOST5RMDX63BQN74IYMCYNB6YN) |

The threshold checks use exact stroops. At exactly 50% approval, strict-majority funds stayed held; 5.0000001 was the minimum. The two-thirds test held at 6.6666666; the unanimity test held at 9.9999999. The timed-out unanimity order held at 4/5 and both original wallets reclaimed their exact deposited principal (fee accounted separately). Verification:
```sh
node scripts/verify-v4-policy-evidence.mjs evidence/v4-policy-testnet.json /path/to/reproduced/sako_protected_policy.wasm
```

**Live Testnet integration:** the native-XLM selector includes original V2 strict majority, V4 two-thirds, and V4 unanimity; V4 strict majority remains callable through the SDK. The combined release passed 134/134 JavaScript tests and four CI jobs. The [hosted browser proof](../evidence/HOSTED_V4.md) independently reconciles five signed actions and a 1-XLM payout with zero escrow. All four SDK proof orders and both original hosted USDC outcomes were read and verified on production without a wallet. [CI run on the deployed revision](https://github.com/Ifem1/sako/actions/runs/51401810153). Hosted V4 refund signing was not repeated; the actual V4 timeout refunds are proven by the SDK experiment above. Native Varial signing and live archival restoration remain unverified.
