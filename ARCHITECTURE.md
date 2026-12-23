# Architecture

Sako has a static web client hosted on Vercel, a read-only guest path to public Stellar Testnet RPC, and a wallet adapter for signed Stellar transactions. There is no private balance store or server-side signing service.

```mermaid
flowchart LR
  Visitor[Guest or organizer] --> App[Static Sako application on Vercel]
  Invite[Shared order link] --> App
  App -->|Read confirmed activity by public address| Horizon[Stellar Testnet Horizon]
  App -->|Read pinned code, terms and participation| RPC[Public Stellar Testnet RPC]
  App -->|Review one exact Testnet action| Wallet[Temporary, encrypted local or external wallet]
  Wallet -->|Signed envelope stays Testnet-only| RPC
  RPC -->|Execute and retain receipt| Contract[Soroban V1, V2, V3 or V4]
  Contract -->|Audit committed result| Evidence[Public ledger and transaction receipts]
```

The app verifies each order against its pinned WASM identity. Existing Standard orders route to V1; new protected XLM orders default to V2, official Circle Testnet USDC orders use V3, and the live Testnet application offers V4 native XLM with immutable alternative approval thresholds. Protected orders keep the quote and total in instance storage and a separate persistent entry per contributor. V3 confirms the official USDC Stellar Asset Contract; amounts use seven-decimal integer units. Fees for both assets are in test XLM. Fixed, versioned order terms are not editable after creation.

1. Organizer creates a protected quote with funding and fulfillment cutoffs.
2. The named supplier signs acceptance of the exact terms before any payment is accepted.
3. Buyers contribute any positive installment up to the remaining amount.
4. A funded order remains in escrow. A supplier may make one fulfillment declaration.
5. Eligible contributors approve; the immutable threshold by paid weight releases the whole target to the named supplier.
6. An underfunded order after the funding cutoff, or a fully funded unapproved order after the fulfillment cutoff, allows individual claims. Settled and refundable are mutually exclusive.

## What the workspace can verify

The workspace adds linked views for local saved orders, signed-Testnet receipts, refund eligibility, and read-only public wallet checks. The browser can optionally keep an encrypted Testnet wallet record and unlock locally; no server account database or payment authority is added. See [wallet boundaries](TESTNET_WALLET.md).

[Security and trust boundaries](SECURITY.md) · [Exact Testnet evidence](EVIDENCE.md) · [Order discovery boundaries](DISCOVERY.md)
