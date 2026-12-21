# Claims and boundaries

- You can inspect testnet payment and refund examples without signing in. Try the [live judge page](https://sako-group-orders.vercel.app/judge), then open the referenced receipts.
- In protected mode, the designated supplier must first accept the committed quote. Reaching the funding goal **holds** the money. After the supplier's declaration, contributors representing **more than half of the funding target** must approve before settlement. A single contributor above that threshold can approve payment; several addresses need not represent several people.
- Unmet funding or approval deadlines allow depositors to claim their own payment, if funds have not already settled. There is no promise of automatic refunds without a transaction or guarantee of delivery.
- These claims describe the recorded Stellar Testnet cases, not a production financial service. Evidence is in [EVIDENCE.md](EVIDENCE.md), technical boundaries in [SECURITY.md](SECURITY.md), and current exclusions in [LIMITATIONS.md](LIMITATIONS.md).
- Testnet-only USDC or storage work must not be called publicly verified unless genuine receipts and resulting balance/state checks exist. A simulation, local test or TTL extension is not a substitute for real archive restoration.
