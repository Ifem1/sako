import {matchingReceipt} from './pending-journal.mjs';
import {Address, Asset, Contract, Networks, Operation, TransactionBuilder, nativeToScVal, rpc} from '@stellar/stellar-sdk';
export const network = Networks.TESTNET;
export const server = new rpc.Server('https://soroban-testnet.stellar.org');
server.httpClient.post = async (url, payload) => {
 const response = await fetch(url, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});
 if (!response.ok) throw Error('Stellar RPC HTTP '+response.status);
 return {data:await response.json()};
};
export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function send(key, op, {onPending,rpcServer=server,sleep=pause}={}) {
 const account = await rpcServer.getAccount(key.publicKey());
 const draft = new TransactionBuilder(account, {fee:'10000', networkPassphrase:network}).addOperation(op).setTimeout(90).build();
 const tx = await rpcServer.prepareTransaction(draft);
 const signed = key.sign && !key.secret ? await key.sign(tx) : (tx.sign(key), tx);
 const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 const hash=hex(tx.hash());
 if(!signed?.hash||hex(signed.hash())!==hash||!signed.signatures.length)
   throw Error('Wallet did not sign the reviewed Testnet transaction. Nothing was sent.');
 await onPending?.(hash,Number(tx.timeBounds.maxTime));
 // Once broadcast is attempted, only an exact ledger result settles uncertainty.
 try {
   const submitted=await rpcServer.sendTransaction(signed);
   if(submitted.hash===hash) {
     for(let i=0;i<45;i++){
       const result=matchingReceipt(await rpcServer.getTransaction(hash),hash);
       if(result.status==='SUCCESS')return result;
       if(result.status==='FAILED'){
         const err=new Error('Stellar recorded a failed transaction: '+hash);
         err.finalizedReceipt=result;
         throw err;
       }
       if(!['PENDING','DUPLICATE'].includes(submitted.status))break;
       await sleep(1200);
     }
   }
 } catch(error){if(error.finalizedReceipt)throw error;}
 throw Error('Stellar did not confirm the outcome. Check the saved transaction before trying again: '+hash);

}
export function deployOrder(signer, wasmHash, manifestDigest, supplier, target, deadline, options) {
 const constructorArgs = [
   new Address(supplier).toScVal(),
   new Address(Asset.native().contractId(network)).toScVal(),
   nativeToScVal(manifestDigest, {type:'bytes'}),
   nativeToScVal(target, {type:'i128'}),
   nativeToScVal(BigInt(deadline), {type:'u64'}),
 ];
 return send(signer, Operation.createCustomContract({address:new Address(signer.publicKey()),wasmHash,constructorArgs}),options);
}
export function contribute(signer, orderId, amount, options) {
 return send(signer, new Contract(orderId).call('contribute', new Address(signer.publicKey()).toScVal(), nativeToScVal(amount,{type:'i128'})),options);
}
export function refund(signer, orderId, options) {
 return send(signer, new Contract(orderId).call('refund',new Address(signer.publicKey()).toScVal()),options);
}
