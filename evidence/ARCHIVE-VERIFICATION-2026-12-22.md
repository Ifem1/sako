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
