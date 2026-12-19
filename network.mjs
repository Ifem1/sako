import {Address, Asset, Contract, Networks, Operation, TransactionBuilder, nativeToScVal, rpc} from '@stellar/stellar-sdk';
export const network = Networks.TESTNET;
export const server = new rpc.Server('https://soroban-testnet.stellar.org');
server.httpClient.post = async (url, payload) => {
 const response = await fetch(url, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
 if (!response.ok) throw Error('Stellar RPC HTTP '+response.status);
 return {data:await response.json()};
};
export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function send(key, op) {
 const account = await server.getAccount(key.publicKey());
 const draft = new TransactionBuilder(account, {fee:'10000', networkPassphrase:network}).addOperation(op).setTimeout(90).build();
 const tx = await server.prepareTransaction(draft);
 const signed = key.sign && !key.secret ? await key.sign(tx) : (tx.sign(key), tx);
 const submitted = await server.sendTransaction(signed);
 if (submitted.status !== 'PENDING' && submitted.status !== 'DUPLICATE') throw Error('Submission failed: '+submitted.status);
 for (let i=0;i<45;i++) {
   const result = await server.getTransaction(submitted.hash);
   if (result.status === 'SUCCESS') return result;
   if (result.status === 'FAILED') throw Error('Transaction failed: '+submitted.hash);
   await pause(1200);
 }
 throw Error('Confirmation pending: '+submitted.hash);
}
export function deployOrder(signer, wasmHash, manifestDigest, supplier, target, deadline) {
 const constructorArgs = [
   new Address(supplier).toScVal(),
   new Address(Asset.native().contractId(network)).toScVal(),
   nativeToScVal(manifestDigest, {type:'bytes'}),
   nativeToScVal(target, {type:'i128'}),
   nativeToScVal(BigInt(deadline), {type:'u64'}),
 ];
 return send(signer, Operation.createCustomContract({address:new Address(signer.publicKey()),wasmHash,constructorArgs}));
}
export function contribute(signer, orderId, amount) {
 return send(signer, new Contract(orderId).call('contribute', new Address(signer.publicKey()).toScVal(), nativeToScVal(amount,{type:'i128'})));
}
export function refund(signer, orderId) {
 return send(signer, new Contract(orderId).call('refund',new Address(signer.publicKey()).toScVal()));
}
