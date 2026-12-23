# Verify Sako in three minutes

Start with the [submitted 100-second video and exact proof map](DEMO_EVIDENCE.md), or open [For judges](https://sako-group-orders.vercel.app/judge). The first 30 seconds show the fresh hosted USDC cases; the judge page links earlier genuine historical cases in the same assets. No sign-in, wallet or funds are needed to inspect the examples.

1. **Try an installment (simulation).** Add 125 demo credits in the trip dashboard. Your share and the group total update together. This does not send a Stellar transaction.
2. **Inspect paid orders (live ledger reads).** Open the verified XLM order and the paid USDC order. The [XLM final installment](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c) and [USDC final installment](https://stellar.expert/explorer/testnet/tx/08498dc199b8f123a4b48cf9036d7d01cd7fde5d16b22a851585abe2c431ce56) each reached the target without paying the supplier. The qualifying approval later released [10 test XLM](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) and [1 test USDC](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) in their respective orders.
3. **Inspect separate timeout orders (live ledger reads).** The judge page links to the two contributors’ refund receipts in each asset. A missed cutoff allows each contributor to claim only their own payment; it cannot refund an order already paid to the supplier.
4. **Reproduce the checks.** From the repository, use [the verification commands and evidence registries](EVIDENCE.md). They check Testnet receipts and outcomes without signers. Public endpoints can prune data or become unavailable.

## Create a fresh protected order

Open [Protected](https://sako-group-orders.vercel.app/protected), choose XLM or [official Circle test USDC](USDC.md), and use a disposable or encrypted Testnet wallet. Use a separate wallet for the supplier; a temporary wallet is lost on reload or close. USDC needs the official trustline and separate faucet credit. Test XLM covers fees and reserves in both modes.

View the order as a guest, then have the supplier accept the quote. Contribute in installments, confirm the fully funded escrow is still holding funds, and have the supplier declare fulfillment. For payout, contributors representing strictly more than half of the funding target must approve. Try a separate order with an unmet deadline to see an individual claim. The gate uses contribution weight, not number of people; the supplier’s declaration does not independently verify delivery.
