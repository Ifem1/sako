// Read-only check of one public lifecycle journal against actual Testnet envelopes and transfer events.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Address, Networks, StrKey, TransactionBuilder, scValToNative} from '@stellar/stellar-sdk';
import {hashManifest, readOrder, release, token, verifyInvocation} from '../sdk/index.mjs';
import {server} from '../network.mjs';

const path=process.argv[2];
assert.ok(path,'Provide the public-journal.jsonl path; no wallet or write access needed.');
const rows=(await readFile(path,'utf8')).trim().split('\n').map(line=>JSON.parse(line));
const unique=type=>{
  const found=rows.filter(r=>r.type===type);
  assert.equal(found.length,1,'Expected one '+type+' row');
  return found[0];
};
const start=unique('start'), {mode,actors}=start, link=unique('order'), summary=unique('reconciled');
assert.equal(start.network,'Stellar Testnet');
assert.equal(start.contractVersion,'V2');
assert.equal(start.wasmSha256,release.protectedWasmHash);
assert.equal(start.paymentToken,token);
assert.equal(new Set(Object.values(actors)).size,3);
assert.ok(Object.values(actors).every(StrKey.isValidEd25519PublicKey));
assert.equal(summary.id,link.id);
assert.equal(summary.mode,mode);
assert.ok(['settlement','funding-timeout','fulfillment-timeout'].includes(mode));
const M=10_000_000n, S=mode==='funding-timeout'?2n*M:6n*M;
const spec=[
 ['create','organizer','create',[]],
 ['supplier-accepts','supplier','accept',[]],
 ['first-installment','organizer','contribute',[[actors.organizer,link.id,M]]],
 ['second-installment','organizer','contribute',[[actors.organizer,link.id,3n*M]]],
 ['second-contributor','second','contribute',[[actors.second,link.id,S]]],
 ...(mode==='settlement'?[
   ['supplier-declares','supplier','declare_fulfillment',[]],
   ['minority-approves','organizer','approve',[]],
   ['majority-releases','second','approve',[[link.id,actors.supplier,10n*M]]],
 ]:[
   ...(mode==='fulfillment-timeout'?[['supplier-declares-without-approvals','supplier','declare_fulfillment',[]]]:[]),
   ['first-refund','organizer','refund',[[link.id,actors.organizer,4n*M]]],
   ['second-refund','second','refund',[[link.id,actors.second,S]]],
 ]),
];
const actual=rows.filter(r=>r.type==='confirmed');
assert.equal(actual.length,spec.length);
assert.equal(new Set(actual.map(r=>r.hash)).size,spec.length);
const digest=Buffer.from(await hashManifest(link.manifest));
const paymentToken=Buffer.from(StrKey.decodeContract(token)).toString('hex');
const fees={organizer:0n,supplier:0n,second:0n};
let lastLedger=0;
for(const [i,[label,role,method,expected]] of spec.entries()){
  const row=actual[i];
  assert.deepEqual([row.label,row.actor,row.method,row.id],[label,role,method,link.id]);
  assert.match(row.hash,/^[0-9a-f]{64}$/);
  const receipt=await server.getTransaction(row.hash);
  assert.equal(receipt.status,'SUCCESS','Missing or unsuccessful Testnet receipt: '+row.hash);
  assert.equal(receipt.ledger,row.ledger);
  assert.ok(receipt.ledger>=lastLedger); lastLedger=receipt.ledger;
  assert.equal(String(receipt.createdAt),String(row.time));
  const tx=TransactionBuilder.fromXDR(receipt.envelopeXdr.toXDR('base64'),Networks.TESTNET);
  assert.equal(tx.hash().toString('hex'),row.hash);
  assert.equal(tx.source,actors[role]);assert.equal(tx.operations.length,1);
  const fn=tx.operations[0].func;
  if(method==='create'){
    assert.equal(fn.switch().name,'hostFunctionTypeCreateContractV2');
    const create=fn.createContractV2();
    assert.equal(Buffer.from(create.executable().wasmHash()).toString('hex'),start.wasmSha256);
    assert.equal(Address.fromScVal(receipt.returnValue).toString(),link.id);
    assert.deepEqual(create.constructorArgs().map(scValToNative),[actors.organizer,actors.supplier,token,10n*M,
      BigInt(link.fundingDeadline),BigInt(link.fulfillmentDeadline),digest]);
    assert.ok(link.fundingDeadline<link.fulfillmentDeadline);
  }else{
    const call=await verifyInvocation({hash:row.hash,contractId:link.id,method},{request:async()=>receipt});
    assert.equal(call.verified,true);
    assert.equal(call.args[0],actors[role]);
    if(method==='accept')assert.deepEqual(call.args[1],digest);
    if(method==='contribute')assert.equal(call.args[1],expected[0][2]);
    if(method==='refund')assert.ok(Number(receipt.createdAt)>=(mode==='funding-timeout'?link.fundingDeadline:link.fulfillmentDeadline));
  }
  const transfers=[];
  for(const event of (receipt.events?.contractEventsXdr??[]).flat(Infinity)){
    if(!event.contractId()||Buffer.from(event.contractId()).toString('hex')!==paymentToken)continue;
    const body=event.body().v0(),[name,from,to]=body.topics().map(scValToNative);
    if(name==='transfer'&&(from===link.id||to===link.id))transfers.push([from,to,scValToNative(body.data())]);
  }
  assert.deepEqual(transfers,expected);
  assert.deepEqual(row.xlmTransfers,expected.map(([a,b,n])=>[a,b,n.toString()]));
  const fee=receipt.resultXdr.feeCharged().toBigInt();
  assert.equal(String(fee),row.feeStroops);fees[role]+=fee;
  console.log('PASS',label,row.hash);
}
const finalOrder=await readOrder(link);
assert.equal(finalOrder.status,mode==='settlement'?'Settled':'Refundable');
assert.equal(finalOrder.funded,mode==='funding-timeout'?6n*M:10n*M);
assert.equal(finalOrder.refunded,mode==='settlement'?0n:finalOrder.funded);
const movement=mode==='settlement'?{organizer:-4n*M,supplier:10n*M,second:-6n*M}:{organizer:0n,supplier:0n,second:0n};
for(const role of Object.keys(fees)){
  assert.equal(String(fees[role]),summary.feesStroops[role]);
  assert.equal(String(movement[role]),summary.paymentDeltaStroops[role]);
  assert.equal(BigInt(summary.final[role]),BigInt(summary.initial[role])+movement[role]-fees[role]);
}
console.log('PASS live order state and journal balance arithmetic');
console.log(spec.length+' signed contract receipts independently verified. Initial/final balances are run observations; arithmetic uses live charged fees and token events.');
