// Isolated experimental V4 policy proof. No mainnet, no production contract writes.
// SAKO_TESTNET_WRITE=1 node scripts/v4-policy-testnet.mjs /path/to/new.wasm /tmp/evidence.json
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {Address, Asset, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, scValToNative, xdr} from '@stellar/stellar-sdk';
import {network,pause,send,server} from '../network.mjs';
assert.equal(process.env.SAKO_TESTNET_WRITE,'1');
assert.equal(network,Networks.TESTNET);
assert.ok(process.argv[2]&&process.argv[3]);
const wasm=readFileSync(process.argv[2]);
const digest=x=>createHash('sha256').update(x).digest();
const wasmHash=digest(wasm);
const [organizer,supplier,a,b]=Array.from({length:4},()=>Keypair.random());
const token=Asset.native().contractId(network);
const evidence={network:'Stellar Testnet only',wasmSha256:wasmHash.toString('hex'),token,actors:Object.fromEntries(Object.entries({organizer,supplier,a,b}).map(([k,v])=>[k,v.publicKey()])),calls:[],orders:[]};
const save=()=>writeFileSync(process.argv[3],JSON.stringify(evidence,(_,v)=>typeof v==='bigint'?v.toString():v instanceof Uint8Array?Array.from(v):v,2)+'\n',{mode:0o600});
save();
const addr=v=>new Address(typeof v==='string'?v:v.publicKey()).toScVal();
const val=(v,type)=>nativeToScVal(v,{type});
const bytes=v=>val(v,'bytes');
const i128=v=>val(v,'i128');
const u64=v=>val(BigInt(v),'u64');
const record=(label,r,id)=>{evidence.calls.push({label,id,hash:r.txHash,ledger:r.ledger,feeCharged:String(r.resultXdr.feeCharged())});save();console.error(label,r.txHash);return r;};
for(const group of [[organizer,supplier],[a,b]])await Promise.all(group.map(async k=>{
 const result=await fetch('https://friendbot.stellar.org/?addr='+k.publicKey(),{signal:AbortSignal.timeout(30000)});
 assert.ok(result.ok,'Faucet failed HTTP '+result.status);
}));
record('upload',await send(organizer,Operation.uploadContractWasm({wasm})));
const read=async(id,method,...args)=>{
 const account=await server.getAccount(organizer.publicKey());
 const tx=new TransactionBuilder(account,{networkPassphrase:network,fee:'10000'}).addOperation(new Contract(id).call(method,...args)).setTimeout(30).build();
 const r=await server.simulateTransaction(tx);
 assert.ok(r.result?.retval,'State unavailable: '+method);
 return scValToNative(r.result.retval);
};
const now=async()=>{const t=Number((await server.getLatestLedger()).closeTime);assert.ok(Number.isSafeInteger(t)&&t>0);return t;};
const balance=who=>read(token,'balance',addr(who));
const unit=10_000_000n;
async function create(label,policy,target,funding,fulfillment) {
 const manifest={version:4,title:'Isolated '+label,items:['Policy proof only'],share:null,asset:'XLM',policy};
 const terms=digest(JSON.stringify([4,manifest.title,manifest.items,null,'XLM',policy]));
 const op=Operation.createCustomContract({address:new Address(organizer.publicKey()),wasmHash,constructorArgs:[addr(organizer),addr(supplier),addr(token),i128(target),u64(funding),u64(fulfillment),bytes(terms),val(policy,'u32')]});
 const r=await send(organizer,op),id=Address.fromScVal(r.returnValue).toString();
 record(label+'/create',r,id);
 const entry=await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
 assert.equal(Buffer.from(entry.val.contractData().val().instance().executable().wasmHash()).toString('hex'),evidence.wasmSha256);
 const state=await read(id,'order');
 assert.equal(Number(state.policy),policy);
 assert.equal(Buffer.from(state.terms_hash).toString('hex'),terms.toString('hex'));
 const order={label,id,manifest,target,funding,fulfillment,terms:terms.toString('hex'),initial:state};evidence.orders.push(order);save();return order;
}
const call=(o,label,signer,method,...args)=>send(signer,new Contract(o.id).call(method,...args)).then(r=>record(o.label+'/'+label,r,o.id));
async function fund(o,first) {
 await call(o,'accept',supplier,'accept',addr(supplier),bytes(Buffer.from(o.terms,'hex')));
 await call(o,'first-contribution',a,'contribute',addr(a),i128(first));
 await call(o,'second-contribution',b,'contribute',addr(b),i128(o.target-first));
 o.held=await read(o.id,'order');
 o.heldBalance=await balance(o.id);
 assert.equal(o.heldBalance,o.target);assert.equal(o.held.settled,false);
 await call(o,'declare',supplier,'declare_fulfillment',addr(supplier),bytes(digest('illustrative declaration; not physical delivery')));
 save();
}
for(const [policy,threshold] of [[0,50_000_001n],[1,66_666_667n],[2,100_000_000n]]) {
 const t=await now();const o=await create('payout-policy-'+policy,policy,10n*unit,t+300,t+600);
 await fund(o,threshold-1n);
 const supplierBefore=await balance(supplier);
 await call(o,'below-threshold-approval',a,'approve',addr(a));
 o.belowThreshold=await read(o.id,'order');o.belowThresholdEscrow=await balance(o.id);
 assert.equal(o.belowThreshold.settled,false);assert.equal(o.belowThreshold.approval_weight,threshold-1n);
 assert.equal(o.belowThresholdEscrow,o.target);assert.equal(await balance(supplier),supplierBefore);
 await call(o,'final-approval-payout',b,'approve',addr(b));
 o.supplierBefore=supplierBefore;o.supplierAfter=await balance(supplier);
 o.final=await read(o.id,'order');o.finalEscrow=await balance(o.id);
 assert.equal(o.final.settled,true);assert.equal(o.finalEscrow,0n);assert.equal(o.supplierAfter-o.supplierBefore,o.target);save();
}
const t=await now(),o=await create('unanimity-timeout',2,5n*unit,t+100,t+145);
await fund(o,4n*unit);await call(o,'majority-insufficient',a,'approve',addr(a));
o.insufficient=await read(o.id,'order');assert.equal(o.insufficient.settled,false);assert.equal(await balance(o.id),o.target);save();
const cutoff=Date.now()+240_000;
while(await now()<o.fulfillment){assert.ok(Date.now()<cutoff,'Real expiry not reached');await pause(6000);}
for(const [k,v] of [[a,4n*unit],[b,unit]]){
 const before=await balance(k),receipt=await call(o,k===a?'a-refund':'b-refund',k,'refund',addr(k));
 const after=await balance(k),fee=BigInt(receipt.resultXdr.feeCharged());
 assert.equal(scValToNative(receipt.returnValue),v);assert.equal(after-before+fee,v);
 (o.refunds??=[]).push({address:k.publicKey(),before,after,fee,principal:v,hash:receipt.txHash});save();
}
o.final=await read(o.id,'order');o.finalEscrow=await balance(o.id);assert.equal(o.final.refunded,o.target);assert.equal(o.finalEscrow,0n);save();
console.log('All policy lifecycle assertions passed.');
