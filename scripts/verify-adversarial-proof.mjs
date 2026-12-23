// Read-only verification of the signed receipt portion of the isolated test.
// Does not recreate the historical simulation or historical reads; those are recorded observations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Address, Asset, Networks, StrKey, TransactionBuilder, scValToNative, xdr} from '@stellar/stellar-sdk';
import {server} from '../network.mjs';
const rows=readFileSync(process.argv[2]??'evidence/adversarial-testnet-2026-12-23.jsonl','utf8').trim().split('\n').map(line=>JSON.parse(line));
const row=label=>{const found=rows.filter(r=>r.label===label);assert.equal(found.length,1,label);return found[0]};
const design=row('experiment'),order=row('order-identity');
const {actors,token}=design,{id}=order;
assert.equal(design.network,'Stellar Testnet');
assert.equal(token,Asset.native().contractId(Networks.TESTNET));
assert.equal(design.code,'728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276');
assert.notEqual(id,design.referenceReadOnly);
const expected={
 create:[actors.organizer,'create',[]],
 'supplier-accepts':[actors.supplier,'accept',[]],
 'first-contribution':[actors.first,'contribute',[{from:actors.first,to:id,amount:'50000000'}]],
 'second-contribution':[actors.second,'contribute',[{from:actors.second,to:id,amount:'50000000'}]],
 'supplier-declares':[actors.supplier,'declare_fulfillment',[]],
 'first-exact-half-approval':[actors.first,'approve',[]],
 'first-refund':[actors.first,'refund',[{from:id,to:actors.first,amount:'50000000'}]],
 'second-refund':[actors.second,'refund',[{from:id,to:actors.second,amount:'50000000'}]],
};
const tokenBytes=Buffer.from(StrKey.decodeContract(token)).toString('hex');
let passed=0,failed=0,unavailable=0;
for(const [label,[source,method,transfers]] of Object.entries(expected)){
 let stored,result;
 try{
   stored=row(label);
   assert.equal(stored.kind,'confirmed');
   assert.match(stored.hash,/^[0-9a-f]{64}$/);
 }catch(e){console.log('FAIL evidence journal',label,e.message);failed++;continue}
 try {
   result=await server.getTransaction(stored.hash);
   if(result.status==='NOT_FOUND')throw Error('Receipt not found in RPC retention window');
 }catch(e){console.log('UNAVAILABLE',label,e.message);unavailable++;continue}
 try{
   assert.equal(result.status,'SUCCESS');
   assert.equal(result.txHash,stored.hash);assert.equal(result.ledger,stored.ledger);
   assert.equal(result.createdAt,stored.createdAt);
   assert.equal(result.resultXdr.feeCharged().toString(),stored.feeCharged);
   assert.equal(result.envelopeXdr.toXDR('base64'),stored.envelopeXdr);
   assert.equal(result.resultXdr.toXDR('base64'),stored.resultXdr);
   const tx=TransactionBuilder.fromXDR(result.envelopeXdr.toXDR('base64'),Networks.TESTNET);
   assert.equal(Buffer.from(tx.hash()).toString('hex'),stored.hash);
   assert.equal(tx.source,source);assert.equal(tx.operations.length,1);
   const fn=tx.operations[0].func;
   if(method==='create'){
      assert.equal(fn.switch().name,'hostFunctionTypeCreateContractV2');
      const args=fn.createContractV2();
      assert.equal(Buffer.from(args.executable().wasmHash()).toString('hex'),design.code);
      assert.equal(Address.fromScVal(result.returnValue).toString(),id);
      const [owner,recipient,asset,target,funding,fulfillment]=args.constructorArgs().map(scValToNative);
      assert.equal(owner,actors.organizer);assert.equal(recipient,actors.supplier);assert.equal(asset,token);
      assert.equal(target.toString(),order.target);assert.equal(funding.toString(),String(order.funding));assert.equal(fulfillment.toString(),String(order.fulfillment));
   }else{
      const call=fn.invokeContract();
      assert.equal(Address.fromScAddress(call.contractAddress()).toString(),id);
      assert.equal(Buffer.from(call.functionName()).toString(),method);
      assert.equal(scValToNative(call.args()[0]),source);
      if(method==='refund') assert.ok(BigInt(result.createdAt)>=BigInt(order.fulfillment));
   }
   const actual=[];
   for(const ev of (result.events?.contractEventsXdr??[]).flat(Infinity)){
      if(!ev.contractId()||Buffer.from(ev.contractId()).toString('hex')!==tokenBytes)continue;
      const body=ev.body().v0(),[name,from,to]=body.topics().map(scValToNative);
      if(name==='transfer'&&(from===id||to===id))actual.push({from,to,amount:scValToNative(body.data()).toString()});
   }
   assert.deepEqual(actual,transfers);assert.deepEqual(stored.transfers,actual);
   console.log('PASS',label,stored.hash);passed++;
 }catch(e){console.log('FAIL',label,e.message);failed++}
}
let data;
try { data=await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance()); }
catch(e){console.log('CURRENT STATE UNAVAILABLE:',e.message);unavailable++}
if(data)try{
 const instance=data.val.contractData().val().instance();
 assert.equal(Buffer.from(instance.executable().wasmHash()).toString('hex'),design.code);
 const slot=instance.storage()?.find(x=>JSON.stringify(scValToNative(x.key()))==='["Order"]');
 assert.ok(slot);
 const state=scValToNative(slot.val());assert.equal(state.funded,100_000_000n);assert.equal(state.refunded,100_000_000n);assert.equal(state.approval_weight,50_000_000n);assert.equal(state.settled,false);assert.equal(state.supplier,actors.supplier);
 console.log('PASS current terminal state and code identity',id);passed++;
}catch(e){console.log('CURRENT STATE INVALID:',e.message);failed++}
console.log('Receipt/current-state result:',passed,'passed,',failed,'failed,',unavailable,'unavailable');
console.log('Three rejected preflights and historical balance snapshots have no transaction receipt; they are explicitly not independently replayed by this verifier.');
if(failed||unavailable)process.exitCode=1;
