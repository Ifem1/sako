import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Account,Contract,Keypair,StrKey} from '@stellar/stellar-sdk';
import {createProtected,runProtectedOperation,submitProtectedAction} from '../protected-network.mjs';

const key=Keypair.fromRawEd25519Seed(Buffer.alloc(32,47));
const supplier=Keypair.fromRawEd25519Seed(Buffer.alloc(32,48)).publicKey();
const id=StrKey.encodeContract(Buffer.alloc(32,49));
const link={id,manifest:{version:2,title:'Trip',items:['Bus fare'],share:null}};
const signer={publicKey:()=>key.publicKey(),sign:async tx=>{tx.sign(key);return tx;}};
const op=new Contract(id).call('status'); // harmless invocation; all RPC is a local fixture
function makeRpc(log,overrides={}) {
 return {
  getAccount:async addr=>{log.push('account');return new Account(addr,'5');},
  prepareTransaction:async tx=>{log.push('prepare');return tx;},
  sendTransaction:async tx=>{log.push('broadcast');return {hash:tx.hash().toString('hex'),status:'PENDING'};},
  getTransaction:async hash=>{log.push('read');return {status:'SUCCESS',txHash:hash};},
  ...overrides,
 };
}

test('protected sends record signed hash and expiry before broadcasting',async()=>{
 const log=[];
 const result=await runProtectedOperation(signer,op,{rpcServer:makeRpc(log),onPending(hash,expires){
  assert.match(hash,/^[a-f0-9]{64}$/);assert.ok(expires>Math.floor(Date.now()/1000));log.push('persist pending');
 },onFinal(result){assert.equal(result.status,'SUCCESS');log.push('final');}});
 assert.equal(result.status,'SUCCESS');
 assert.deepEqual(log,['account','prepare','persist pending','broadcast','read','final']);
});
test('if pending reference cannot be persisted, no protected transaction is broadcast',async()=>{
 const log=[];
 await assert.rejects(runProtectedOperation(signer,op,{rpcServer:makeRpc(log),onPending(){throw Error('Storage unavailable');}}),/Storage unavailable/);
 assert.deepEqual(log,['account','prepare']);
});
test('transport uncertainty leaves the saved hash open instead of reporting failure or retrying',async()=>{
 const log=[];
 const rpcServer=makeRpc(log,{sendTransaction:async()=>{log.push('attempt');throw Error('RPC disconnected');}});
 await assert.rejects(runProtectedOperation(signer,op,{rpcServer,onPending(){log.push('pending');},onFinal(){log.push('final');}}),/outcome is not confirmed/);
 assert.deepEqual(log,['account','prepare','pending','attempt']);
});
test('verified SDK blocks disallowed role or changed terms before preparing wallet approval',async()=>{
 const log=[],rpcServer=makeRpc(log);
 const before=async()=>({status:'AwaitingAcceptance',supplier,target:10n,funded:0n});
 const funded=async()=>({status:'Funded',supplier,target:10n,funded:10n});
 const collecting=async()=>({status:'Collecting',supplier,target:10n,funded:9n});
 await assert.rejects(submitProtectedAction(signer,link,'accept',undefined,{rpcServer,lookup:before}),/Only the named supplier/);
 await assert.rejects(submitProtectedAction(signer,link,'approve',undefined,{rpcServer,lookup:funded}),/not open/);
 await assert.rejects(submitProtectedAction(signer,link,'contribute',2n,{rpcServer,lookup:collecting}),/within the amount/);
 assert.deepEqual(log,[]);
});

test('protected order creation uses an SDK Address in the Testnet invocation',async()=>{
 const log=[];
 const draft={manifest:link.manifest,supplier,target:10_000_000n,fundingDeadline:600,fulfillmentDeadline:900};
 const result=await createProtected(signer,draft,{wasmHash:'a'.repeat(64),rpcServer:makeRpc(log)});
 assert.equal(result.status,'SUCCESS');
 assert.deepEqual(log,['account','prepare','broadcast','read']);
});
