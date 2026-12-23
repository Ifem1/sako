# Verified Stellar Testnet evidence

Start with the [canonical submitted demo evidence](DEMO_EVIDENCE.md) for exact video timestamps and receipt hashes. The earlier public judge examples below are preserved as separate genuine orders.

The following historical V2 cases cover two protected XLM orders created with fresh faucet-funded Testnet wallets and signed using the Stellar SDK, not a native wallet popup. The hosted app also read the final paid and refunded states without a wallet. The V2 contract build matched the deployed WASM. The independent XLM verifier passed all 17 checks at the time of the run.

| Observed outcome | Evidence |
|---|---|
| Reproducible protected WASM was uploaded | [Upload receipt](https://stellar.expert/explorer/testnet/tx/d01671a4918e6f31f1ebe856f8c64267b0114719762f42a85400d699cc87672c) |
| Named supplier signed the pinned terms | [Acceptance receipt](https://stellar.expert/explorer/testnet/tx/020cede849d6a78822ae45709a0d880a4dbf8c075aa7eebb358c77f0c2f2ea28) |
| Final installment reached 10 test XLM with no outgoing transfer | [Final contribution](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c) |
| Supplier declared; 4 of 10 approval weight kept funds held | [Declaration](https://stellar.expert/explorer/testnet/tx/881c4c854cf36bd36554880dd598ce74abbbf8a235cf2dd3f8cb0a7aa69b3ae6) · [Minority approval](https://stellar.expert/explorer/testnet/tx/3f296a9e1b9f5f8ce3b9b7878fa713755f15ce1997136f5fef8e247f507dcd8f) |
| Subsequent approval released exactly 10 test XLM to the named supplier | [Approval and payout](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) |
| Different fully funded order missed its approval deadline; each contributor claimed exactly their share, 2 and 3 test XLM | [First refund](https://stellar.expert/explorer/testnet/tx/c4b76b6b2a2be99fbbac85e07bf23064ba74dba9691780ebb78c12c034e9c11d) · [Second refund](https://stellar.expert/explorer/testnet/tx/49febeff21f7badb91fe764e54d32d0db4d26cdfa8d981e1c3d7d8648a154268) |

[Separate storage-lifetime transaction](https://stellar.expert/explorer/testnet/tx/48cd2326fd277bb52d45f2c2de05b151b8250eb3f601cf0e548d1eedee80dd32) extended the known demo order instances and their exact WASM through ledger 6,595,309. At the observed Testnet ledger pace that covers the submission cutoff, absent a network reset. This was a time-to-live extension, not recovery of archived data or a settlement.

Full receipts, exact amounts, ledgers, fees and public test accounts are in [the evidence registry](evidence/protected-testnet.json). No recovery material is in the registry. To reproduce the ledger verification:

```sh
npm ci
node scripts/verify-protected-evidence.mjs
node scripts/protected-link.mjs evidence/protected-testnet.json settled
```

The outcome checks make no claim of proof of delivery, assurance of long-term availability, SDK-free signing, or suitability for any real funds.

## Standard XLM (V1)

The original immediate-settlement mode is preserved separately. See the [WASM upload](https://stellar.expert/explorer/testnet/tx/0786bd4d40515046740051037d816a81a50d4471aef0e33cf3ebaa354ab9b347), [two-wallet order creation](https://stellar.expert/explorer/testnet/tx/f9c20dbc1a6c257e521a049a1e93597725fce587476eb77cf8c6e2a13a70daa7), [final contribution and payout](https://stellar.expert/explorer/testnet/tx/8d9e1cd8e79a5d39b10031c773de7458eb8fd01741fcf42b8d0f7688ab58ee23), and [separate 1.2345678 test XLM deadline refund](https://stellar.expert/explorer/testnet/tx/dd427182c10466be45bdd55a6a5beac835661930a23f892846498cfb28e0039d).

## No-extension browser wallet evidence

The hosted preview asked for consent before creating a temporary wallet, started unfunded, loaded free Testnet XLM only after a separate faucet action, and showed the exact fee and group target in its own signing dialog. The [hosted browser creation receipt](https://stellar.expert/explorer/testnet/tx/ef120100186ce0ee6f8b834f31f8ecbb093ae1da7b46a773d2f6b858000d4560) is genuine, and the app displayed Awaiting supplier acceptance afterward.

A separate automated run exercised the app's actual UI handlers with three opted-in temporary wallets. One declined review left no pending submission and no funding. The buyer installments of [0.4](https://stellar.expert/explorer/testnet/tx/50eacdfc27dc033fd0e2f658c5993427417a201733b58b970a6d211adffd2269) and [0.6](https://stellar.expert/explorer/testnet/tx/f4baf606ec565c90e373237bbfc8f073991083a6e09f251bc5a5b517492750ec) test XLM filled the group goal without paying the supplier. After [the supplier declaration](https://stellar.expert/explorer/testnet/tx/1b70fe81ec0bc8a73ba1b1259590ce24c32bbb929d0d109a110cb614a494807d), the [majority approval paid exactly 1 test XLM](https://stellar.expert/explorer/testnet/tx/2a481c14f67ecbb9c5b3fd6cf6fb95bb554212b1793985259041f7b28a8cf97d). This does not exercise Varial's native pop-up.

## Encrypted local wallet and SDK checks

- In hosted Chrome, created a saved test wallet, reloaded the page, unlocked **the same public address**, separately funded with free Testnet XLM, reviewed the exact fee, then signed a new protected quote. [Confirmed transaction](https://stellar.expert/explorer/testnet/tx/96eb03b29658af7fda3bace518281f71f2b759d58cc041c841396d344f67e5b7). The app showed Awaiting supplier acceptance. This did not exercise the native Varial popup.
- The [SDK example](SDK.md) independently read the existing paid and refunded contracts and [signed a new Testnet quote](https://stellar.expert/explorer/testnet/tx/f798109bc88623ef38006511844a25e3b5ef6b8b8fc9bb21ea9008d8941ffbb8).
- The separate local Soroban host archival proof used the exact deployed code and recovered the same contribution bytes in a local snapshot. Known Testnet fixtures were not archived; no network restore was signed.

## Encrypted backup recovery, followed by a fresh signed quote

The [reproducible CLI example](examples/restore-wallet-testnet.mjs) generates a disposable encrypted backup, restores it without using the original signer, rejects an unrelated password, checks the recovered public address, funds it through official Friendbot, and uses the same scoped signing adapter as the browser for one new fee-only quote. The independently readable outcome was `AwaitingAcceptance`, with **0 test XLM contributed**. This extends the earlier hosted browser reload proof; it is a Node Web Crypto restore and live signing test, not a claim of browser file-picker recording.

[Public evidence](evidence/encrypted-backup-testnet.json) · [Testnet receipt](https://stellar.expert/explorer/testnet/tx/2f576f368e13043bb47b2894de02425bec7fd5ab773aef32297cb8283ae62e70) · Fee: 626,615 stroops (0.0626615 test XLM). The run log contains only public address, contract, transaction and result metadata.

## Fresh SDK-driven lifecycle cases

The public [SDK evidence packet](evidence/SDK_LIFECYCLE.md) and its three journals record fresh protected payout, underfunded deadline refunds, and fully funded approval-deadline refunds. The payout case includes repeated installments from one contributor, two contributors approving, and the funds remaining held at full funding. Amounts, participants, fees, pending hashes, and terminal balances are kept in the public journals without keys. The invalid supplier was rejected by a live contract simulation, not broadcast as a failed signed transaction.

## Official Testnet USDC (V3)

The official Circle credit, explicit trustline, [1 test USDC protected payout](https://stellar.expert/explorer/testnet/tx/13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf) and [0.2](https://stellar.expert/explorer/testnet/tx/5bf4dfaee0d59ba37612551e74d572c2c3dc6cbb50ae277eea928c7e153910c8) and [0.3](https://stellar.expert/explorer/testnet/tx/0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6) test USDC refunds from a separate cutoff order were verified with the pinned V3 contract, full balance reconciliation and the official Stellar Asset Contract. See [asset identity, history and instructions](USDC.md) and the [public receipt registry](evidence/official-usdc-testnet.json). Faucet acknowledgment alone is not proof of credit. Likewise, a trustline or preflight is not proof of settlement. The verifier reconciles the recorded payout, both individual refunds and the resulting escrow balances.

```sh
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
```

### New hosted setup checks

- [Production USDC setup](evidence/HOSTED_USDC_SETUP.md): three official trustlines, a fresh protected order and acceptance by its named supplier were signed in the hosted application and independently reconciled. No browser-run terminal payout or refund is claimed for that order. The separate canonical USDC cases above prove terminal behavior.
- [Encrypted backup restored in a clean Firefox profile](https://stellar.expert/explorer/testnet/tx/2fc2d07fd52acbd511971cbc47f749df5985cd4ac4bff235b4bb7486779de37f): the hosted UI rejected an incorrect passphrase, restored and unlocked the same public address, and let the signer reject one review before approving a new protected quote. The confirmed quote had no contribution or payout. This is browser-local Testnet signing, not extension signing.

## December 22 evidence preservation and regression

[Fresh regression checks](evidence/FINAL_REGRESSION.md) revalidated all prior receipts. The [storage-only maintenance transaction](https://stellar.expert/explorer/testnet/tx/502bb7c5d0cd20e1ed53b0b3a38dfd5f4ddea4564d7595583e237e1e5af9ab8f) extended four at-risk live V2 contributor records to ledger 6,580,837; no contributor values or payments changed. [Record digests and fee](evidence/ttl-maintenance-report.json). Both disposable archive probes remained live; local archive fixtures passed, actual archive restoration remains unverified. See [storage record](evidence/ARCHIVE-VERIFICATION-2026-12-22.md).

[Genuine Varial native connection evidence](evidence/NATIVE_VARIAL.md) was added on December 22. It proves actual official-extension loading, Testnet selection, connection and reconnect, not native signing or settlement. The separate supported browser-local wallets are the verified signing path.

## Complete fresh hosted USDC execution (Dec 22)

[Full hosted lifecycle report](evidence/HOSTED_USDC.md) and [public registry](evidence/hosted-usdc-browser-2026-12-22.json) record 16 actual app-signed actions, two independently confirmed bounded canonical-USDC acquisitions, three participant trustlines, pinned V3 code, exact held/minority/settled and timeout/refunded states. The supplier received exactly 1 test USDC, while the timeout order paid individual claims of 0.2 and 0.3 test USDC. Both escrow balances are zero. The old historical USDC evidence remains unchanged. Run `node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json` to verify public receipts independently.


## December 22 read-only reconciliation and separate isolated contention experiment

[The nine-order reconciliation](evidence/RECONCILIATION-2026-12-22.md) independently checked 64 recorded order-action receipts and 36 terminal storage checks against public Testnet data. [The separate concurrent-contribution experiment](evidence/CONTRIBUTION_RACE.md) used one fresh V2 order and two overlapping final installments; both outcomes and fees were reconciled. Neither changed the original judge orders. These are engineering checks on selected cases, not a market pilot or a universal reliability estimate.

## Separate V4 approval-policy experiment (live Testnet release)

[Exact V4 signed evidence and reproduction](contract-v4/README.md) and [raw public receipt manifest](evidence/v4-policy-testnet.json). Four isolated orders: three 10-XLM payouts at exact thresholds and one 5-XLM unanimity timeout with individual 4/1 XLM refunds. 30 signed receipts independently checked; zero terminal escrow. These are **not** the original submitted video cases and do not modify the nine-order reconciliation or prior judge records.

[Separate hosted V4 creation-to-payout](evidence/HOSTED_V4.md): five genuine browser-signed Testnet receipts, independently reconciled. The 30-receipt SDK experiment remains separate.
