# Sako | Development provenance

The public Git history is preserved. The development record below distinguishes observable repository timestamps, evidence, and earlier local work. Dates are UTC.

| Date | Observable checkpoint |
|---|---|
| 18 Dec 2026, 10:45 | Earlier Sako web preview deployed, according to the project owner’s retained Vercel deployment metadata. This is a dated deployment milestone, not a claim of exact first local edit time. |
| 19 Dec 2026, 10:38:15 | [Successful V1 WASM upload](https://stellar.expert/explorer/testnet/tx/0786bd4d40515046740051037d816a81a50d4471aef0e33cf3ebaa354ab9b347), Stellar Testnet ledger 6330608. The public ledger timestamp was independently re-read on 23 Dec. |
| 19 Dec 2026, 10:38 | [Initial commit](https://github.com/Ifem1/sako/commit/abfd6f4f17be1b33ec71b2e347910eb0a6808788) |
| 19 Dec 2026, 10:41 | [Recovered V1 source and web build](https://github.com/Ifem1/sako/commit/60733513348618023b0b2c2c634545f2b083a557). The earlier checkout was unavailable; Rust source was reconstructed to reproduce the recorded deployed V1 WASM byte-for-byte. The web build was recovered and verified. "Recovered" refers to that restoration of Sako artifacts, not evidence of a third-party project or a separately existing product. See the [V1 and later evidence](EVIDENCE.md). |
| 21 Dec 2026, 19:58 | [Official test USDC release candidate](https://github.com/Ifem1/sako/commit/ca772300b07b8086e9832707bdd9248310a7692f) with verified payout and two refund claims. Earlier XLM-only contract records preserved. |
| 21–22 Dec 2026 | Separate protected XLM and USDC cases, SDK integration, embedded wallet, hosted browser runs, and recorded archival limits; see the [public acceptance matrix](ACCEPTANCE.md) and [evidence](EVIDENCE.md). |
| 22 Dec 2026, 08:43 | [Final hosted lifecycle with asset-label fix and release evidence](https://github.com/Ifem1/sako/commit/ec93f172ef60e75c449e43ff6ee1ec96dc480587). |
| 22 Dec 2026 | Demo edited and [official entry submitted](https://dorahacks.io/build/56032); public [video-to-receipt mapping](DEMO_EVIDENCE.md). |
| 22 Dec 2026, 20:48 and 20:53 | [Monogram and favicon](https://github.com/Ifem1/sako/commit/9e34685e7f3641de6b9fec2d4f4e3a51e964c434); [dependency-only Axios security update](https://github.com/Ifem1/sako/commit/21e6a787240926a91bc3108f2edc04c0b739f0b4). Existing financial contract behavior unchanged. |

The visible initial commit dates do not by themselves prove the first local edit date. Earlier design/build work was local to Sako; the exact initial local source timestamp is not reconstructed here. Git history and Testnet upload/creation receipts are the authoritative public milestones. These dated records fall after the [event start on 14 December](https://www.risein.com/programs/stellar-hacks-full-orbit). The project uses AI-assisted development, with reproducible locked Rust/JavaScript dependencies, genuine signed Testnet evidence and manual review. Open-source dependencies are not claimed as original work. No claim about organizer eligibility beyond the observable evidence is made; additional provenance questions should be answered with original records rather than guessed dates. See the [license](LICENSE), lockfiles and [build instructions](README.md).
