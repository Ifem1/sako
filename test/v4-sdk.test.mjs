import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Account,Keypair,Networks,StrKey,nativeToScVal,scValToNative,xdr} from '@stellar/stellar-sdk';
import {token,hashManifest,validateManifest,minimumApproval,protectedFragment,parseProtectedFragment,readOrder,createOrder,submitOrderAction} from '../sdk/v4.mjs';
import {protectedWasmHash} from '../protected-code.mjs';

const key=Keypair.fromRawEd25519Seed(Buffer.alloc(32,61));
const organizer=key.publicKey(),supplier=Keypair.fromRawEd25519Seed(Buffer.alloc(32,62)).publicKey();
const id=StrKey.encodeContract(Buffer.alloc(32,63)),wasmHash='a'.repeat(64);
const manifest={version:4,title:'Shared purchase',items:['Bus tickets'],share:'0.0000004',asset:'XLM',policy:1};
const link={id,manifest};
const signer={publicKey:()=>organizer,sign:async tx=>{tx.sign(key);return tx;}};
const sv=(v,type)=>nativeToScVal(v,type?{type}:undefined);
function map(order){
  const keys={organizer:'address',supplier:'address',token:'address',target:'i128',funded:'i128',approval_weight:'i128',refunded:'i128',funding_deadline:'u64',fulfillment_deadline:'u64',terms_hash:'bytes',fulfillment_hash:'bytes',policy:'u32'};
  return xdr.ScVal.scvMap(Object.entries(order).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>new xdr.ScMapEntry({key:sv(k,'symbol'),val:v===null?xdr.ScVal.scvVoid():sv(v,keys[k])})));
}
async function fixture(log=[],changes={},status='Fulfilled',options={}){
  const order={organizer,supplier,token,target:7n,funded:7n,approval_weight:4n,refunded:0n,accepted:true,settled:false,policy:1,funding_deadline:10n,fulfillment_deadline:20n,terms_hash:await hashManifest(manifest),fulfillment_hash:Buffer.alloc(32,8),...changes};
  const entry={lastModifiedLedgerSeq:42,val:{contractData:()=>({val:()=>({instance:()=>({
    executable:()=>xdr.ContractExecutable.contractExecutableWasm(Buffer.from(options.actualHash??wasmHash,'hex')),
    storage:()=>[new xdr.ScMapEntry({key:sv('Order','symbol'),val:map(order)})]
  })})})}};
  const getMethod=tx=>tx.operations[0].func.invokeContract().functionName().toString();
  return {
    getNetwork:async()=>({passphrase:options.network??Networks.TESTNET}),getContractData:async()=>entry,
    getAccount:async a=>new Account(a,'5'),
    simulateTransaction:async tx=>{
      const method=getMethod(tx);
      return {result:{retval:method==='order'?map(order):method==='status'?sv([status],['symbol']):method==='contribution'?sv(3n,'i128'):sv(false)}};
    },
    prepareTransaction:async tx=>{log.push('prepare');return tx;},
    sendTransaction:async tx=>{log.push('broadcast');return {hash:tx.hash().toString('hex'),status:'PENDING'};},
    getTransaction:async hash=>({status:'SUCCESS',txHash:hash}),
  };
}
test('exact integer thresholds including tiny, odd and boundary targets',()=>{
  assert.deepEqual([0,1,2].map(p=>minimumApproval(1n,p)),[1n,1n,1n]);
  assert.deepEqual([0,1,2].map(p=>minimumApproval(7n,p)),[4n,5n,7n]);
  assert.deepEqual([0,1,2].map(p=>minimumApproval(10n,p)),[6n,7n,10n]);
  assert.deepEqual([0,1,2].map(p=>minimumApproval(12n,p)),[7n,8n,12n]);
  assert.equal(minimumApproval(1_000_000n*10_000_000n,1),6_666_666_666_667n);
  for(const p of ['1',3,-1,1.5,null,undefined])assert.throws(()=>minimumApproval(7n,p),/policy/);
});
test('V4 manifest commits policy, asset, version and exact share; invalid combinations fail',async()=>{
  const hashes=await Promise.all([0,1,2].map(policy=>hashManifest({...manifest,policy})));
  assert.equal(new Set(hashes.map(x=>Buffer.from(x).toString('hex'))).size,3);
  assert.deepEqual(parseProtectedFragment(protectedFragment(link)),link);
  assert.throws(()=>validateManifest({...manifest,asset:'USDC'}),/incomplete/);
  assert.throws(()=>validateManifest({...manifest,version:3}),/incomplete/);
  assert.throws(()=>validateManifest({...manifest,policy:'1'}),/policy/);
});
test('verified policy state accepts insufficient approval as held, rejects settled below threshold',async()=>{
  const read=await readOrder(link,{wasmHash,rpcServer:await fixture()});
  assert.equal(read.contractVersion,4);
  assert.equal(read.minimumApproval,5n);
  assert.equal(read.remainingApproval,1n);
  assert.equal(read.status,'Fulfilled');
  await assert.rejects(readOrder(link,{wasmHash,rpcServer:await fixture([],{settled:true},'Settled')}),/changed/);
  assert.equal((await readOrder(link,{wasmHash,rpcServer:await fixture([],{settled:true,approval_weight:5n},'Settled')})).status,'Settled');
});
test('mismatched manifest, policy, hash or network are rejected before transaction preparation',async()=>{
  const log=[];
  await assert.rejects(readOrder({...link,manifest:{...manifest,title:'Edited quote'}},{wasmHash,rpcServer:await fixture(log)}),/terms do not match/);
  await assert.rejects(readOrder(link,{wasmHash,rpcServer:await fixture(log,{policy:2})}),/policy on Stellar/);
  await assert.rejects(readOrder(link,{wasmHash,rpcServer:await fixture(log,{},'Fulfilled',{actualHash:protectedWasmHash})}),/pinned V4/);
  await assert.rejects(readOrder(link,{wasmHash:protectedWasmHash,rpcServer:await fixture(log)}),/verified V4/);
  await assert.rejects(readOrder(link,{wasmHash,rpcServer:await fixture(log,{},'Fulfilled',{network:Networks.PUBLIC})}),/Testnet only/);
  await assert.rejects(submitOrderAction(signer,{...link,manifest:{...manifest,policy:0}},'approve',undefined,{wasmHash,rpcServer:await fixture(log),onPending(){}}),/policy on Stellar/);
  assert.deepEqual(log,[]);
});
test('constructor includes exact manifest hash, immutable u32 policy and native token',async()=>{
  const log=[],rpcServer=await fixture(log);
  const reviewing={...signer,sign:async tx=>{
    const call=tx.operations[0].func.createContractV2();
    const args=call.constructorArgs();
    assert.equal(args.length,8);
    assert.equal(scValToNative(args[2]),token);
    assert.deepEqual([...scValToNative(args[6])],[...await hashManifest(manifest)]);
    assert.equal(args[7].switch().name,'scvU32');
    assert.equal(scValToNative(args[7]),1);
    return signer.sign(tx);
  }};
  const draft={manifest,supplier,target:7n,fundingDeadline:10,fulfillmentDeadline:20};
  await createOrder(reviewing,draft,{wasmHash,rpcServer,onPending(){log.push('persist');}});
  assert.deepEqual(log,['prepare','persist','broadcast']);
});
test('signer switch, wrong signature and failed receipt journal prevent broadcasts',async()=>{
 const log=[],rpcServer=await fixture(log);
 let address=organizer;
 const switching={publicKey:()=>address,sign:async tx=>{tx.sign(key);address=supplier;return tx;}};
 const draft={manifest,supplier,target:7n,fundingDeadline:10,fulfillmentDeadline:20};
 await assert.rejects(createOrder(switching,draft,{wasmHash,rpcServer,onPending(){log.push('persist');}}),/wallet changed/);
 await assert.rejects(createOrder({...signer,sign:async tx=>{tx.sign(Keypair.random());return tx;}},draft,{wasmHash,rpcServer,onPending(){log.push('persist');}}),/did not authorize/);
 await assert.rejects(createOrder(signer,draft,{wasmHash,rpcServer,onPending(){throw Error('journal unavailable');}}),/journal unavailable/);
 assert.deepEqual(log,['prepare','prepare','prepare']);
});
test('V4 approval is an exact invocation, not a separate settlement authority',async()=>{
 const log=[],rpcServer=await fixture(log);
 const reviewing={...signer,sign:async tx=>{
   const call=tx.operations[0].func.invokeContract();
   assert.equal(call.functionName().toString(),'approve');
   assert.deepEqual(call.args().map(scValToNative),[organizer]);
   return signer.sign(tx);
 }};
 await submitOrderAction(reviewing,link,'approve',undefined,{wasmHash,rpcServer,onPending(){log.push('persist');}});
 assert.deepEqual(log,['prepare','persist','broadcast']);
});

test('V4 archive scope requires its explicitly pinned code, rejects a legacy substitution',async()=>{
 const {Address,SorobanDataBuilder}=await import('@stellar/stellar-sdk');
 const {inspectStorageSimulation}=await import('../protected-restore.mjs');
 const orderKey=xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({contract:new Address(id).toScAddress(),key:xdr.ScVal.scvLedgerKeyContractInstance(),durability:xdr.ContractDataDurability.persistent()}));
 const codeKey=hash=>xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(hash,'hex')}));
 const sim=hash=>{
   const data=new SorobanDataBuilder().setFootprint([codeKey(hash)],[orderKey]).build();
   data.ext(new xdr.SorobanTransactionDataExt(1,new xdr.SorobanResourcesExtV0({archivedSorobanEntries:[0]})));
   return {transactionData:new SorobanDataBuilder(data),result:{retval:xdr.ScVal.scvVoid()}};
 };
 const scope={orderId:id,version:4,v4WasmHash:wasmHash};
 assert.deepEqual(inspectStorageSimulation(sim(wasmHash),scope),{kind:'archived',entries:['order state']});
 assert.equal(inspectStorageSimulation(sim(protectedWasmHash),scope).kind,'unavailable');
 assert.throws(()=>inspectStorageSimulation(sim(protectedWasmHash),{...scope,v4WasmHash:protectedWasmHash}),/supported protected order/);
});
