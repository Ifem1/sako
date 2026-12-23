# Security and trust boundaries

Sako Protected is a Stellar Testnet prototype. It is not independently security-audited and is not for real funds. It uses Stellar's existing transaction authorization and pinned Stellar asset contracts for native XLM and official Circle Testnet USDC; Sako does not collect wallet recovery phrases or sign for an existing wallet.

| Boundary | Enforcement | What remains |
|---|---|---|
| Organizer | May create the quote and contribute as a buyer. The authorized constructor pins the exact recipient, asset, target, deadlines and manifest commitment; there is no organizer-only withdrawal, release, or amendment. | A group must verify the organizer's proposed supplier address before anyone pays. |
| Supplier | Only the recorded supplier can accept the exact commitment or declare fulfillment; supplier cannot directly contribute or approve using that address. | Wallet ownership does not establish supplier identity. A declaration is not proof of delivery. Other addresses may still be controlled by the same person. |
| Collective approval | After funding and a supplier declaration, eligible wallets may approve once, weighted by their actual contribution. V2/V3 require strictly more than half; the live V4 XLM Testnet option also supports at least two-thirds or all contributed value. | A single contributor who meets the applicable threshold can authorize payment. This is not one-person-one-vote or arbitration. Buyers can withhold approval. |
| Settlement and refund | The asset transfer and settlement state are atomic. Paid orders cannot later refund. Once an applicable cutoff passes without settlement, each contributor can reclaim their own amount once. | Claims require contributor action and access to the signing wallet, RPC and stored order. No automatic refunds or promise of goods. |
| Links and signing | Verify the deployed version and match the manifest digest on-chain before displaying a funded order or enabling actions. Compare the returned transaction with the prepared transaction; track uncertain submissions by hash. | A link is not private. Do not put sensitive text, names, secrets or payment information in its manifest or fulfillment references. |
| Storage and reliability | Instance and touched participant entries extend their TTL. Missing authoritative reads fail closed. Contract and persistent entries are eligible for restoration subject to Stellar support. | Untouched entries may archive. This is not a guarantee of restoration in all browsers or through a Testnet reset. Sako should mark unavailable records rather than imply balances disappeared. |
| Display | Wallet-free demo data is explicitly simulated; signed Testnet evidence is separate and linked. | RPC outages and archival can make recorded or current proof unavailable. The protected guest reader also needs the organizer’s Testnet address to remain an existing account for its unsigned ledger simulation; if that account is closed, the hosted reader marks the order unavailable. The app should not claim nothing happened when a submission's result is unknown. |

See [acceptance gates](ACCEPTANCE.md) for tests. See Stellar's [storage guidance](https://developers.stellar.org/docs/build/guides/storage/choosing-the-right-storage) for temporary versus persistent data and restoration.

The optional encrypted vault uses browser Web Crypto and is limited to Testnet. Stored ciphertext does not protect an unlocked wallet from compromised browser or app code. It is not a mainnet custody product. See [the wallet threat model](TESTNET_WALLET.md). Immediate-mode uncertainty is preserved as a public transaction reference, never an automatic second payment.

## Production web boundaries

The deployment policy disallows inline scripts and limits connections to first-party Stellar Testnet endpoints. It sets MIME sniffing, referrer, framing and browser feature restrictions. Public wallet discovery verifies the hash of each recognized Testnet envelope and the pinned contract code; incomplete history remains explicitly incomplete. A public address entered for discovery goes to the official Testnet endpoints only after the user starts the read. The address alone does not authenticate a user or grant access to signing.

## V3 Testnet asset trust boundaries

The V3 constructor is bound to the Testnet network ID and exactly the native XLM or canonical Circle USDC asset contract. Sako selects native XLM via its preserved V2 path and uses V3 only for official USDC. Manifest version and asset are committed. The reviewed trustline matches the pinned issuer, exact Classic operation and account; changing it after review is rejected. Transfers use seven-decimal integers. Trustline availability, balance and headroom checks are preflights, not promises that the issuer or account will remain available until settlement. A failed token transfer must roll back in full. The app provides a separate fee-reviewed, storage-only recovery workflow for V2, V3 and V4: controlled SDK tests and pinned-WASM local archival fixtures pass, but restoration of an actually archived Testnet entry is not yet verified. See [storage recovery](STORAGE_RECOVERY.md). Sako does not provide backing, redeemability or delivery assurance.

### Browser transaction journal

Immediate and protected operations reserve a shared local pending slot before broadcast. Current browsers with Web Locks serialize reservation and removal across same-origin tabs. A damaged or unavailable save cannot authorize a send. Reconciliation requires the expected receipt reference and sufficient retained ledger coverage before treating a missing expired transaction as absent. No automatic resend occurs. The journal is browser-local: it is not a cross-device lock, and browsers lacking Web Locks cannot provide the same cross-tab guarantee. The underlying contract still enforces terminal states and rejects repeated refunds. Use the explorer and current order state before manually authorizing a new action.

## V4 Testnet boundaries

The separately pinned native-XLM V4 contract commits the approval rule both in the manifest and in its immutable order state. Two-thirds uses target minus integer floor(target/3); unanimity requires the exact target. Higher thresholds increase supplier non-payment exposure. [V4 code, test vectors and independent proof](contract-v4/README.md). V3 official USDC is unchanged.
