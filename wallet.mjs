import { Networks, StrKey, TransactionBuilder } from '@stellar/stellar-sdk';

function timeout(pending, milliseconds, message) {
  let timer;
  return Promise.race([
    pending,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); }),
  ]).finally(() => clearTimeout(timer));
}

export async function connectTestnetWallet(provider, {probeMs = 1600, approvalMs = 60000} = {}) {
  const missing = 'Install the Varial (formerly Freighter) browser wallet, switch it to Stellar Testnet, and try again. The demo above needs no wallet.';
  const detected = await timeout(provider.isConnected(), probeMs, missing);
  if (!detected?.isConnected) throw new Error(missing);
  const selected = await timeout(provider.getNetworkDetails(), probeMs + 2000, 'Open and unlock your wallet, then try again.');
  if (selected?.networkPassphrase !== Networks.TESTNET) throw new Error('Switch your wallet to Stellar Testnet before connecting. No mainnet operations are supported.');
  const access = await timeout(provider.requestAccess(), approvalMs, 'Wallet approval timed out. Open your wallet and try again.');
  if (access?.error || !StrKey.isValidEd25519PublicKey(access?.address ?? '')) throw new Error('Wallet access wasn’t approved. Open your wallet and try again.');
  const {address} = access;
  return {
    publicKey: () => address,
    async sign(transaction) {
      const current = await timeout(provider.getNetworkDetails(), probeMs + 2000, 'Open and unlock your wallet before signing.');
      if (current?.networkPassphrase !== Networks.TESTNET) throw new Error('Switch your wallet back to Stellar Testnet.');
      const signed = await timeout(provider.signTransaction(transaction.toXDR(), {networkPassphrase:Networks.TESTNET,address}), approvalMs, 'The wallet didn’t return a signature. No transaction was sent by Sako.');
      if (signed?.error || !signed?.signedTxXdr) throw new Error('Wallet signature was declined. No transaction was sent by Sako.');
      const result = TransactionBuilder.fromXDR(signed.signedTxXdr,Networks.TESTNET);
      if (result.hash().toString('hex') !== transaction.hash().toString('hex') || result.signatures.length === 0) throw new Error('The wallet did not sign the expected transaction.');
      return result;
    },
  };
}
