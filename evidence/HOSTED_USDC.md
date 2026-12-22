# Hosted canonical USDC browser verification (2026-12-22)

- Public app: https://sako-group-orders.vercel.app/protected
- Source revision initially verified: `5acb2856eb158f2b81d50d30696db9e23a0a5de9`
- Browser: real Firefox 153.0 (Playwright persistent browser context), normal app interactions, isolated profile. In a managed environment, its provided CA was imported into that isolated profile's NSS trust store, without disabling TLS certificate checking.
- Network: Stellar Testnet exclusively.
- Canonical asset: Circle test USDC issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`, verified against https://developers.stellar.org/docs/build/agentic-payments/x402 and derived with the Stellar SDK.
- Three independent disposable encrypted Testnet wallets generated, unlocked, and funded with Friendbot using the actual hosted UI. Each authorized an actual UI-generated change-trust transaction. The first was restored from persistent browser state after browser restart. Encrypted backups were saved privately; no credentials are published.
- Acquisition: official Horizon `/paths/strict-receive` queried for native XLM to canonical USDC. Two direct paths were found. A small bounded strict-receive transaction acquired 1.0000000 test USDC for each buyer. The already-funded disposable supplier wallet signed these **acquisition-only** transactions externally (encrypted backup authenticated and decrypted only in private process memory). Every application contract operation still uses genuine in-app transaction construction, fee review, signing, submission and confirmation. No real funds were involved.
- Every signed action is recorded only after independently querying the public Stellar RPC and confirming the exact transaction hash SUCCESS. Public Horizon balance verification and unsigned contract simulation cross-check state. Public explorer: https://stellar.expert/explorer/testnet/tx/{hash}.
- State values from contract/RPC are integer stroops; divide by 10^7 to read USDC. Account balances from Horizon are decimal strings.
- No browser profile, passphrase, key, or wallet backup belongs in the repository. Do not use existing production wallets. For reproduction, create fresh encrypted Testnet wallets and confirm the current path quote and spending cap; obtain free test XLM beforehand. Do not auto-retry an uncertain submission.

Run a fresh browser using Playwright and a Testnet-compatible context. For each buyer and supplier use Save a wallet for later; acknowledge Testnet-only limits, create with a unique passphrase, unlock, check or fund test XLM, expand the USDC panel, verify the missing trustline, and authorize its reviewed change-trust transaction. Fund the buyers' canonical USDC with the official Circle faucet or a bounded direct path payment. Require exact issuer and authorized trustline.

Create protected orders with an agreed supplier address, 1.0 test USDC payout target, and a 0.5 test USDC timeout/refund target. For each action, use the shared order link, unlock the role's wallet, check funding, refresh Stellar data, choose the visible action, review the exact fee, and sign. The refund fixture is intentionally started first to wait for its real deadline while the payout is performed. Follow UI eligibility rather than forcing time or fabricating results. Use the corresponding public transaction receipts, ledger states and verified before/after balances in the evidence JSON.

## Verified results

**Hosted payout:** contract `CCKAIRXEXNZUDAULELMKXM567TS5AXGHSTBTWEHLIBO7VXVCUSEFVLCA`. Two buyer contributions (0.4 and 0.6 USDC) reached the 1.0 target, which stayed inside escrow. Supplier declared fulfillment. The first buyer approved 0.4 of 1.0, insufficient for release; the supplier's USDC balance remained zero and escrow stayed 1.0. The second approval settled exactly 1.0 USDC to the named supplier; supplier 0→1 and escrow 1→0.

**Hosted timeout refund:** contract `CCOFYUTBHEUB2UBKIJQV3US7HCFSD2XH2TUQDOGDCGHHGC2BYZOTNVSB`. Two distinct buyers contributed 0.2 and 0.3 USDC and reached the 0.5 target. No settlement approval occurred. After the actual fixed deadline, RPC reported Refundable with all 0.5 USDC still in escrow. Each buyer separately signed a refund claim via the hosted UI. Buyer A 0.4→0.6 USDC and buyer B 0.1→0.4 USDC; supplier stayed 1.0 USDC (from the separate settlement). Escrow and remaining claims reached zero. The refunded buyer's duplicate claim control was hidden. No malicious duplicate transaction was submitted.

- [Full funding held](https://stellar.expert/explorer/testnet/tx/5494c10b3386863fc708384e7ec86fe96eb568d672e7a1d62ba406451b26dbc7)
- [Minority approval](https://stellar.expert/explorer/testnet/tx/d6d3082873c135a4513c6351f5da76331c7bb1d0ac61bf87a7f2017a2bb31c9d)
- [Majority approval / payout](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc)
- [Buyer A 0.2 refund](https://stellar.expert/explorer/testnet/tx/ba17b5c215c95fabf9f98424902e7779a4e8c0463c5863817cd7894dd3df462f)
- [Buyer B 0.3 refund](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158)

Both contract instance executable hashes independently match the published V3 WASM SHA-256 `e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4`. The two acquisitions of 1.0 USDC each cost 0.4653951 test XLM plus 100 stroops per transaction, bounded by 0.5119446 maximum (not a real-money rate or recommendation). Separate QA funding operations for native-extension participants changed the supplier's test XLM balance between phases; they did not change its USDC or the contract-held USDC. The public JSON records each action, exact hashes, reviewed details, measured phase states and acquisition receipts. Historical balances are snapshots, not promises about current wallet balances.

A browser harness initially clicked claim while the preceding refresh was still busy. Reopening the same encrypted wallet and existing order, waiting for refresh completion and verifying the displayed refundable amount allowed the actual review and signing to proceed. The first click never generated a signature or receipt; it was not counted as a transaction or retried after an ambiguous broadcast.

**Public verification:** run [the public verifier](../scripts/verify-hosted-usdc.mjs) with Node after `npm ci`:
```sh
node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
```
No API keys, private keys, real balances, accounts on mainnet, signed envelopes, or user-secret configuration are required. The script rechecks public receipts, contract identity, terminal state, exact zero escrow and no remaining individual refund balance. It labels historical intermediate state as a recorded snapshot. Network-dependent historical evidence may become unavailable if Testnet resets.

An additional unsigned, non-broadcast Stellar RPC simulation of an already-refunded buyer's repeat refund was rejected by the actual deployed contract with `HostError: Error(Contract, #6)` (the no-remaining-contribution condition). This is a genuine network simulation, not an executed duplicate claim. Verified instance hashes, TTL/ledger snapshots and this rejection appear in `hosted-usdc-independent-checks-2026-12-22.json`.

Fresh verification result: **26 passed, zero failed**. [Output](hosted-usdc-verifier-output.txt).

**Release correction:** the reviewed capture exposed a presentation-only mismatch: the contribution review title said XLM even though the amount and authorized asset were correctly USDC. The final source corrects the title to use its validated asset and adds a regression for both XLM and USDC. All recorded signed transactions and the confirmed balance/escrow measurements are unchanged.
