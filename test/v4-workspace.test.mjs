import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {Account,Address,Keypair,Operation,StrKey,TransactionBuilder,nativeToScVal,xdr} from '@stellar/stellar-sdk';
import {network} from '../network.mjs';
import {V4_WASM_HASH} from '../protected-v4-code.mjs';
import {protectedWasmHash} from '../protected-code.mjs';
import {USDC_TESTNET_SAC} from '../protected-assets.mjs';
import {token,protectedFragment as v4Fragment} from '../sdk/v4.mjs';
import {classifyHorizonRecord,discoverWalletOrders} from '../wallet-discovery.mjs';
import {mountWorkspace,mountProtectedDashboard,mountSupplierDiscovery,decodeInvite,protectedLinks} from '../workspace-shell.mjs';
const actor=Keypair.fromRawEd25519Seed(Buffer.alloc(32,67)).publicKey();
const supplier=Keypair.fromRawEd25519Seed(Buffer.alloc(32,68)).publicKey();
const id=StrKey.encodeContract(Buffer.alloc(32,69));
const manifest={version:4,asset:'XLM',policy:1,title:'Shared bus',items:['Seats'],share:null};
const link={id,manifest},origin='https://sako-group-orders.vercel.app';
const fragment=v4Fragment(link);
const invite=origin+'/protected'+fragment;
const html=readFileSync(new URL('../web/workspace.html',import.meta.url),'utf8');
const home=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const supplierHTML=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
let seq=1;
const sv=(v,type)=>nativeToScVal(v,{type});
function record(op){
 const tx=new TransactionBuilder(new Account(actor,String(++seq)),{fee:'100',networkPassphrase:network}).addOperation(op).setTimeout(40).build();
 return {hash:tx.hash().toString('hex'),successful:true,ledger:200+seq,created_at:'2026-12-21T20:00:00Z',envelope_xdr:tx.toXDR(),paging_token:String(seq)};
}
function creation({policy=1,asset=token,hash=V4_WASM_HASH}={}){
 return record(Operation.createCustomContract({address:new Address(actor),wasmHash:Buffer.from(hash,'hex'),constructorArgs:[
  sv(actor,'address'),sv(supplier,'address'),sv(asset,'address'),sv(7n,'i128'),sv(10n,'u64'),sv(20n,'u64'),sv(Buffer.alloc(32,7),'bytes'),sv(policy,'u32'),
 ]}));
}
function contribution(){
 return record(Operation.invokeContractFunction({contract:id,function:'contribute',args:[sv(actor,'address'),sv(2n,'i128')]}));
}
const exact={contractVersion:4,asset:'XLM',organizer:actor,supplier,status:'Refundable',funded:7n,target:7n,approval_weight:4n,minimumApproval:5n,policy:1,refunded:0n};
const response=records=>({ok:true,json:async()=>({_embedded:{records}})});
function identity({hash=V4_WASM_HASH,policy=1,asset=token}={}){
 const state=xdr.ScVal.scvMap([
  new xdr.ScMapEntry({key:sv('policy','symbol'),val:sv(policy,'u32')}),
  new xdr.ScMapEntry({key:sv('token','symbol'),val:sv(asset,'address')}),
 ]);
 return {getContractData:async()=>({val:{contractData:()=>({val:()=>({instance:()=>({
  executable:()=>xdr.ContractExecutable.contractExecutableWasm(Buffer.from(hash,'hex')),
  storage:()=>[new xdr.ScMapEntry({key:sv('Order','symbol'),val:state})]
 })})})}})};
}

test('creation/history classify only the pinned V4 native constructor with valid immutable policy',()=>{
 const found=classifyHorizonRecord(creation(),actor);
 assert.equal(found.declaredKind,'protected-v4');
 assert.equal(found.method,'create');
 assert.ok(StrKey.isValidContract(found.id));
 for(const invalid of [creation({policy:3}),creation({asset:USDC_TESTNET_SAC}),creation({hash:'f'.repeat(64)})])
  assert.equal(classifyHorizonRecord(invalid,actor),null);
});
test('V4 discovery reads the pinned version and returns exact claimable contribution separately',async()=>{
 let reads=0;
 const rpcServer=identity();
 const found=await discoverWalletOrders(actor,{
  fetcher:async()=>response([contribution()]),rpcServer,
  protectedRead:async()=>{assert.fail('V4 must not use the legacy reader');},
  v4Read:async(candidate,opts)=>{reads++;assert.equal(candidate,id);assert.deepEqual(opts,{rpcServer,wasmHash:V4_WASM_HASH});return exact;},
  participantRead:async(candidate,who)=>{assert.equal(candidate,id);assert.equal(who,actor);return {paid:3n,approved:true};},
 });
 assert.equal(reads,1);
 assert.equal(found.orders[0].contractVersion,4);
 assert.equal(found.orders[0].asset,'XLM');
 assert.equal(found.orders[0].current.policy,1);
 assert.equal(found.orders[0].observedInstallments,2n);
 assert.equal(found.orders[0].claimable,3n);
 for(const rpc of [identity({policy:3}),identity({asset:USDC_TESTNET_SAC}),identity({hash:'b'.repeat(64)})]){
  const blocked=await discoverWalletOrders(actor,{fetcher:async()=>response([contribution()]),rpcServer:rpc,includeCurrent:false});
  assert.deepEqual(blocked.orders,[]);assert.deepEqual(blocked.actions,[]);
 }
});
test('V4 supplier unaccepted order discovery verifies creation and named supplier through V4 reader',async()=>{
 const creationRow=creation();
 const candidate=classifyHorizonRecord(creationRow,actor).id;
 const result=await discoverWalletOrders(actor,{fetcher:async()=>response([creationRow]),rpcServer:identity(),supplierAddress:supplier,
  v4Read:async(orderId,{wasmHash})=>{assert.equal(orderId,candidate);assert.equal(wasmHash,V4_WASM_HASH);return {...exact,status:'AwaitingAcceptance',funded:0n};}});
 assert.equal(result.orders[0].contractVersion,4);
 assert.deepEqual(result.orders[0].roles,['Supplier']);
 const mismatched=await discoverWalletOrders(actor,{fetcher:async()=>response([creationRow]),rpcServer:identity({hash:protectedWasmHash}),supplierAddress:supplier,
  protectedRead:async()=>assert.fail('creation and verified contract hashes differ')});
 assert.deepEqual(mismatched.orders,[]);
});
test('saved V4 invite routes to protected view, invalid policy cannot fall back to older versions',async()=>{
 const dom=new JSDOM(home,{url:origin+'/orders'});
 try{
  assert.deepEqual(decodeInvite(invite,origin),{kind:'protected',row:link});
  const invalid='#order='+encodeURIComponent(JSON.stringify({...link,manifest:{...manifest,policy:8}}));
  assert.throws(()=>decodeInvite(origin+'/protected'+invalid,origin),/policy/);
  dom.window.localStorage.setItem('sako.testnet.protected.saved',JSON.stringify([{id,fragment}]));
  assert.deepEqual(protectedLinks(dom.window),[link]);
  mountProtectedDashboard(dom.window.document,dom.window,{orderLookup:async row=>{assert.deepEqual(row,link);return {...exact,status:'Fulfilled'};}});
  assert.equal(dom.window.document.querySelector('#protectedDashList a').getAttribute('href'),'/protected'+fragment);
  await dom.window.document.querySelector('#protectedDashRefresh').onclick();
  assert.match(dom.window.document.querySelector('#protectedDashList').textContent,/Contribution-weighted two-thirds or more.*minimum 0\.0000005 test XLM approved/);
 }finally{dom.window.close();}
});
test('V4 refunds, history and supplier views show exact version-aware data; never imply a refund automatically happens',async()=>{
 const refunds=new JSDOM(html,{url:origin+'/refunds'});
 try{
  mountWorkspace(refunds.window.document,refunds.window,{orderLookup:async row=>{assert.deepEqual(row,link);return exact;},
   participantLookup:async(candidate,who)=>{assert.equal(candidate,id);assert.equal(who,actor);return {paid:3n};}});
  const form=refunds.window.document.querySelector('form');
  const [url,address]=form.querySelectorAll('input');url.value=invite;address.value=actor;
  await form.onsubmit({preventDefault(){}});
  assert.match(refunds.window.document.querySelector('[role=status]').textContent,/0\.0000003 test XLM available to claim/);
 }finally{refunds.window.close();}
 const history=new JSDOM(html,{url:origin+'/history'});
 try{
  const activity={id,action:'Contribution',amount:2n,ledger:400,hash:'a'.repeat(64)};
  mountWorkspace(history.window.document,history.window,{discoveryLookup:async()=>({orders:[{id,kind:'protected',asset:'XLM',contractVersion:4}],actions:[activity],sampleSize:1})});
  const form=history.window.document.querySelector('form');form.querySelector('input').value=actor;
  await form.onsubmit({preventDefault(){}});
  assert.match(history.window.document.body.textContent,/Protected V4 order.*0\.0000002 test XLM/s);
 }finally{history.window.close();}
 const supply=new JSDOM(supplierHTML,{url:origin+'/supplier'});
 try{
  mountSupplierDiscovery(supply.window.document,supply.window,{discoveryLookup:async()=>({orders:[{id,asset:'XLM',contractVersion:4,current:{...exact,status:'Fulfilled'}}],sampleSize:1})});
  const form=supply.window.document.querySelector('#supplierDiscovery form');form.elements.organizer.value=actor;form.elements.supplier.value=supplier;
  await form.onsubmit({preventDefault(){}});
  const text=supply.window.document.querySelector('#supplierDiscovery').textContent;
  assert.match(text,/Protected V4 order.*Contribution-weighted two-thirds or more.*minimum 0\.0000005 test XLM approved/s);
  assert.match(text,/Waiting for contributor approval. Funds remain held./);
 }finally{supply.window.close();}
});
