# Targeted review release — December 23

This review candidate strengthens transparency and judging evidence, not settlement logic. The submitted production revision is `21e6a787240926a91bc3108f2edc04c0b739f0b4`; do not assume this branch has been promoted. The existing V1, V2 and V3 contracts, SDK transaction construction, escrow balances, and judge receipts remain unchanged. No additional signed transactions were required for these interface changes.

## Acceptance checks

- Supplier view states the buyer non-approval risk before acceptance and fulfillment, including the lack of independent arbitration.
- Contribution form explains weight by paid amount. When the wallet and contribution have verified data, the display previews the resulting percentage before signing, with an explicit majority warning.
- Approval threshold uses exact base-unit integer arithmetic: floor(target / 2) + 1. Exactly 50% is insufficient. The display is informational; the contract decides authorization.
- Refund guidance distinguishes disconnected wallet, unavailable record, pending transaction, claimable amount, and no remaining claim. Refunds require an individual signature using the contributing wallet.
- The judge page lists the exact USDC receipts shown in the first 30 seconds of the submitted video before its unchanged historical examples. The simulation remains explicitly labeled. See [canonical evidence](DEMO_EVIDENCE.md).

Local clean dependency install, build and 109 JavaScript checks (including both opt-in live Testnet reads) passed with zero failures. Four new tests cover exact majority arithmetic, supplier/voting state, refund help, and video-to-receipt links. The hosted USDC read-only evidence verifier also passed. These results are distinct from fresh signed network tests and do not claim native wallet signing, real-world adoption or live archival recovery.

## Human pilot plan — not a completed pilot

Recruit one actual supplier or small business owner, one organizer and preferably five to ten independent contributors. Use only faucet-funded test XLM with disposable or encrypted Testnet wallets. No real sale, delivery or money; participation and anonymized feedback are optional. Do not collect wallet passwords, keys, backups or personal order details.

1. Observe the existing group-payment workaround before discussing Sako.
2. Create a new protected 10 test XLM order. With five contributors, each chips in 2; otherwise choose the goal and installment sizes appropriate to the actual group. Supplier accepts, then declares mock fulfillment. Verify full funding holds funds; obtain weight strictly above half and verify exact supplier payout.
3. Create a distinct order, collect less than its target, wait for its agreed funding deadline, then observe independent claims by the actual contributors. Reconcile each amount and remaining escrow; distinguish fees.
4. Record invitations, actual participants, attempted versus completed tasks, assistance needed, first-contribution time, correct understanding of approval and refund rules, supplier willingness and objections, and each refund receipt. Record failures and dropouts. Target at least 80% unassisted completion and comprehension and exact recovery for all legitimately claimed amounts; do not report targets as observed results.

Ask the supplier what protections would be needed against withheld payment and what terms they would accept. Ask contributors whether they understood who can approve, who can claim, and whether they would use this in a real purchase. Publish only consented, anonymized feedback and genuine test outcomes. No external participants or pilot results are claimed yet.

## Review candidate browser checks

The protected and judge pages now retain comfortable side gutters on narrow viewports. Real local Firefox browser smoke checks covered all 13 routes at 360, 768 and 1440 pixels (39/39 direct loads, no horizontal overflow or page exceptions). These are local viewport checks, not physical-device coverage. Separate managed Chrome checks on the hosted review preview opened both exact demo orders and read the verified paid and fully refunded USDC terminal statuses from Stellar. The original production deployment was not promoted or modified.

## Second targeted review pass

- [Protected homepage simulation](HOMEPAGE_DEMO.md) is now the default; the original standard example remains accessible. Actual Firefox checks exercised the full simulated protected and standard paths at 360, 768 and 1440px: 39/39 interaction/state/layout checks, no page exceptions or outbound requests during simulation.
- [Settlement-readiness summary](SETTLEMENT_SUMMARY.md) uses verified recorded principal accounting, immutable terms, exact deadlines and weighted approval; copied snapshots are dated and no messages or transactions are sent.
- [Separate adversarial Testnet evidence](evidence/ADVERSARIAL_PROOF.md) shows the exact 50% approval boundary, a genuine cutoff, two separate refund claims and terminal zero escrow. Rejected unauthorized and duplicate actions were unsigned preflights; they are not counted as broadcasts.
- Integrated JavaScript suite with both opt-in live read cases passed 118/118. Production build passed. The local Firefox direct-route smoke suite passed 39/39 at 360, 768 and 1440px. These are local viewport checks rather than physical-device testing. No existing contract or historical fixture was changed.
- External human recruitment and pilot execution are intentionally not part of this review pass. No adoption or pilot result is claimed.
