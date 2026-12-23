# Sako | Positioning, adoption and trade-offs

## The problem and intended first use

A group buys together, but each member contributes separately. The current workaround of collecting into an organizer's personal account makes the organizer the gatekeeper for both payment and refunds. Sako targets **trusted, bounded group purchases where a named supplier agrees to conditional payout**: one shared order, fixed terms, installment contributions and individually reclaimable principal after a missed cutoff. The personal failed-trip story motivated this work; it is not a representative market sample or proof of adoption. Start with low-complexity, short-duration group orders with a supplier that can assess the agreed terms before accepting. Larger cooperative purchases may be a future use case; this Testnet prototype is not ready for real-money use.

| Approach | Existing value | Sako's particular focus and limitation |
|---|---|---|
| Organizer-controlled bank or mobile transfer collection | Familiar, straightforward, no new wallet onboarding | Sako removes the organizer-only withdrawal/refund gate through contract-controlled authorization. Requires wallet access, fees, correct supplier identity and an agreed settlement policy. |
| Shared-expense tracking | Tracks what members owe and can simplify reimbursement | Sako addresses pending purchase-fund custody and conditional payment rather than only recording obligations. Existing trackers can be simpler if the group already trusts its payment process. |
| Crowdfunding and goal-based collections | Pool contributions towards a goal | In Sako protected mode, reaching the monetary target is not enough to release funds. Supplier acceptance, fulfillment declaration and approval are required; expired unsettled contributions have separate claims. This is a product distinction, not an assertion that other crowdfunding platforms never support conditional funding or refunds. |
| Programmable Stellar escrow | Role-gated escrow and conditional payment already exist. [Trustless Work's official escrow design](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview) describes provider, approver, release-signer and dispute-resolver roles, single and multi-release arrangements. | Sako focuses on many contributors funding one order, the actual paid amount determining authorization weight, and each contributor's independent deadline refund without an organizer-controlled withdrawal or dispute resolver. Role-based escrow and Stellar integration alone are **not** novel. Existing programmable escrow can support workflows Sako cannot, especially arbitration, milestone payments and changing business terms through a defined dispute process. |

No blanket uniqueness claim, partnership, endorsement, comparative performance benchmark or assertion that competitors could not implement this workflow is made. This conceptual comparison is based on the cited official documentation and the tested Sako contract boundaries, not hands-on trials of alternative products.

## Why Stellar and Soroban?

The application uses Stellar Testnet assets XLM and canonical Circle test USDC. Soroban is essential because enforcement lives in the contract: fixed accepted terms, recipient address, exact cumulative amounts, deadline boundaries, weighted authorization and terminal state are checked before transfers. The group organizer cannot unilaterally withdraw the pooled principal. Contributors independently sign eligible refunds; no centralized refund administrator is needed. Public receipts permit verification with no login or Sako backend trust. See [architecture](ARCHITECTURE.md), [security](SECURITY.md) and [submitted demo evidence](DEMO_EVIDENCE.md).

## Real commercial objections

| Objection | Present behavior and consequence |
|---|---|
| Can suppliers be left unpaid? | Yes. A supplier may declare fulfillment and incur costs yet remain unpaid if sufficient buyers withhold approval until cutoff. Visible funded escrow is assurance that funds exist, not unconditional assurance of payment. There is no independent arbitration. A supplier should decline terms it cannot safely accept. |
| Can one wealthy contributor control payment? | A wallet that paid more than half the funding target can supply enough approval weight alone after supplier declaration. Exactly 50% is insufficient. Wallets do not establish independent humans. |
| Can organizer and supplier collude? | No identity verification proves that two different addresses are different people. A malicious organizer could nominate a cooperating recipient. Buyers need to independently authenticate the supplier address, understand approval weight and assess delivery. |
| Is a refund automatic or guaranteed without a wallet? | No. An eligible contributor signs a claim for their own principal. Lost signing access, unavailable network data and archive conditions can impede recovery. |
| Does Sako verify physical delivery? | No. Supplier declaration and contributor approval are authenticated assertions, not a neutral delivery oracle. |
| Why not add dispute resolution now? | Arbitrator trust, rights to evidence and contested partial payouts require deliberate design and security review. The current prototype retains deterministic deadlines; an alternative policy would require a separate version, tests and disclosure. |

## Viability hypothesis and pilot

The initial hypotheses are that a failed group purchase causes enough coordination pain for buyers to accept wallet friction, and that a trusted supplier will accept visible full funding with clearly understood conditional release and cutoff risk. These could both be false. A small Testnet pilot with genuine organizers, suppliers and contributors should test comprehension, unassisted completion, refund execution and objections. No independent participant data or commercial willingness to pay has yet been verified. Testnet transaction fee measurements do not predict mainnet operating costs.

A possible sustainable model is optional paid administrative tooling for repeat group organizers (order tracking, receipts and reminders), not a fee that interferes with refund rights. No fee or subscription has been added. Supplier subscription, platform integrations and service fees are unvalidated alternatives. Validate willingness to pay and legal/operational/security requirements before pursuing real funds.

Source: [Trustless Work official escrow lifecycle](https://docs.trustlesswork.com/trustless-work/introduction/technology-overview/escrow-lifecycle), as reviewed December 23, 2026. [Stellar developer docs](https://developers.stellar.org/docs). Sako evidence and limits in [EVIDENCE.md](EVIDENCE.md).
