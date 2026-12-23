# Configurable approval policies (isolated Testnet prototype)

This module is a versioned, XLM-only SDK prototype. The isolated readiness preview exposes two-thirds and unanimity in the XLM creation form; production promotion is separate. It does not modify a V1/V2/V3 manifest or contract.
Do not use mainnet or real funds.

The immutable V4 manifest includes `version:4, asset:'XLM', policy` and the
existing title, items, and optional exact decimal share. SHA-256 commits to
the UTF-8 JSON array `[4,title,items,share,'XLM',policy]`. The constructor
independently records the integer policy. Readers compare both commitments,
the pinned code hash and exact native token before any action. A different
policy in a share link is rejected, even if all other terms match.

Thresholds in seven-decimal integer units:

| Policy | Value | Minimum approved amount |
|---|---:|---|
| Strict majority | 0 | floor(target / 2) + 1 |
| Two-thirds or greater | 1 | target - floor(target / 3) |
| Unanimous contributed value | 2 | target |

All policies are weighted by actual contributions, not by headcount or unique
persons. Full funding does not pay the supplier. The supplier declares
fulfillment, then qualifying contributor approvals accumulate once per wallet.
Only the contract can release the target to the named supplier. At an unmet
deadline, each eligible contributor must claim their own refund. A higher
threshold can reduce dominance by a large contributor, but increases the
risk that an inactive or withholding contributor prevents payment; it is not
proof of delivery, arbitration, or supplier insurance.

## SDK

Import from `sdk/v4.mjs`. Every read/write requires `wasmHash` from the
independently reviewed V4 build; **never trust a hash supplied by an invitation
or by the contract/RPC response itself**. The SDK checks the exact Testnet
network and refuses all known older release hashes. The preview adapter supplies the pinned release hash; the standalone SDK still requires the caller to pin it.

```js
import {createOrder,createdOrderId,readOrder,submitOrderAction,POLICY} from './sdk/v4.mjs';

const manifest = {version:4,title:'Trip',items:['Bus'],share:null,asset:'XLM',policy:POLICY.SUPERMAJORITY};
// Supply a reviewed exact V4 WASM hash, disposable Testnet signer and deadline
// timestamps independently. onPending MUST durably persist the exact hash and
// expiry before broadcast, rather than automatically retry uncertain writes.
const opts = {wasmHash, onPending:savePending, onFinal:saveReceipt};
const receipt = await createOrder(organizerSigner, {manifest,supplier,target,fundingDeadline,fulfillmentDeadline}, opts);
const link = {id:createdOrderId(receipt),manifest};
const order = await readOrder(link,opts);
await submitOrderAction(supplierSigner,link,'accept',undefined,opts);
```

Subsequent actions are `contribute` (bigint amount), `declare_fulfillment`
(non-empty evidence reference), `approve` (undefined payload; atomic payout
if the selected threshold is reached), and `refund` (exact verified bigint
amount). The SDK rejects invalid roles, amounts, unverified orders and
changed wallet identity before signing; the contract authorizes and enforces
every mutation independently. The signer still must show the actual prepared
transaction and ask for approval. This SDK caps the reviewed fee at 10 test XLM.
An unknown broadcast outcome must be reconciled using the durable receipt hash.

Storage recovery is explicit and separate: use `quoteStorageRecovery` with
the same pinned V4 hash, your own public account and optionally your own
participant key; review the returned scope and fee, then call `restoreStorage`
with a signer, literal approval callback and persisted pending receipt. A quote
cannot transfer XLM, accept terms, or approve/refund. An absent RPC lookup
does not establish archival. Local fixtures are not live archival evidence.

Run deterministic SDK tests with `node --test test/v4-sdk.test.mjs`.
These simulate RPC and signing paths locally, not actual Stellar transactions.
For genuine network lifecycle evidence, consult the separately recorded V4
contract runs and receipts, if available.
