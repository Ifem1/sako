# Judge walkthrough (under three minutes)

Start at [the live judge walkthrough](https://sako-group-orders.vercel.app/judge). It links directly to the interactive demo and the two verified Testnet cases.

This Testnet release keeps the original Sako workflow and adds protected payment for purchases where the group should not pay just because everyone chipped in. It addresses the case where a group wants to fund a booking or shared order before paying the merchant.

1. **Try without a wallet.** In the original trip dashboard, add one simulated installment and watch both totals change. This simulation does not submit any Stellar transaction.
2. **Inspect a real protected order.** Open the signed Testnet order from the judge page. The group funded the order through installments. The final installment left the funds held. The supplier then declared fulfillment and the buyers' eligible approvals released the agreed amount.
3. **Compare a timeout.** Inspect the separate fully funded order with no valid release before its cutoff. Check the contributor refund receipts. A timeout is not a refund of an order already paid to the supplier.
4. **Run the evidence verifier.** It checks the receipt envelopes, contract code identity, caller, exact manifest and token transfer events via public Testnet RPC, without a wallet or keys. A live RPC may prune history or the Testnet may reset.

To run a fresh protected order, use a disposable Varial Testnet account or choose **Try without a wallet extension** inside the protected workspace. Explicitly request free test XLM, keep the tab open, and use a different tab and separate wallet for each role. A temporary key is erased on reload or close and has no recovery. The organizer, supplier and buyers are different roles. The same supplier account cannot directly approve its own payout. Use small test XLM amounts; do not send real money. Statements about real delivery are outside what Sako verifies.

Protected USDC has separate [issuer, trustline and historical Testnet proof](USDC_PREVIEW.md).
