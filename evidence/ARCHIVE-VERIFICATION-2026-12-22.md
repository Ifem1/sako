# Stellar Testnet archive verification — December 22

Checked release `5acb2856eb158f2b81d50d30696db9e23a0a5de9` (main). No Testnet reset, archive manipulation, restoration or contract payment was performed for this check. RPC was confirmed to report the Stellar Testnet passphrase.

## Live availability

The public RPC returned these exact TTLs at ledger **6,380,797**. The two disposable order probes also independently classified the organizer's unrecorded contribution as `not-recorded` and the order itself as `readable`. Neither case indicated archival or required a restoration transaction.

| Version / disposable proof | Instance live until | Remaining ledgers | WASM live until | Member record |
| --- | ---: | ---: | ---: | --- |
| [V2 encrypted-backup test order](https://stellar.expert/explorer/testnet/contract/CDB3QFNCNXYGDLQ7Q4GM4WKZLCYMAX4RVLPBHAYZDNBDMGJCMN5ZJ6UN) | 6,492,570 | 111,773 | 6,595,309 | Authoritatively absent; never contributed |
| [V3 hosted USDC setup](https://stellar.expert/explorer/testnet/contract/CAWDTT5NNUPMZUQSSQASJVAHZ7FM72S2OVU5DQQTTPUK6MEFYCFW3VXG) | 6,493,784 | 112,987 | 6,571,867 | Authoritatively absent; never contributed |

At five-second ledger intervals the two instances have approximately 6.5 days to their reported expiry boundaries; this is not a promised date, and an expiry boundary is not proof of archival. Recheck exact ledger entries and RPC simulation before any authorized fee-bearing restoration. Do not restore a generic missing record or tamper with existing evidence to manufacture this scenario. A Testnet reset can erase records altogether.

The same read-only query confirmed all four historical judge orders and their eight participant entries live. Their actual ledger records are preserved in the JSONL evidence file. The four V2 participant entries had shorter TTLs (6,485,815 through 6,485,824), while the V3 entries, instances and code were live through 6,571,867.

## Exact WASM and controlled host fixture

The bytes read from live Testnet ledger entries were independently SHA-256 verified:

| Version | Size (bytes) | SHA-256 |
| --- | ---: | --- |
| V2 | 28,396 | `728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276` |
| V3 | 29,564 | `e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4` |

Fresh Rust 1.90.0 host fixture runs verified 2 passed, 0 failed. V2 demonstrated that an expired contributor entry throws the host archive diagnostic while a never-recorded participant returns `None`. Emulated restoration of TTL metadata preserved the original 41-unit record. V3 demonstrated the same distinction using the official Testnet USDC asset identity in a local host. It restored metadata for a contribution of 10,000,023 base units (1.0000023 test USDC), confirmed exact funded amount and refund eligibility, allowed one refund, rejected the duplicate, and verified zero residual escrow and no supplier transfer. These are controlled host tests of exact live WASM, not actual network `RestoreFootprint` operations.

The 12 dedicated JavaScript storage-recovery tests were also freshly run: 12 passed, zero failed/skipped. They cover exact storage scope, explicit fee/signing authorization, network pins, changed or unrelated signatures, legacy archive preamble and modern archive indices, pending hash uncertainty, concurrent approval and V3 code pinning.

### Reproduce

From repository root with Node 24 and Rust 1.90.0:

```sh
npm ci
node scripts/inspect-archive-ttl.mjs
node --test test/protected-restore.test.mjs
node scripts/verify-local-archive-fixture.mjs --v2
node scripts/verify-local-archive-fixture.mjs --v3
```

The existing `SAKO_RECOVERY_WASM` override can point at the precise downloaded bytes when networking is unavailable; the fixture script verifies their SHA-256 before execution. If the runtime requires a network proxy, Node 24's documented `--use-env-proxy` flag can be added.

## Remaining live gap

No genuinely archived disposable instance or participant record was confirmed. Therefore no native restoration, successful live restore transaction, or resumed operation following a live restoration is claimed. The exact deployed contract behavior and storage-only restoration preparation/signing logic are locally verified. The network-dependent live archive gate remains blocked.

## Separate live TTL maintenance (not archive restoration)

The historical V2 participant records were at risk of expiring before the hackathon deadline. To preserve the judge evidence, one fee-only maintenance transaction extended exactly four live `Participant` storage entries from the two historical V2 proof contracts. No disposable instance was extended to manufacture or prevent an archival scenario. No V3 record needed attention.

A live simulation confirmed a single `ExtendFootprintTTL` operation with a read-only footprint limited to those four persistent data keys (no read-write keys), target 200,000 ledgers, fee below the 1 test XLM cap. A separately generated disposable Testnet account obtained free XLM from Friendbot. A second simulation using this new payer reviewed the same exact scope, and the transaction was signed and submitted once.

- [Confirmed storage-only maintenance receipt](https://stellar.expert/explorer/testnet/tx/502bb7c5d0cd20e1ed53b0b3a38dfd5f4ddea4564d7595583e237e1e5af9ab8f), ledger **6,380,837**.
- Prior record TTLs: 6,485,815 / 6,485,817 / 6,485,823 / 6,485,824. All four now live through **6,580,837**.
- Fee bid was 828,790 stroops; actual fee 708,201 stroops (0.0708201 test XLM). Payer balance decreased from 10,000 to 9,999.9291799 test XLM, equal to the charged fee. No real funds or fees.
- Before/after SHA-256 digests of all four ledger entry data values match exactly. There were no token transfers, settlement, refunds, or altered contributor values. The confirmed envelope was checked for exactly one TTL extension operation with the exact reviewed footprint and zero write keys.
- Sanitized exact scope, before/after value digests, ledger references, receipt and fee reconciliation are recorded in `ttl-maintenance-report.json`.

This genuine on-chain operation extended storage that was already live. It **does not** satisfy the externally blocked live archival restoration acceptance criterion. It protects the existing judge evidence without manufacturing an archive condition.

Operation definition: [Stellar documentation — Extend Footprint TTL](https://developers.stellar.org/docs/learn/fundamentals/transactions/list-of-operations#extend-footprint-ttl). Stellar permits an account to pay TTL rent for live Soroban state using this standalone operation.

After maintenance, rerunning the independent historical V2 evidence verifier returned **17 pass, 0 fail, 0 unavailable**, revalidating exact public transaction records, code, arguments and native XLM transfer events:

```sh
node scripts/verify-protected-evidence.mjs evidence/protected-testnet.json
```
