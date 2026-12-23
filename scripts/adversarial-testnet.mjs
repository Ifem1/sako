// One bounded, isolated Stellar Testnet XLM experiment. No existing order is mutated.
// Usage: SAKO_ADVERSARIAL_TESTNET=1 node scripts/adversarial-testnet.mjs > evidence.jsonl
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Address, Asset, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, scValToNative, StrKey, xdr} from '@stellar/stellar-sdk';
import {network,pause,send,server} from '../network.mjs';
assert.equal(process.env.SAKO_ADVERSARIAL_TESTNET,'1','Explicit disposable Testnet opt-in required.');
assert.equal(network, Networks.TESTNET);
const pinnedWasm='728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276';
const reference='CB3NVPIBA6AFL5APS35RBNJZQVLGC6CHSYRRIHDEEVL2VMHM6SN252WZ';
const code=await server.getContractData(reference,xdr.ScVal.scvLedgerKeyContractInstance());
assert.equal(Buffer.from(code.val.contractData().val().instance().executable().wasmHash()).toString('hex'),pinnedWasm,'Published V2 code identity mismatch');
const token=Asset.native().contractId(network), tokenBytes=Buffer.from(StrKey.decodeContract(token)).toString('hex');
const [organizer,supplier,first,second]=Array.from({length:4},()=>Keypair.random());
const actors=Object.fromEntries(Object.entries({organizer,supplier,first,second}).map(([label,key])=>[label,key.publicKey()]));
const json=(v)=>JSON.stringify(v,(_,x)=>typeof x==='bigint'?String(x):x instanceof Uint8Array?Array.from(x):x);
const log=(label,data)=>{console.log(json({label,...data}));console.error(label)};
const bytes=v=>nativeToScVal(v,{type:'bytes'}), i128=v=>nativeToScVal(v,{type:'i128'}), u64=v=>nativeToScVal(BigInt(v),{type:'u64'});
const addr=v=>new Address(typeof v==='string'?v:v.publicKey()).toScVal();
const digest=v=>createHash('sha256').update(v).digest();
const unit=10_000_000n, target=10n*unit, share=5n*unit;
const hash=tx=>Buffer.from(tx.hash()).toString('hex');
log('experiment',{network:'Stellar Testnet',code:pinnedWasm,referenceReadOnly:reference,token,actors,plan:'One fully funded 50/50 protected order; pre-fulfillment approval and supplier self-approval probes, exact half held, deadline expiry, first refund, duplicate refund rejection, second refund; no other orders touched.'});
await Promise.all(Object.values(actors).map(async key=>{
 const r=await fetch('https://friendbot.stellar.org/?addr='+key,{signal:AbortSignal.timeout(30000)});
 assert.ok(r.ok,'Friendbot HTTP '+r.status);
 log('faucet',{address:key,status:r.status});
}));
const now=async()=>Number((await server.getLatestLedger()).closeTime);
const start=await now(),funding=start+130,fulfillment=start+175;
const manifest={version:2,title:'Adversarial proof: equal shares, withheld approval',items:['Test fixture only; no delivery'],share:null};
const terms=digest(JSON.stringify([manifest.version,manifest.title,manifest.items,manifest.share]));
let id;
function record(label,r) {
 const transfers=[];
 for(const ev of (r.events?.contractEventsXdr??[]).flat(Infinity)){
   if(!ev.contractId()||Buffer.from(ev.contractId()).toString('hex')!==tokenBytes)continue;
   const body=ev.body().v0(),[name,from,to]=body.topics().map(scValToNative);
   if(name==='transfer'&&(from===id||to===id))transfers.push({from,to,amount:scValToNative(body.data())});
 }
 const tx=TransactionBuilder.fromXDR(r.envelopeXdr.toXDR('base64'),network);
 assert.equal(hash(tx),r.txHash);
 log(label,{kind:'confirmed',id,hash:r.txHash,status:r.status,ledger:r.ledger,createdAt:r.createdAt,feeCharged:r.resultXdr.feeCharged().toString(),source:tx.source,envelopeXdr:r.envelopeXdr.toXDR('base64'),resultXdr:r.resultXdr.toXDR('base64'),transfers});
 return r;
}
async function invoke(label,key,op){
 const r=await send(key,op,{onPending:(hash,expires)=>log(label+'/pending',{kind:'attempt',hash,expires,source:key.publicKey()})});
 return record(label,r);
}
const create=Operation.createCustomContract({address:new Address(organizer.publicKey()),wasmHash:Buffer.from(pinnedWasm,'hex'),constructorArgs:[
 addr(organizer),addr(supplier),addr(token),i128(target),u64(funding),u64(fulfillment),bytes(terms)
]});
const createR=await send(organizer,create,{onPending:(hash,expires)=>log('create/pending',{kind:'attempt',hash,expires,source:organizer.publicKey()})});
id=Address.fromScVal(createR.returnValue).toString();
assert.notEqual(id,reference);
record('create',createR);
const instance=await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
assert.equal(Buffer.from(instance.val.contractData().val().instance().executable().wasmHash()).toString('hex'),pinnedWasm);
log('order-identity',{id,manifest,target,funding,fulfillment,code:pinnedWasm});
const call=(label,signer,method,...args)=>invoke(label,signer,new Contract(id).call(method,...args));
async function read(contract,method,...args){
 const account=await server.getAccount(organizer.publicKey());
 const tx=new TransactionBuilder(account,{networkPassphrase:network,fee:'10000'}).addOperation(new Contract(contract).call(method,...args)).setTimeout(30).build();
 const s=await server.simulateTransaction(tx);
 assert.ok(s.result?.retval,'Read simulation unavailable for '+method);
 return scValToNative(s.result.retval);
}
async function snapshot(label){
 const l0=await server.getLatestLedger();
 const [order,firstP,secondP,escrow,sup,a,b]=await Promise.all([
   read(id,'order'),read(id,'participant',addr(first)),read(id,'participant',addr(second)),
   read(token,'balance',addr(id)),read(token,'balance',addr(supplier)),read(token,'balance',addr(first)),read(token,'balance',addr(second))
 ]);
 const l1=await server.getLatestLedger();
 const snapshot={order,firstP,secondP,escrow,supplierBalance:sup,firstBalance:a,secondBalance:b};
 log(label,{kind:'snapshot',id,ledgerRange:[l0.sequence,l1.sequence],closeTime:l1.closeTime,...snapshot});
 return snapshot;
}
function samePrincipal(a,b){for(const key of ['escrow','supplierBalance','firstBalance','secondBalance']) assert.equal(a[key],b[key],key+' changed unexpectedly');assert.deepEqual(a.order,b.order);assert.deepEqual(a.firstP,b.firstP);assert.deepEqual(a.secondP,b.secondP);}
async function rejectedProbe(label,key,method,code,...args){
 const account=await server.getAccount(key.publicKey());
 const tx=new TransactionBuilder(account,{networkPassphrase:network,fee:'10000'}).addOperation(new Contract(id).call(method,...args)).setTimeout(30).build();
 const s=await server.simulateTransaction(tx);
 assert.ok(typeof s.error==='string','Expected failed preflight simulation, got successful or unavailable result');
 assert.match(s.error,new RegExp('Error\\(Contract, #'+code+'\\)'),'Unexpected contract error');
 log(label,{kind:'preflight-rejection',method,id,source:key.publicKey(),unsignedDraftHash:hash(tx),latestLedger:s.latestLedger,contractError:code,error:s.error,feeCharged:'0',broadcast:false,signed:false});
}
await call('supplier-accepts',supplier,'accept',addr(supplier),bytes(terms));
await call('first-contribution',first,'contribute',addr(first),i128(share));
await call('second-contribution',second,'contribute',addr(second),i128(share));
const held=await snapshot('full-funding-held');
assert.equal(held.escrow,target);assert.equal(held.order.settled,false);assert.equal(held.order.approval_weight,0n);
await rejectedProbe('buyer-early-approval-rejected',first,'approve',4,addr(first));
const afterEarly=await snapshot('after-early-probe');samePrincipal(held,afterEarly);
const declared=await call('supplier-declares',supplier,'declare_fulfillment',addr(supplier),bytes(digest('Fixture only; not physical delivery confirmation')));
const afterDeclared=await snapshot('declared-held');
assert.equal(afterDeclared.escrow,target);assert.equal(afterDeclared.supplierBalance-held.supplierBalance,-BigInt(declared.resultXdr.feeCharged().toString()));
await rejectedProbe('supplier-self-approval-rejected',supplier,'approve',6,addr(supplier));
const afterSupplier=await snapshot('after-supplier-probe');samePrincipal(afterDeclared,afterSupplier);
const half=await call('first-exact-half-approval',first,'approve',addr(first));
const atHalf=await snapshot('exact-half-held');
assert.equal(atHalf.order.approval_weight,share);assert.equal(atHalf.order.settled,false);assert.equal(atHalf.escrow,target);assert.equal(atHalf.supplierBalance,afterDeclared.supplierBalance);assert.equal(atHalf.firstBalance-afterSupplier.firstBalance,-BigInt(half.resultXdr.feeCharged().toString()));
const cutoff=Date.now()+240000;
while(await now()<fulfillment){
 if(Date.now()>=cutoff)throw Error('Testnet did not reach the expiry within bounded wait.');
 await pause(5000);
}
const claim1=await call('first-refund',first,'refund',addr(first));
assert.equal(scValToNative(claim1.returnValue),share);
const afterFirst=await snapshot('after-first-refund');
assert.equal(afterFirst.escrow,share);assert.equal(afterFirst.order.refunded,share);assert.equal(afterFirst.firstBalance-atHalf.firstBalance,share-BigInt(claim1.resultXdr.feeCharged().toString()));assert.equal(afterFirst.supplierBalance,atHalf.supplierBalance);
await rejectedProbe('first-duplicate-refund-rejected',first,'refund',6,addr(first));
const afterDuplicate=await snapshot('after-duplicate-probe');samePrincipal(afterFirst,afterDuplicate);
const claim2=await call('second-refund',second,'refund',addr(second));
assert.equal(scValToNative(claim2.returnValue),share);
const final=await snapshot('terminal-zero-escrow');
assert.equal(final.escrow,0n);assert.equal(final.order.refunded,target);assert.equal(final.order.settled,false);assert.equal(final.secondBalance-afterDuplicate.secondBalance,share-BigInt(claim2.resultXdr.feeCharged().toString()));assert.equal(final.supplierBalance,atHalf.supplierBalance);
log('result',{status:'PASS',confirmedContractActions:8,failedPreflightProbes:3,successfulPayoutTransfers:0,refundTransfers:2,target,refunded:final.order.refunded,escrow:final.escrow});
