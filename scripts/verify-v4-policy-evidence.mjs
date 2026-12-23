// Independent read-only verification: compiled WASM, signed envelopes, native
// transfer events, immutable ledger terms and terminal escrow. No wallet needed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Account,Address,Asset,Contract,Networks,StrKey,TransactionBuilder,scValToNative,xdr} from '@stellar/stellar-sdk';
import {server} from '../network.mjs';
const evidence=JSON.parse(readFileSync(process.argv[2],'utf8'));
const pin=createHash('sha256').update(readFileSync(process.argv[3])).digest('hex');
assert.equal(evidence.network,'Stellar Testnet only');assert.equal(evidence.wasmSha256,pin);
const token=Asset.native().contractId(Networks.TESTNET);assert.equal(evidence.token,token);
const {organizer,supplier,a,b}=evidence.actors;
const hex=b=>Buffer.from(b).toString('hex'), tokenId=hex(StrKey.decodeContract(token));
assert.equal(evidence.orders.length,4);
assert.equal(new Set(evidence.calls.map(r=>r.hash)).size,evidence.calls.length);
const rows=new Map(evidence.calls.map(r=>[r.label,r]));let passed=0;
async function check(label) {
 const row=rows.get(label);assert.ok(row,'Missing receipt '+label);
 const r=await server.getTransaction(row.hash);assert.equal(r.status,'SUCCESS');assert.equal(r.txHash,row.hash);
 assert.equal(r.ledger,row.ledger);assert.equal(String(r.resultXdr.feeCharged()),row.feeCharged);
 const tx=TransactionBuilder.fromXDR(r.envelopeXdr.toXDR('base64'),Networks.TESTNET);assert.equal(hex(tx.hash()),row.hash);
 assert.equal(tx.operations.length,1);passed++;return {r,tx,fn:tx.operations[0].func};
}
const upload=await check('upload');assert.equal(createHash('sha256').update(upload.fn.wasm()).digest('hex'),pin);
async function read(id,method,...args){
 const acct=await server.getAccount(organizer);
 const tx=new TransactionBuilder(new Account(organizer,acct.sequenceNumber()),{networkPassphrase:Networks.TESTNET,fee:'10000'})
 .addOperation(new Contract(id).call(method,...args)).setTimeout(30).build();
 const r=await server.simulateTransaction(tx);assert.ok(r.result?.retval);return scValToNative(r.result.retval);
}
const expectedMethods=['accept','first-contribution','second-contribution','declare'];
for(const o of evidence.orders){
 const paid=o.label.startsWith('payout-policy-'),policy=o.manifest.policy,target=BigInt(o.target),first=paid?([target/2n+1n,target-target/3n,target][policy]-1n):4n*10_000_000n;
 assert.equal(o.manifest.version,4);assert.equal(o.manifest.asset,'XLM');assert.ok([0,1,2].includes(policy));
 const t=await check(o.label+'/create');assert.equal(t.tx.source,organizer);assert.equal(t.fn.switch().name,'hostFunctionTypeCreateContractV2');
 const host=t.fn.createContractV2();assert.equal(hex(host.executable().wasmHash()),pin);assert.equal(Address.fromScVal(t.r.returnValue).toString(),o.id);
 const [owner,recipient,asset,amount,funding,fulfillment,terms,actualPolicy]=host.constructorArgs().map(scValToNative);
 assert.equal(owner,organizer);assert.equal(recipient,supplier);assert.equal(asset,token);assert.equal(amount,target);
 assert.equal(funding,BigInt(o.funding));assert.equal(fulfillment,BigInt(o.fulfillment));assert.equal(Number(actualPolicy),policy);
 const manifestHash=createHash('sha256').update(JSON.stringify([4,o.manifest.title,o.manifest.items,o.manifest.share,'XLM',policy])).digest('hex');assert.equal(hex(terms),manifestHash);assert.equal(manifestHash,o.terms);
 const expected={
 accept:[supplier,'accept',[]],
 'first-contribution':[a,'contribute',[[a,o.id,first]]],
 'second-contribution':[b,'contribute',[[b,o.id,target-first]]],
 declare:[supplier,'declare_fulfillment',[]],
 ...(paid?{'below-threshold-approval':[a,'approve',[]],'final-approval-payout':[b,'approve',[[o.id,supplier,target]]]}:
 {'majority-insufficient':[a,'approve',[]],'a-refund':[a,'refund',[[o.id,a,first]]],'b-refund':[b,'refund',[[o.id,b,target-first]]]})
 };
 for(const [label,[signer,method,transfers]] of Object.entries(expected)){
  const {r,tx,fn}=await check(o.label+'/'+label);assert.equal(tx.source,signer);
  const call=fn.invokeContract();assert.equal(Address.fromScAddress(call.contractAddress()).toString(),o.id);
  assert.equal(Buffer.from(call.functionName()).toString('utf8'),method);
  const args=call.args().map(scValToNative);assert.equal(args[0],signer);
  if(method==='accept')assert.equal(hex(args[1]),manifestHash);
  if(method==='refund')assert.ok(BigInt(r.createdAt)>=fulfillment);
  const actual=[];
  for(const event of (r.events?.contractEventsXdr??[]).flat(Infinity)){
    if(!event.contractId()||hex(event.contractId())!==tokenId)continue;
    const body=event.body().v0(),[name,from,to]=body.topics().map(scValToNative);
    if(name==='transfer'&&(from===o.id||to===o.id))actual.push([from,to,scValToNative(body.data())]);
  }
  assert.deepEqual(actual,transfers);
 }
 const entry=await server.getContractData(o.id,xdr.ScVal.scvLedgerKeyContractInstance());
 assert.equal(hex(entry.val.contractData().val().instance().executable().wasmHash()),pin);
 const final=await read(o.id,'order');assert.equal(final.target,target);assert.equal(final.funded,target);assert.equal(Number(final.policy),policy);assert.equal(hex(final.terms_hash),manifestHash);
 assert.equal(final.settled,paid);assert.equal(final.refunded,paid?0n:target);
 assert.equal(await read(token,'balance',new Address(o.id).toScVal()),0n);
 console.log('PASS',o.label,'exact signed policy, all transfers, immutable terminal state, zero escrow');
}
assert.equal(passed,evidence.calls.length);console.log('PASS',passed,'semantic receipt checks across four isolated V4 orders');
