# Security and trust boundaries

Sako Protected is a Stellar Testnet prototype. It is not independently security-audited and is not for real funds. It uses Stellar's existing transaction authorization and native asset contract; Sako does not collect wallet recovery phrases or sign for an existing wallet.

| Boundary | Enforcement | What remains |
|---|---|---|
| Organizer | May create the quote and contribute as a buyer. The authorized constructor pins the exact recipient, asset, target, deadlines and manifest commitment; there is no organizer-only withdrawal, release, or amendment. | A group must verify the organizer's proposed supplier address before anyone pays. |
| Supplier | Only the recorded supplier can accept the exact commitment or declare fulfillment; supplier cannot directly contribute or approve using that address. | Wallet ownership does not establish supplier identity. A declaration is not proof of delivery. Other addresses may still be controlled by the same person. |
| Collective approval | After funding and a supplier declaration, eligible wallets may approve once, weighted by their actual contribution. Strictly more than half of the target is required. | A single contributor who covered more than half can authorize payment. This is not one-person-one-vote or arbitration. Buyers can withhold approval. |
| Settlement and refund | The native asset transfer and state are atomic. Paid orders cannot later refund. Once an applicable cutoff passes without settlement, each contributor can reclaim their own amount once. | Claims require contributor action and access to the signing wallet, RPC and stored order. No automatic refunds or promise of goods. |
| Links and signing | Verify the deployed version and match the manifest digest on-chain before displaying a funded order or enabling actions. Compare the returned transaction with the prepared transaction; track uncertain submissions by hash. | A link is not private. Do not put sensitive text, names, secrets or payment information in its manifest or fulfillment references. |
| Storage and reliability | Instance and touched participant entries extend their TTL. Missing authoritative reads fail closed. Contract and persistent entries are eligible for restoration subject to Stellar support. | Untouched entries may archive. This is not a guarantee of restoration in all browsers or through a Testnet reset. Sako should mark unavailable records rather than imply balances disappeared. |
| Display | Wallet-free demo data is explicitly simulated; signed Testnet evidence is separate and linked. | RPC outages and archival can make recorded or current proof unavailable. The app should not claim nothing happened when a submission's result is unknown. |

See [acceptance gates](ACCEPTANCE.md) for tests. See Stellar's [storage guidance](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage) for temporary versus persistent data and restoration.
