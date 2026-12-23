# Stellar Hacks: Full Orbit submission packet

**Project:** Sako  
**Tagline:** Buy together. Pay only when the agreed conditions are met.  
**Try it:** [Public judge walkthrough](https://sako-group-orders.vercel.app/judge)  
**Source:** [Public repository and run instructions](https://github.com/Ifem1/sako)  
**Proof:** [Soroban contract identities and verified Testnet receipts](EVIDENCE.md)  
**Submitted demo:** [Watch the 1:39.523 proof-first recording](https://youtu.be/zIXW3R2PKdU) · [Exact video-to-ledger receipt map](DEMO_EVIDENCE.md)  
**Entry:** [DoraHacks #56032](https://dorahacks.io/build/56032), submitted December 22, 2026.

## Description

When a group trip falls through, getting your money back shouldn’t mean chasing the friend who collected it. Sako lets a group fund one shared purchase in installments using XLM or official Circle USDC on Stellar Testnet. The named supplier accepts fixed terms before anyone contributes. Reaching the target holds the funds, rather than paying the supplier. The supplier declares fulfillment, then contributors representing more than half the funding target must approve release. If the group misses a cutoff, each contributor can claim their own share.

## Why Stellar

Soroban enforces the payment destination, funding target, deadlines, approval weights, and exact refund amounts. In the judge walkthrough, you can try a simulated installment, inspect separate XLM and USDC orders that held funds until approval, and verify individual timeout refunds against genuine Testnet receipts. You can also create a fresh quote with free Testnet funds without installing a wallet. Sako does not independently verify delivery. Approval is weighted by the amount contributed, not by headcount: one wallet funding more than half may authorize payout alone after the supplier declaration. Suppliers face non-approval risk and no independent arbitration is provided. No real funds are used.

## Entry checklist

- Official event: [DoraHacks](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Official cutoff: **December 29, 2026 at 20:00 UTC / 21:00 WAT**. The organizer’s public requirements are an open-source repository with a clear README, verifiable Stellar deployment, and run instructions or a live link. A demo video is optional.
- The entry includes the public repo, public app and ledger proof. [Architecture](ARCHITECTURE.md), [security scope](SECURITY.md) and [SDK](SDK.md) are public.
- [Submitted proof-first demonstration](DEMO_STORYBOARD.md) shows held test USDC, payout, and independent refund claims before 0:30. The exact receipts are in [the canonical demo map](DEMO_EVIDENCE.md).
- The submission was confirmed on December 22, 2026. The owner-approved December 23 runtime improvements are live on the same public app and judge URLs: protected homepage simulation, copyable settlement summary, independently verified adversarial receipts and configurable contribution-weighted thresholds for new XLM orders. The original video describes the original strict-majority flow and is unchanged; [V4 evidence](contract-v4/README.md) separately demonstrates the two-thirds and unanimity options. This document does not represent an edit to the submitted DoraHacks entry.
