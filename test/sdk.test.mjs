import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Account, Contract, Keypair, Networks, StrKey, TransactionBuilder, xdr} from '@stellar/stellar-sdk';
import {createOrder,submitOrderAction,restoreStorage,verifyInvocation,release} from '../sdk/index.mjs';
const account=Keypair.random().publicKey();
const contract=StrKey.encodeContract(Buffer.alloc(32,123));
test('SDK refuses all writing entry points before preparing unless pending references can be persisted',async()=>{
 assert.equal(release.network,'Stellar Testnet');
 await assert.rejects(createOrder(null,null,null),/durable onPending/);
 await assert.rejects(submitOrderAction(null,null,'approve',undefined,null),/durable onPending/);
 await assert.rejects(restoreStorage(null,{}),/durable onPending/);
});
test('SDK validates the signed receipt identity, invocation contract and method, not only SUCCESS',async()=>{
 const draft=new TransactionBuilder(new Account(account,'12'),{networkPassphrase:Networks.TESTNET,fee:'10000'})
   .addOperation(new Contract(contract).call('approve')).setTimeout(90).build();
 const hex=Buffer.from(draft.hash()).toString('hex');
 const opts={request:async()=>({status:'SUCCESS',ledger:52,createdAt:'100',envelopeXdr:draft.toEnvelope(),
   resultXdr:{feeCharged:()=>xdr.Int64.fromString('100')}})};
 assert.deepEqual(await verifyInvocation({hash:hex,contractId:contract,method:'approve'},opts),
  {verified:true,status:'SUCCESS',ledger:52,createdAt:100,args:[],feeStroops:100n});
 assert.deepEqual(await verifyInvocation({hash:hex,contractId:contract,method:'refund'},opts),{verified:false,status:'MISMATCH'});
 assert.deepEqual(await verifyInvocation({hash:'a'.repeat(64),contractId:contract,method:'approve'},opts),{verified:false,status:'MISMATCH'});
});
