# Homepage: the protected-order story
The default homepage card is a **wallet-free, deterministic teaching simulation** of the existing protected settlement policy, not a contract invocation. It does not use a wallet, create an order, or issue a real transaction. All amounts are demo credits. The judge walkthrough links real hosted testnet evidence for the same sequence, not for the illustrative 100-credit balances.

## 30-second walkthrough
1. Start with a supplier who accepted the fixed terms and two contributors who paid 40 credits each. Your 20 credits reach the 100-credit goal. The escrow shows 100 and the supplier shows zero.
2. Try approval before fulfillment. The simulation rejects the action without changing the simulated balances, matching the contract's `WrongState` gate.
3. Act as the named supplier and declare fulfillment. This is a declaration, not independent proof of delivery.
4. As member A, approve 40 credits. The vote is valid but insufficient: escrow remains 100; supplier remains zero. Add your 20-credit approval. At 60%, strictly over half of the target, the supplier is paid 100 and escrow is emptied.
5. Switch to a **separate** fully funded order that missed its fulfillment deadline. Claim your 20 credits. Escrow drops to 80; other members still must claim. Switch simulated members and claim 40 each. All three individual refunds sum to 100, escrow becomes zero, and supplier receives zero. These are simulated claims, not auto-refunds.

The older immediate-settlement simulation is available via **Try standard mode (immediate payment)**. It deliberately shows the different legacy behavior and does not use protected approval rules. Switching modes or examples resets that sample. The real historical evidence remains at `/judge`.

## Reproduce
Run `npm ci && npm test && npm run build`. The homepage-specific state and DOM tests are in `test/homepage-protected-demo.test.mjs` and check rejected transitions, held funds, payout, individual refunds, repeat-claim prevention and legacy control behavior.
