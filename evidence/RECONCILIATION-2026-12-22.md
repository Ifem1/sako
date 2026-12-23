# Sako | December 22 read-only receipt reconciliation

**Read-only result: 9/9 orders reconciled, 64/64 recorded contract actions verified. No discrepancies in financial principal, fees, authorization, recorded order states, or currently accessible escrow/participant records.**

Checked 22 December 2026 at approximately 20:19 WAT. Repository revision: `ec93f172ef60e75c449e43ff6ee1ec96dc480587`. Public Testnet RPC receipt and current-storage data were fetched afresh by a separate verifier, not copied from prior verification output. This is project-side independent reproduction against public ledger data, not an outside auditor endorsement. **No new transactions, signatures, deployment, judge-record modifications or repo changes.**

## Findings

- **64/64 order-action receipts:** all returned SUCCESS; no failed/unknown lookups, each on the first retrieval attempt. Verified transaction hash on Testnet, cryptographic source signature, operation source and Soroban authorization, invoked contract and method/arguments, exact ledger/time/fee, canonical XLM or Circle USDC SAC events, actual ledger metadata before/after, and exact conservation.
- **9/9 completed orders**: four fixed-recipient payouts, five timeout/refund outcomes. Every payout occurred only after sufficient approval (all four show a prior 40% approval with funds still held); every refund went to the original contributor after the applicable recorded deadline. All 18 expected participant records agree with historical receipts: eight approved settled contributors and ten refunded contributors (some addresses recur across orders, so not 18 distinct users).
- **36/36 current-storage checks**: nine order instances match the correct V2/V3 WASM and exact terminal order fields; nine actual asset-balance records read zero; all 18 participant records match their historical final state. Observed ledger 6388695 (all checks); current state separately read from historical receipts, not inferred from them.
- **3/3 separate hosted trustlines**: each signed ChangeTrust transaction created the official Circle-issued Testnet USDC trustline with the expected 1,000,000 USDC receive limit and initial zero balance. Each actual charged fee was 100 stroops (0.0000100 test XLM), previously recorded as null. These fees are recovered facts, not contradictions.
- **6/6 hosted wallet snapshots**: every recorded buyer A/B and supplier XLM and USDC balance at refund-funded, payout-created, payout-funded, minority-held, payout-terminal and refund-terminal checkpoints reconciles to integer units using actual receipt principal/fees and the four supplemental funding receipts below. These are snapshot checks, not six extra transactions.
- **No new financial discrepancy found.** The source records still represent nine selected completed orders, not all historical attempts; do not claim 100% transaction reliability, throughput or universal safety.

No rounding or discrepancy was found in any recorded action fee or source identity; exact integer comparisons were used. Only the three previously missing hosted trustline fee values were supplemented.

## Orders (all amounts in their own Testnet asset; fees always test XLM)

| Recorded case | Calls | Contributed | Supplier payout | Individual refunds | Final escrow | Actual fees (XLM) | First-to-last close (s) |
|---|---:|---:|---:|---|---:|---:|---:|
| [Historical XLM settlement](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) | 8 | 10 XLM | 10 | 0 | 0 | 0.1800235 | 35 |
| [Historical XLM fulfillment timeout](https://stellar.expert/explorer/testnet/tx/49febeff21f7badb91fe764e54d32d0db4d26cdfa8d981e1c3d7d8648a154268) | 6 | 5 XLM | 0 | 2+3 | 0 | 0.1760903 | 140 |
| [Historical USDC settlement](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) | 8 | 1 USDC | 1 | 0 | 0 | 0.2002027 | 35 |
| [Historical USDC fulfillment timeout](https://stellar.expert/explorer/testnet/tx/0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6) | 6 | 0.5 USDC | 0 | 0.2+0.3 | 0 | 0.1961403 | 355 |
| [Hosted USDC refund](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158) | 6 | 0.5 USDC | 0 | 0.2+0.3 | 0 | 0.2094097 | 545 |
| [Hosted USDC payout](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc) | 7 | 1 USDC | 1 | 0 | 0 | 0.2128544 | 180 |
| [SDK XLM settlement](https://stellar.expert/explorer/testnet/tx/d04f17c7414d76f390f148cb34d4cb73b1539c2bd82014ed49162fac6237923f) | 8 | 10 XLM | 10 | 0 | 0 | 0.1994182 | 115 |
| [SDK XLM funding](https://stellar.expert/explorer/testnet/tx/871bd8f0d50ae7b2639efdee332c4ab0a7fcc9c6f0c692144d27097c500523c4) | 7 | 6 XLM | 0 | 4+2 | 0 | 0.1961895 | 175 |
| [SDK XLM fulfillment](https://stellar.expert/explorer/testnet/tx/e8bcbd4937ad304b3ec9fd3f8850c38f3293c2f586d3c436911ad250a80d5d16) | 8 | 10 XLM | 0 | 4+6 | 0 | 0.1998359 | 225 |

Total order-action fees: **1.7701645 test XLM** across the 64 successful contract actions, plus **0.0000300 test XLM** in the three hosted trustline transactions. The duration column is the first-to-last recorded ledger-close interval, including user action timing and deadline waiting. It is not confirmation latency or a speed benchmark.
- XLM: 5 orders (2 paid, 3 refunded), 37 actions. 41 XLM contributed, 20 XLM paid, 21 XLM reclaimed. Exact aggregate action fees: 0.9515574 test XLM. Terminal escrow 0.
- USDC: 4 orders (2 paid, 2 refunded), 27 actions. 3 USDC contributed, 2 USDC paid, 1 USDC reclaimed. Exact aggregate action fees: 0.8186071 test XLM. Terminal escrow 0.

Setup fees (WASM upload, faucet funding, reserves, trustlines outside the three listed, market purchases and other wallet funding) are separate, not represented by the 64-action fee total. No real currency spent.

## Hosted USDC: the key sequence to show judges

**1 USDC funded, 40% approval does not pay**:
- [payout-majority-contribution](https://stellar.expert/explorer/testnet/tx/5494c10b3386863fc708384e7ec86fe96eb568d672e7a1d62ba406451b26dbc7): historical escrow 0.4 → 1 USDC; approval weight 0; supplier balance movement 0 USDC.
- [payout-minority-approval](https://stellar.expert/explorer/testnet/tx/d6d3082873c135a4513c6351f5da76331c7bb1d0ac61bf87a7f2017a2bb31c9d): historical escrow 1 → 1 USDC; approval weight 0.4; supplier balance movement 0 USDC.
- [payout-majority-approval](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc): historical escrow 1 → 0 USDC; approval weight 1; supplier balance movement 1 USDC.

The distinct fully funded but expired order:
- [refund-first-claim](https://stellar.expert/explorer/testnet/tx/ba17b5c215c95fabf9f98424902e7779a4e8c0463c5863817cd7894dd3df462f): contributor +0.2 official test USDC; escrow 0.5 → 0.3.
- [refund-second-claim](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158): contributor +0.3 official test USDC; escrow 0.3 → 0.

**Supplementary reconciliation (not counted in the 64):** Two public XLM→USDC strict-receive path payments acquired exactly 1 official test USDC for each hosted buyer, costing 0.4653951 test XLM each and 100 stroops each. Separately, the supplier wallet’s XLM balance fell twice by 24.0000300 test XLM because each of two separate batches funded three unrelated disposable Testnet accounts with 8 test XLM each plus 300 stroops fee, not because protected USDC leaked or the contract debited XLM principal. Both unrelated funding receipts are successful, signature verified; they explain the historical balance snapshots exactly. The four supplemental actions are excluded from the order and trustline counts.
- [USDC acquisition](https://stellar.expert/explorer/testnet/tx/1346f319946d4271e71724b61452212a042e13651464c396e31de546af857e10), ledger 6380856, fee 100 stroops.
- [USDC acquisition](https://stellar.expert/explorer/testnet/tx/88ed34cc852fb70f54f2d41369f3b569622e99867904a56e9767ce581ee7beff), ledger 6380864, fee 100 stroops.
- [other native test account funding](https://stellar.expert/explorer/testnet/tx/e00162602cc3b4723e170435549e481104b7e1be85b719bdb2553bd691cec9ec), ledger 6380928, fee 300 stroops.
- [other native test account funding](https://stellar.expert/explorer/testnet/tx/7200d98d5705f4f2ac08796356dae4d074904dc7f65c5fe452cd27f01156a9e0), ledger 6380965, fee 300 stroops.

## Evidence inventory

The public receipt index below contains every recorded contract action and trustline checked. The raw RPC/XDR audit pack was retained at the verification time; this page publishes the sanitized measurements, methodology and traceable Testnet links. Input registries and standalone verifiers are already in the repository.

### How verification worked

1. Enumerated the existing recorded hashes from two historical order registries, hosted USDC records and the three SDK journals; excluded duplicate pending records, old contract uploads and non-order setup.
2. Fetched each transaction through the public Stellar Testnet RPC getTransaction method. Parsed signed envelope, transaction result XDR and version-4 transaction metadata using the pinned Stellar JS SDK 16.4.1. Recomputed Testnet hash and verified actual expected wallet signature, checked exact source-authorized invocation and arguments, deployed WASM hash, fixed recipient, canonical asset, target, deadlines and terms hash.
3. Replayed each order’s state using the historical receipt metadata. Before/after instance and participant storage matched each expected mutation, exact SAC transfer events and actual account or USDC trustline balances. Checked the relevant funding/fulfillment deadline from ledger close time, strict contribution-weighted majority, no payout for minority approval, per-participant refund principal, and escrow conservation.
4. Read actual current ledger keys for each order instance, asset balance, and both participant records. No restore or simulation was submitted; if missing, the verifier would report unavailable rather than treating missing as zero.
5. For hosted snapshots, separately decoded the two USDC acquisition receipts and two native funding transactions to explain all observed buyer/supplier balance changes, including fees. SDK reconciliation snapshots also independently matched fee and principal totals; original XLM supplier pre/post values matched ledger metadata.

### Boundaries and remaining limits

- Receipt history and state depend on Testnet retention/reset; package retains read results from the verification time. This is not independent full-node consensus validation by a third party.
- The observed actions prove the pinned financial flows and outcomes; they do not prove physical delivery, the honesty or identity of suppliers, unique humans, real adoption, or protection outside the tested schedules. Forty-percent approval is contribution-weighted, not one-person-one-vote.
- This reconciliation itself did not perform new concurrency, adversarial, interrupted-signing, archival-restoration or native wallet-signature experiments. A separate isolated same-ledger XLM contention experiment was run afterward and is reported separately in [CONTRIBUTION_RACE.md](CONTRIBUTION_RACE.md). Native signing and actual archived-entry restoration remain unverified.
- Historical order actions used 7 decimal places; figures are exact ledger units. Current terminal data is a fresh snapshot, separate from historical proof.

## Contract and receipt index

### Historical XLM settlement
- Contract: [CB3NVPIBA6AFL5APS35RBNJZQVLGC6CHSYRRIHDEEVL2VMHM6SN252WZ](https://stellar.expert/explorer/testnet/contract/CB3NVPIBA6AFL5APS35RBNJZQVLGC6CHSYRRIHDEEVL2VMHM6SN252WZ)
- [settlement/create](https://stellar.expert/explorer/testnet/tx/1638725f892d4d334c7b4c11f68a61cbd667c12dec649daca8a2cccda15b9422) · 6364854 · 564249 stroops
- [settlement/supplier-accepts](https://stellar.expert/explorer/testnet/tx/020cede849d6a78822ae45709a0d880a4dbf8c075aa7eebb358c77f0c2f2ea28) · 6364855 · 4106 stroops
- [settlement/first-installment](https://stellar.expert/explorer/testnet/tx/7ab3692e98706fc0919767f49ffa999a9672f35cc2425073131c8709cd1d7995) · 6364856 · 973508 stroops
- [settlement/second-installment](https://stellar.expert/explorer/testnet/tx/243460b29a948f379f7824252edfa4762dd5dc0404ae2168694aa91fcfe5fd92) · 6364857 · 10491 stroops
- [settlement/final-contribution](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c) · 6364858 · 198695 stroops
- [settlement/supplier-declares](https://stellar.expert/explorer/testnet/tx/881c4c854cf36bd36554880dd598ce74abbbf8a235cf2dd3f8cb0a7aa69b3ae6) · 6364859 · 33181 stroops
- [settlement/minority-approval](https://stellar.expert/explorer/testnet/tx/3f296a9e1b9f5f8ce3b9b7878fa713755f15ce1997136f5fef8e247f507dcd8f) · 6364860 · 5628 stroops
- [settlement/majority-approval-and-payout](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) · 6364861 · 10377 stroops
### Historical XLM fulfillment timeout
- Contract: [CDLJCJDIY4SBFVG6ONUYH7JWCDRXC2USPAJMDIS74F6QZN32QPE6LNSX](https://stellar.expert/explorer/testnet/contract/CDLJCJDIY4SBFVG6ONUYH7JWCDRXC2USPAJMDIS74F6QZN32QPE6LNSX)
- [fulfillment-timeout/create](https://stellar.expert/explorer/testnet/tx/144989d9bc4472d9ab7eaef50f5288615a2eee7ae6f533232a62d94adba8c1ad) · 6364862 · 564249 stroops
- [fulfillment-timeout/supplier-accepts](https://stellar.expert/explorer/testnet/tx/fefb902370028b01a0cebde467d8ea11ebd833b3231e9717b275ccd0c6f04083) · 6364863 · 4106 stroops
- [fulfillment-timeout/first-contribution](https://stellar.expert/explorer/testnet/tx/1e0670316435b6694d7fad8881541047937a8db8cd032d0208d873aecc038228) · 6364864 · 973508 stroops
- [fulfillment-timeout/final-contribution](https://stellar.expert/explorer/testnet/tx/2ef14e3a0722fee054263a0a44cf1b62dd52e1d8c9ee57437583dfb63153a5ea) · 6364865 · 198898 stroops
- [fulfillment-timeout/first-refund](https://stellar.expert/explorer/testnet/tx/c4b76b6b2a2be99fbbac85e07bf23064ba74dba9691780ebb78c12c034e9c11d) · 6364889 · 10071 stroops
- [fulfillment-timeout/second-refund](https://stellar.expert/explorer/testnet/tx/49febeff21f7badb91fe764e54d32d0db4d26cdfa8d981e1c3d7d8648a154268) · 6364890 · 10071 stroops
### Historical USDC settlement
- Contract: [CDOZAJPTI6YNL7CAVEWUOIPKBQTY5QFW6JMQ55TDHOR7POPORETGEFGC](https://stellar.expert/explorer/testnet/contract/CDOZAJPTI6YNL7CAVEWUOIPKBQTY5QFW6JMQ55TDHOR7POPORETGEFGC)
- [settlement/create](https://stellar.expert/explorer/testnet/tx/c2921510b21774b402a96b243a962aaf294724bd14abd0ec13eb2394f4a746e5) · 6371768 · 628191 stroops
- [settlement/supplier-accepts](https://stellar.expert/explorer/testnet/tx/acf9a43189f6abf8cc0096619d30fb83b273b00df5c78b8b7244e6d5a5d8d549) · 6371769 · 5242 stroops
- [settlement/first-installment](https://stellar.expert/explorer/testnet/tx/6561b1254b6a4219a1d04b02053151fd106397cf6419176ae87212a621ed872a) · 6371770 · 1084747 stroops
- [settlement/second-installment](https://stellar.expert/explorer/testnet/tx/a1010fe6e13c2ba2a2522bb0ffd5d28870a09a8ad91b5ff973756cd685d0c3bc) · 6371771 · 10727 stroops
- [settlement/final-contribution](https://stellar.expert/explorer/testnet/tx/08498dc199b8f123a4b48cf9036d7d01cd7fde5d16b22a851585abe2c431ce56) · 6371772 · 220360 stroops
- [settlement/supplier-declares](https://stellar.expert/explorer/testnet/tx/c93b48d8255c097173e8b93531c95b977496cecf3609bc96971d27497c3fe7c2) · 6371773 · 36514 stroops
- [settlement/minority-approval](https://stellar.expert/explorer/testnet/tx/a4d5fa4c5de58c449ae828bb4a1f52c8a26064c4269689805a009907d817dbbf) · 6371774 · 5636 stroops
- [settlement/majority-approval-and-payout](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) · 6371775 · 10610 stroops
### Historical USDC fulfillment timeout
- Contract: [CBGHW5JA2O3QK3OQN6KFMTM3LR4WENPVFXNUS5QBIMQYH3GZP4BWHGBZ](https://stellar.expert/explorer/testnet/contract/CBGHW5JA2O3QK3OQN6KFMTM3LR4WENPVFXNUS5QBIMQYH3GZP4BWHGBZ)
- [fulfillment-timeout/create](https://stellar.expert/explorer/testnet/tx/83e8fe068f595248bf866e029ace86f3deaeb472cf7aafc0bc190e7f7457f49c) · 6371780 · 628931 stroops
- [fulfillment-timeout/supplier-accepts](https://stellar.expert/explorer/testnet/tx/292d2dd2f9665be897d47512c7685b1de48f5da062f348aacbbf82cfaf8370d4) · 6371781 · 5242 stroops
- [fulfillment-timeout/first-contribution](https://stellar.expert/explorer/testnet/tx/cf7867538c8dc31c0fbd20dd71654479cccac946e9dee5c8075abbdf29e90528) · 6371782 · 1086021 stroops
- [fulfillment-timeout/final-contribution](https://stellar.expert/explorer/testnet/tx/1a1d6e76f1b0d2e17956236ce1235dc05ae9dc14a420647b5127cc68cb862f88) · 6371783 · 220607 stroops
- [fulfillment-timeout/first-refund](https://stellar.expert/explorer/testnet/tx/5bf4dfaee0d59ba37612551e74d572c2c3dc6cbb50ae277eea928c7e153910c8) · 6371845 · 10301 stroops
- [fulfillment-timeout/second-refund](https://stellar.expert/explorer/testnet/tx/0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6) · 6371851 · 10301 stroops
### Hosted USDC refund
- Contract: [CCOFYUTBHEUB2UBKIJQV3US7HCFSD2XH2TUQDOGDCGHHGC2BYZOTNVSB](https://stellar.expert/explorer/testnet/contract/CCOFYUTBHEUB2UBKIJQV3US7HCFSD2XH2TUQDOGDCGHHGC2BYZOTNVSB)
- [Hosted-USDC-refund-create](https://stellar.expert/explorer/testnet/tx/0844e50d7cde615ce26afb0949c7bf98f5856277c27432f9858e2730caca7183) · 6380873 · 672325 stroops
- [refund-accept](https://stellar.expert/explorer/testnet/tx/32b09a040cbf9651b68a757d84112b4ff27d982b49247701e5a08ae1034fe27f) · 6380879 · 5242 stroops
- [refund-first-contribution](https://stellar.expert/explorer/testnet/tx/4b3a14cd9562a556cc5a21a6bb1718826527d22074aff311096008eaf3652fe8) · 6380881 · 1160770 stroops
- [refund-second-contribution](https://stellar.expert/explorer/testnet/tx/90a66eeba3700fd1b4856475a7453994cfbc35843b6b119270cf57c378b0c023) · 6380887 · 235156 stroops
- [refund-first-claim](https://stellar.expert/explorer/testnet/tx/ba17b5c215c95fabf9f98424902e7779a4e8c0463c5863817cd7894dd3df462f) · 6380976 · 10302 stroops
- [refund-second-claim](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158) · 6380982 · 10302 stroops
### Hosted USDC payout
- Contract: [CCKAIRXEXNZUDAULELMKXM567TS5AXGHSTBTWEHLIBO7VXVCUSEFVLCA](https://stellar.expert/explorer/testnet/contract/CCKAIRXEXNZUDAULELMKXM567TS5AXGHSTBTWEHLIBO7VXVCUSEFVLCA)
- [Hosted-USDC-payout-create](https://stellar.expert/explorer/testnet/tx/ac631fe0b604b5dd4066c049ae8c67cf1bf5e7a2c800eb570c55d95eb859ad32) · 6380892 · 672325 stroops
- [payout-accept](https://stellar.expert/explorer/testnet/tx/92257180f1afbe2446130b5fb0bb85b0620d1eb926db919144fd43a6fb7d1990) · 6380901 · 5242 stroops
- [payout-minority-contribution](https://stellar.expert/explorer/testnet/tx/36d8819b8ff32a97a272d703d82d54006b8366f804b0bca5002e68fcb03acadc) · 6380904 · 1160770 stroops
- [payout-majority-contribution](https://stellar.expert/explorer/testnet/tx/5494c10b3386863fc708384e7ec86fe96eb568d672e7a1d62ba406451b26dbc7) · 6380910 · 235156 stroops
- [payout-fulfill](https://stellar.expert/explorer/testnet/tx/f648b37e3f3be5ae4afcd0cff43a3d277fde3740967f259f330626a683ba9286) · 6380916 · 38805 stroops
- [payout-minority-approval](https://stellar.expert/explorer/testnet/tx/d6d3082873c135a4513c6351f5da76331c7bb1d0ac61bf87a7f2017a2bb31c9d) · 6380921 · 5636 stroops
- [payout-majority-approval](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc) · 6380928 · 10610 stroops
### SDK XLM settlement
- Contract: [CDKWDGE67GWN57UUFEKQRJPGOWZKV6J4WIG5UC7A5FKTNUL5KZJPS327](https://stellar.expert/explorer/testnet/contract/CDKWDGE67GWN57UUFEKQRJPGOWZKV6J4WIG5UC7A5FKTNUL5KZJPS327)
- [create](https://stellar.expert/explorer/testnet/tx/a1a488d733c99e6b957d5fe0ce40df5405b49b34765a54f434ba76da0c37f48a) · 6371613 · 626615 stroops
- [supplier-accepts](https://stellar.expert/explorer/testnet/tx/e88e7a185d2f3ce5ec81e1a1145fa16a2c11d216fac95ca47024db0d0cd52ae6) · 6371614 · 4106 stroops
- [first-installment](https://stellar.expert/explorer/testnet/tx/1d509a0a32030163f82a513e6bf8b42e7b5b01c6b2594c67ca3a8c17b75c7f43) · 6371615 · 1080937 stroops
- [second-installment](https://stellar.expert/explorer/testnet/tx/bf0d05d61607b0040adad0c1d19783b27c4c967c3834ba75b068b01aa9668ffc) · 6371616 · 10491 stroops
- [second-contributor](https://stellar.expert/explorer/testnet/tx/d76aff5cb4c58c04eb4caf722b041e7674f72593d8ffeb420cc10713317d521f) · 6371622 · 219604 stroops
- [supplier-declares](https://stellar.expert/explorer/testnet/tx/66bdcd4dc460a72209fefcce4dacc25d6091efd6c6ced5006161f06955edbfba) · 6371623 · 36424 stroops
- [minority-approves](https://stellar.expert/explorer/testnet/tx/21d59861cc0839e121e533e4d2ea8e468fb649bd210d1b6f4c5658381d768228) · 6371628 · 5628 stroops
- [majority-releases](https://stellar.expert/explorer/testnet/tx/d04f17c7414d76f390f148cb34d4cb73b1539c2bd82014ed49162fac6237923f) · 6371636 · 10377 stroops
### SDK XLM funding
- Contract: [CAWGVNA3BPLLAK223JUWDOJSWD2EI76DUGWMKJYEWJQVQRE4AY7VKHGH](https://stellar.expert/explorer/testnet/contract/CAWGVNA3BPLLAK223JUWDOJSWD2EI76DUGWMKJYEWJQVQRE4AY7VKHGH)
- [create](https://stellar.expert/explorer/testnet/tx/6dcb53b76280aff5706fa855aea5d84885ead34af3d5c9419b371596b5533e43) · 6371625 · 626615 stroops
- [supplier-accepts](https://stellar.expert/explorer/testnet/tx/c84ed43b858c6a7d870dda55d61d3ad29cbc30e759608dbc5819140648e5009d) · 6371626 · 4106 stroops
- [first-installment](https://stellar.expert/explorer/testnet/tx/80195cd9881e0be203079b889b4ea61089a33c4e08cb309a428bc27a7b6ec6f9) · 6371627 · 1080937 stroops
- [second-installment](https://stellar.expert/explorer/testnet/tx/d4802816bdbc49854ca3b2b0d3d605516cb7e28c11f3bbb867927e1747ec59b7) · 6371628 · 10491 stroops
- [second-contributor](https://stellar.expert/explorer/testnet/tx/17ab89951d327ae4d82f3ce2c0e12a467045199f38a4b40580abd9955ce172e5) · 6371633 · 219604 stroops
- [first-refund](https://stellar.expert/explorer/testnet/tx/7b89a03e61131e171849b9dee96ecc8708fa27f5f64b2fdebf4020234608de3f) · 6371656 · 10071 stroops
- [second-refund](https://stellar.expert/explorer/testnet/tx/871bd8f0d50ae7b2639efdee332c4ab0a7fcc9c6f0c692144d27097c500523c4) · 6371660 · 10071 stroops
### SDK XLM fulfillment
- Contract: [CD4QTV5FBNEW5XVLDTE3CGK63GIMOF45ROR5XU2JL2BU2INKAZUGVIHC](https://stellar.expert/explorer/testnet/contract/CD4QTV5FBNEW5XVLDTE3CGK63GIMOF45ROR5XU2JL2BU2INKAZUGVIHC)
- [create](https://stellar.expert/explorer/testnet/tx/ac67f2badc34fadb0569ea39b8ce4240b3931ec923c5811cab9ba91b283c0243) · 6371625 · 626615 stroops
- [supplier-accepts](https://stellar.expert/explorer/testnet/tx/00ad45c8da3dee2c10790d05b57a4d5d528866154610d9d4a153eff658b6a0a0) · 6371626 · 4106 stroops
- [first-installment](https://stellar.expert/explorer/testnet/tx/25e649cae20cb276179be78efcb41138e74e144e3e80eef5b7eedca96c99b72d) · 6371627 · 1080937 stroops
- [second-installment](https://stellar.expert/explorer/testnet/tx/6f7dc1f22965339e2790dfd31e000ce7a18034ee8cc793730768f529cb10def7) · 6371628 · 10491 stroops
- [second-contributor](https://stellar.expert/explorer/testnet/tx/bc7d11ffe653c32415161af11bbfa1a90f961e8923d59ec9b00a233d45fc8361) · 6371633 · 219605 stroops
- [supplier-declares-without-approvals](https://stellar.expert/explorer/testnet/tx/91d0e6c8dd1a828ed3160e105aea4b1b3eb372d72b1af29307be625d944f2bfa) · 6371634 · 36425 stroops
- [first-refund](https://stellar.expert/explorer/testnet/tx/5790f6e260f46bc43715a480be5417b1e1041f8526f3731061fc7d2aa468aab4) · 6371665 · 10090 stroops
- [second-refund](https://stellar.expert/explorer/testnet/tx/e8bcbd4937ad304b3ec9fd3f8850c38f3293c2f586d3c436911ad250a80d5d16) · 6371670 · 10090 stroops

### Separate trustlines

- [buyerA-trustline](https://stellar.expert/explorer/testnet/tx/2ee185704122c2af4d03d963404d51e6d85ac6fc2c8c72158801da435c474a4f) · ledger 6380811 · actual 100 stroops.
- [buyerB-trustline](https://stellar.expert/explorer/testnet/tx/56a44eca70c8f1c9973743906c09cf9979ce8865e6d4413cf10405f420cb31a5) · ledger 6380825 · actual 100 stroops.
- [supplier-trustline](https://stellar.expert/explorer/testnet/tx/e31d8ebfacb7767a10ec039d83eb4c611729eb8ed75a7a0449b0a8477bdbdc8e) · ledger 6380832 · actual 100 stroops.

## Repeat public checks

Use the public registries and verifiers to inspect the separate order groups. These are read-only, run with the repository's locked dependencies, and do not submit transactions.

```sh
npm ci
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
for case in settlement funding fulfillment; do
  node examples/verify-sdk-lifecycle-testnet.mjs evidence/sdk-lifecycle-testnet/"$case".jsonl
done
```

These repository verifiers cover the original case-specific evidence; they are not the exact separate 64-action replay auditor. For any receipt in this report, its explorer link and public Stellar Testnet RPC transaction data are independently available subject to network retention. The user can reproduce receipt status, exact ledger, fee and transaction hash directly using Horizon at `https://horizon-testnet.stellar.org/transactions/<hash>`.

### December 23 receipt availability spot-check

A fresh read-only first pass queried the 67 published order-action/trustline hashes and the two isolated race hashes using Horizon. 52/67 historical receipts and both race receipts returned matching hash, success status, ledger and charged fee (54/69 in total). Fifteen historical queries timed out initially. One bounded retry confirmed eleven more of those receipts. Final fresh total: 63/67 historical receipts and 2/2 race receipts matched (65/69); four timed out twice and remain unavailable in this check. No returned receipt disagreed. All 67 historical hashes also match the existing public input registries. This narrower check does not repeat the prior full XDR/state-semantic audit or assert present availability of every receipt. The full report above describes the December 22 observation.
