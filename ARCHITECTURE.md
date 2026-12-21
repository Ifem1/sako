# Architecture

Sako has a static web client hosted on Vercel, a read-only guest path to public Stellar Testnet RPC, and a wallet adapter for signed Stellar transactions. There is no private balance store or server-side signing service.

```mermaid
flowchart LR
  Visitor[Guest or organizer] --> App[Static Sako application on Vercel]
  Invite[Shared order link] --> App
  App -->|Read pinned code, terms and participation| RPC[Public Stellar Testnet RPC]
  App -->|Review one exact Testnet action| Wallet[Temporary, encrypted local or external wallet]
  Wallet -->|Signed envelope stays Testnet-only| RPC
  RPC -->|Execute and retain receipt| Contract[Soroban V1, V2 or V3]
  Contract -->|Audit committed result| Evidence[Public ledger and transaction receipts]
```

V1 (immediate release) and V2 (protected release) are different WASM code identities. Existing links still route to V1. The latter keeps a quote and total in instance storage and a separate persistent entry per contributor. V2 uses the Stellar native asset contract; V3 preserves the same protected lifecycle for the pinned official Circle Testnet USDC asset with seven-decimal integer accounting. Fees for both are paid in test XLM. Fixed, versioned order terms are not editable after creation.

1. Organizer creates a protected quote with funding and fulfillment cutoffs.
2. The named supplier signs acceptance of the exact terms before any payment is accepted.
3. Buyers contribute any positive installment up to the remaining amount.
4. A funded order remains in escrow. A supplier may make one fulfillment declaration.
5. Eligible contributors approve; a strict majority by paid weight releases the whole target to the named supplier.
6. An underfunded order after the funding cutoff, or a fully funded unapproved order after the fulfillment cutoff, allows individual claims. Settled and refundable are mutually exclusive.

## Where it fits

[Splitwise](https://kb.splitwise.com/getting-started/how-do-i-use-splitwise) is a good fit for recording and settling shared expenses, especially when no upfront pooling is needed. [Trustless Work](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-types) provides milestone escrow with explicitly named release roles. Sako's intended niche is one purchase funded through unequal installments by multiple members, with the supplier accepting terms upfront and the contributors' paid-weight approval controlling a single payout or deadline recovery.

That is product positioning, not evidence of a market moat. A conventional merchant with strong refund processes may already solve the problem. Wallet setup, testnet-only support, unknown supplier identity, trustline and issuer requirements for USDC, exchange exposure on XLM, and contributors' ability to approve the outcome are adoption constraints. No merchant interviews, usage statistics or adoption claims are asserted.

The workspace adds linked views for local saved orders, signed-Testnet receipts, refund eligibility, and read-only public wallet checks. The browser can optionally keep an encrypted Testnet wallet record and unlock locally; no server account database or payment authority is added. See [wallet boundaries](TESTNET_WALLET.md).
