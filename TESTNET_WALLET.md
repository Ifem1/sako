# Wallet options for protected Stellar Testnet orders

A guest can inspect terms, funding, state, and receipts without any wallet. The wallet options below are for signing ordinary protected-order actions on Stellar **Testnet** only.

| Option | Where the signing key lives | What happens when the page closes |
|---|---|---|
| Temporary wallet | Current Sako tab's memory after consent | The account is no longer recoverable. |
| Saved encrypted wallet | Encrypted local browser storage. Plain key is in application memory only while unlocked. | Wallet locks. Unlock later on this browser or import an encrypted backup with the passphrase. |
| Varial | The installed browser extension | Handled by the wallet provider; Sako does not have its keys. |

## Try the saved Testnet wallet

1. On `/protected` or `/supplier`, expand **Save a wallet for later**. Create a saved wallet with a unique, long passphrase and confirm the Testnet warning.
2. Select the wallet and unlock it. Select another wallet and unlock it to switch. A temporary wallet must be discarded before an encrypted wallet can be activated, so this never silently discards a temporary signing key.
3. Click **Check or fund free test XLM**. An account lookup runs first. Only if Stellar reports the account missing does the app request test XLM from [Stellar Friendbot](https://github.com/stellar/friendbot), with the public address alone. No automatic funding or signing.
4. Use the normal protected order form. The local wallet checks that the one prepared Testnet operation matches the reviewed order/action and inputs, then asks for explicit approval of that operation and its maximum fee.
5. Select your account and acknowledge the backup warning before **Download encrypted backup**. Save the ciphertext file separately from the passphrase. Later, **Restore an encrypted Sako backup** validates both the file and passphrase locally, saves the encrypted wallet, and leaves it locked. Removing a saved wallet separately requires confirmation.

## What is protected

- The client generates the Ed25519 account with the Stellar SDK. It uses browser Web Crypto for authenticated encryption: PBKDF2-HMAC-SHA256 with 600,000 iterations and a random 16-byte salt, then AES-256-GCM with a new random 12-byte IV. The KDF AES key is non-extractable. The backup binds metadata (format version, Testnet network marker and public address) to the ciphertext. The work factor follows the [OWASP PBKDF2 recommendation](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- Only the encrypted record is saved or backed up. Passphrase and plaintext key never go to Sako servers or RPC. There is no recovery-phrase or external private-key import in the UI. The client checks Sako's authenticated backup structure; it does not independently attest who generated an imported file.
- The unlocked wallet drops its signer on lock, page exit or the five-minute inactivity timer. JavaScript cannot guarantee immediate zeroization of every memory copy. A strong unique passphrase is necessary to protect the encrypted file. There is no password-reset or support recovery for missing passphrases, backups or cleared browser data.
- This is a hackathon Testnet tool, not a security-audited real-money wallet. A compromised browser/device, extension, hosting origin or app code could access local inputs or the wallet while unlocked. Never fund these addresses on mainnet; the app cannot stop an external sender from misusing a public address.
- Restoring the encrypted wallet restores access to the same address, not missing or reset Testnet ledger data. Protected V2 and V3 storage recovery is a separate, fee-reviewed Testnet operation. Funded local and compatible extension wallets can sign only after explicit review; live archival restoration is still unverified.

## Verification

`node --test test/wallet-vault.test.mjs` covers encrypted backup round trip into separate storage, same public account and scoped signing after restore, failed authentication and changed backup metadata, independent lock/switch behavior, and preserving ciphertext without passphrases. Tests use standard Web Crypto and actual Stellar SDK signing with an offline transaction; they do not simulate mainnet activity.

Hosted Chrome additionally verified create, refresh, password unlock of the same public address, separate free funding, explicit fee review, and [one genuine signed Testnet quote](https://stellar.expert/explorer/testnet/tx/96eb03b29658af7fda3bace518281f71f2b759d58cc041c841396d344f67e5b7). Backup export and import into independent browser-state fixtures used real Web Crypto and the Stellar signer; no external seed was involved.

### Reproduce recovery with a real Testnet quote

```sh
SAKO_TESTNET_WRITE=1 node examples/restore-wallet-testnet.mjs /tmp/sako-restore-check-unique.json
```

This uses a freshly generated isolated test wallet, a random throwaway password, and the official free faucet. It restores an encrypted backup in Node Web Crypto, refuses a wrong password, signs a fee-only quote through the same intention-scoped adapter, and independently rereads the order. No password, backup or secret is printed. Use a new journal file and reconcile any unresolved transaction before running another write. Browser file upload and native extension signing are separate tests.

### Genuine native extension verification

[Native Varial verification](evidence/NATIVE_VARIAL.md) records the exact official extension package and actual browser behavior: initial connection, public-address identification, Test Net selection, Main Net rejection, and disconnect/reconnect passed. Interactive native transaction signing did not complete; the no-extension Testnet path is separately verified and available.
