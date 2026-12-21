# Rediscovering wallet activity

Open **My Wallet**, **Refunds**, or **Transaction history**, enter a public Stellar Testnet address, and choose **Find verified activity**. This read-only lookup requires no wallet connection, credentials, signature, or previously saved data. It does not run until initiated. Only the explicitly entered public address goes to the official Stellar Testnet APIs; it is not stored unless the existing remember-address preference is on.

The browser scans at most two pages (60 transactions) from the [official Horizon account endpoint](https://developers.stellar.org/docs/data/apis/horizon/api-reference/get-transactions-by-account-id). It recomputes each recognized envelope hash with the Testnet passphrase, checks success and the explicit actor, then checks up to ten distinct contracts against the pinned deployment code via official Stellar RPC. V3 USDC history is labeled separately only when the stored token matches the pinned official asset. The history displays distinct confirmed actions on the same order rather than just the last receipt. Creation IDs are derived from the confirmed create envelope; an approval receipt means an actual approval, not necessarily a payout. Protected order phase, group funding and currently claimable refund can be read from live RPC, separately from the historical scan. A failed, missing or archived read does not prove a zero balance.

This is bounded recent discovery, not an exhaustive event indexer. Horizon or Soroban RPC can be unavailable, old history and storage can expire, and Testnet can reset. Quotes not yet acted on by a named supplier are not guaranteed to be indexed under the supplier's account; neither are delegated/multi-operation transactions outside Sako's normal path. It does not silently treat apparent gaps as absence. The original invite is still needed to verify the committed item list or sign. The chain stores its hash, not its plaintext; this page never invents or publishes it. Standard-mode refund eligibility still uses its original order view.

## Read-only reproduction

```sh
npm ci
node --input-type=module -e "import {discoverWalletOrders} from './wallet-discovery.mjs'; const x=await discoverWalletOrders('GACT5N2HHADG7S2VFPE5RZN527HWKFENROPT3S3DJ332KLWUOTK55YF2',{includeCurrent:false}); console.table(x.actions);"
```

This is the established Testnet evidence wallet, not a user wallet. On Dec 21, this read checked six account transactions, verified five Sako actions on two protected contracts, and included both installments on the settled order, one confirmed approval, and the separate expired order's contribution/refund. No write or paid infrastructure is involved.
