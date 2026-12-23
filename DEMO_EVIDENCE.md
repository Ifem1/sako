# Sako | Verify the submitted demo in two minutes

[Watch the proof-first video](https://youtu.be/zIXW3R2PKdU) · [Public judge walkthrough](https://sako-group-orders.vercel.app/judge) · [Full evidence registry](EVIDENCE.md)

The first 30 seconds show **two distinct protected orders** from the genuine hosted wallet lifecycle, not simulated financial events. The original story and introductory overlay end at about 0:10. The public judge walkthrough also links earlier historical V3 USDC examples with identical headline amounts but different contract IDs and hashes. **Use the links below to match the video exactly.** All amounts are Testnet amounts, not real funds.

| Video time | What the receipt proves | Direct proof |
|---|---|---|
| 0:10–0:16 | Final installment tops up escrow from 0.4 to 1 USDC; supplier receives 0 at funding | [Held funds](https://stellar.expert/explorer/testnet/tx/5494c10b3386863fc708384e7ec86fe96eb568d672e7a1d62ba406451b26dbc7) |
| 0:10–0:16 | Separate intermediate receipt: 40% approval leaves escrow at 1 USDC and supplier movement at 0 | [Insufficient approval](https://stellar.expert/explorer/testnet/tx/d6d3082873c135a4513c6351f5da76331c7bb1d0ac61bf87a7f2017a2bb31c9d) |
| 0:16–0:23 | Qualifying approval releases exactly 1 USDC; escrow moves 1 → 0 | [Payout](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc) |
| 0:23–0:29.5 | In a different expired order, two contributors claim 0.2 and 0.3 USDC, escrow moves 0.5 → 0.3 → 0 | [First claim](https://stellar.expert/explorer/testnet/tx/ba17b5c215c95fabf9f98424902e7779a4e8c0463c5863817cd7894dd3df462f) · [Second claim](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158) |
| 1:04–1:11 | Earlier XLM case, full funding held | [Held 10 XLM](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c) |
| 1:17–1:25 | Same earlier XLM case, qualifying approval pays fixed supplier 10 XLM | [XLM payout](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500) |

## First 30 seconds: direct references and what they establish

**Order A — protected payout:** contract `CCKAIRXEXNZUDAULELMKXM567TS5AXGHSTBTWEHLIBO7VXVCUSEFVLCA`  
- [0.4 contribution / ledger 6380904](https://stellar.expert/explorer/testnet/tx/36d8819b8ff32a97a272d703d82d54006b8366f804b0bca5002e68fcb03acadc).
- [0.6 contribution / ledger 6380910](https://stellar.expert/explorer/testnet/tx/5494c10b3386863fc708384e7ec86fe96eb568d672e7a1d62ba406451b26dbc7).
- [40% approval / ledger 6380921](https://stellar.expert/explorer/testnet/tx/d6d3082873c135a4513c6351f5da76331c7bb1d0ac61bf87a7f2017a2bb31c9d). The separate recorded order read `minority-approval-held` shows approval_weight=4,000,000, funded=10,000,000, settled=false, escrow=10,000,000, supplier USDC balance=0.0000000. Amounts are 7-decimal base units. This is a recorded intermediate read, not a claim to have re-read a historical state from the current live order today.
- [Qualifying approval + payout / ledger 6380928](https://stellar.expert/explorer/testnet/tx/8117d331e8fc0e3f195e46912cafb53dedf4323529f20a1885a0a3e81218fefc). The capture reflects the terminal order, and the recorded observed USDC payout was 1. The public receipt is available independently.

**Order B — protected expiry:** contract `CCOFYUTBHEUB2UBKIJQV3US7HCFSD2XH2TUQDOGDCGHHGC2BYZOTNVSB`  
- [0.2 refund / ledger 6380976](https://stellar.expert/explorer/testnet/tx/ba17b5c215c95fabf9f98424902e7779a4e8c0463c5863817cd7894dd3df462f).
- [0.3 refund / ledger 6380982](https://stellar.expert/explorer/testnet/tx/17af0f4af7ca4aa9008cfb1e16230483ea98f395ccef2c1f51fc7f87141cb158).
- The full 0.5 USDC target was reached, but fulfillment/approval conditions failed. Each contributor claimed individually; both claims and escrow reached zero. This does not imply automatic refunds.

Both examples use official Circle Testnet USDC, issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. The source is the public [hosted browser journal](evidence/hosted-usdc-browser-2026-12-22.json) and [report](evidence/HOSTED_USDC.md). The nine-order read-only reconciliation is separate from the video.

## Other receipts referenced in the walkthrough

- [USDC trustline confirmed](https://stellar.expert/explorer/testnet/tx/2ee185704122c2af4d03d963404d51e6d85ac6fc2c8c72158801da435c474a4f)
- [USDC order creation](https://stellar.expert/explorer/testnet/tx/ac631fe0b604b5dd4066c049ae8c67cf1bf5e7a2c800eb570c55d95eb859ad32)
- [Supplier acceptance](https://stellar.expert/explorer/testnet/tx/92257180f1afbe2446130b5fb0bb85b0620d1eb926db919144fd43a6fb7d1990)
- [Full funded XLM held](https://stellar.expert/explorer/testnet/tx/d1de97598092bdad257e20f2402f14c031890ecf84e47d22640d73204146039c)
- [XLM payout](https://stellar.expert/explorer/testnet/tx/0417997960290310985301caec6560d0675d3fc56d3c0a99abe23280ce0da500)

## Limitations

This is Stellar Testnet, not real-money purchasing. Current hosted form's funding and approval windows are each up to 24 hours, so the trip story is inspiration, not a promise of year-long savings or indefinite recovery. Approval is weighted by funds committed, not wallet count; the supplier declaration is not independent proof of delivery. A failed deadline permits eligible individual claims, not automatic refunds. This cut shows actual captured browser states and publicly checkable receipts, not continuous native wallet signing.



## Reproduce without a wallet

```sh
npm ci
node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc
```

The first command after installation checks the exact hosted USDC order journal used in the film (26 checks passed at recording); the remaining commands cover the earlier XLM and historical USDC cases visible on the public judge walkthrough. These scripts read public Testnet data. The network can prune records or reset; a missing receipt is unavailable, not a successful transaction.

For the broader nine-order audit and separate contention test, see [the dated reconciliation](evidence/RECONCILIATION-2026-12-22.md) and [simultaneous-contribution experiment](evidence/CONTRIBUTION_RACE.md). These are automated engineering evidence, **not independent customer adoption or physical-delivery verification**.
