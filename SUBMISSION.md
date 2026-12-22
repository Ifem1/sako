# Stellar Hacks: Full Orbit submission packet

**Project:** Sako  
**Tagline:** Buy together. Pay only when the agreed conditions are met.  
**Try it:** [Public judge walkthrough](https://sako-group-orders.vercel.app/judge)  
**Source:** [Public repository and run instructions](https://github.com/Ifem1/sako)  
**Proof:** [Soroban contract identities and verified Testnet receipts](EVIDENCE.md)

## Description

When a group trip falls through, getting your money back shouldn’t mean chasing the friend who collected it. Sako lets a group fund one shared purchase in installments using XLM or official Circle USDC on Stellar Testnet. The named supplier accepts fixed terms before anyone contributes. Reaching the target holds the funds, rather than paying the supplier. The supplier declares fulfillment, then contributors representing more than half the funding target must approve release. If the group misses a cutoff, each contributor can claim their own share.

## Why Stellar

Soroban enforces the payment destination, funding target, deadlines, approval weights, and exact refund amounts. In the judge walkthrough, you can try a simulated installment, inspect separate XLM and USDC orders that held funds until approval, and verify individual timeout refunds against genuine Testnet receipts. You can also create a fresh quote with free Testnet funds without installing a wallet. Sako does not independently verify delivery. No real funds are used.

## Entry checklist

- Official event: [DoraHacks](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail). Official cutoff: **December 29, 2026 at 20:00 UTC / 21:00 WAT**. The organizer’s public requirements are an open-source repository with a clear README, verifiable Stellar deployment, and run instructions or a live link. A demo video is optional.
- Attach the public repo, public app and ledger proof. [Architecture](ARCHITECTURE.md), [security scope](SECURITY.md) and [SDK](SDK.md) are public.
- [108-second final motion-graphics demonstration](DEMO_STORYBOARD.md). If including a video, attach it only after it is recorded, reviewed and reachable from a signed-out browser. Do not substitute an outdated MP4 or claim one was uploaded.
- Preparing this packet is not submission.
