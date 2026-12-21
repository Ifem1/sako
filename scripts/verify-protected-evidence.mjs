// No signing, wallets, or writes. Reads transaction envelopes, pinned payment events,
// and contract code identity independently from the public Stellar Testnet RPC.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Account, Address, Asset, Contract, Networks, StrKey, TransactionBuilder, scValToNative, xdr} from '@stellar/stellar-sdk';
import {server} from '../network.mjs';
const evidence = JSON.parse(readFileSync(process.argv[2] ?? 'evidence/protected-testnet.json','utf8'));
assert.equal(evidence.network,'Stellar Testnet');
const assetFlag=process.argv[3];
assert.ok(assetFlag===undefined||assetFlag==='--official-usdc','Unknown asset verification flag');
const usdc=assetFlag==='--official-usdc';
const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const paymentToken=(usdc?new Asset('USDC',issuer):Asset.native()).contractId(Networks.TESTNET);
assert.equal(evidence.paymentToken,paymentToken);
if(usdc) {
  assert.equal(evidence.assetIssuer,issuer);
  assert.equal(paymentToken,'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA');
  assert.equal(evidence.wasmSha256,'e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4');
}
assert.match(evidence.wasmSha256,/^[a-f0-9]{64}$/);
const M = usdc ? 1_000_000n : 10_000_000n;
const hex = bytes => Buffer.from(bytes).toString('hex');
const ok = [];
let failed = 0;
let unavailable = 0;
const {organizer,supplier,first,second} = evidence.actors;
let verificationAccount;
async function readTokenBalance(id) {
  verificationAccount ??= await server.getAccount(organizer);
  const draft=new TransactionBuilder(new Account(organizer,verificationAccount.sequenceNumber()),{networkPassphrase:Networks.TESTNET,fee:'10000'})
    .addOperation(new Contract(paymentToken).call('balance',new Address(id).toScVal())).setTimeout(30).build();
  const returned=await server.simulateTransaction(draft);
  if(!returned.result?.retval) throw Error('Official Testnet USDC balance read unavailable');
  return scValToNative(returned.result.retval);
}
const paid = evidence.settled.id;
const late = evidence.timedOut.id;
assert.notEqual(paid,late);
const expected = {
  'settlement/supplier-accepts':[paid,supplier,'accept'],
  'settlement/first-installment':[paid,first,'contribute',[[first,paid,M]]],
  'settlement/second-installment':[paid,first,'contribute',[[first,paid,3n*M]]],
  'settlement/final-contribution':[paid,second,'contribute',[[second,paid,6n*M]]],
  'settlement/supplier-declares':[paid,supplier,'declare_fulfillment'],
  'settlement/minority-approval':[paid,first,'approve'],
  'settlement/majority-approval-and-payout':[paid,second,'approve',[[paid,supplier,10n*M]]],
  'fulfillment-timeout/supplier-accepts':[late,supplier,'accept'],
  'fulfillment-timeout/first-contribution':[late,first,'contribute',[[first,late,2n*M]]],
  'fulfillment-timeout/final-contribution':[late,second,'contribute',[[second,late,3n*M]]],
  'fulfillment-timeout/first-refund':[late,first,'refund',[[late,first,2n*M]]],
  'fulfillment-timeout/second-refund':[late,second,'refund',[[late,second,3n*M]]],
};
const rows=new Map();
for (const row of evidence.calls) {
  assert.match(row.hash,/^[a-f0-9]{64}$/);
  assert.ok(!rows.has(row.label),'Duplicate evidence label');
  rows.set(row.label,row);
}
assert.equal(new Set(evidence.calls.map(x=>x.hash)).size,rows.size,'Duplicate transaction hash');
const checked=new Map();
function fail(label,err) { failed++; console.log('FAIL',label,err.message); }
function down(label,detail) { unavailable++; console.log('UNAVAILABLE',label,detail); }
async function fetchTx(label) {
  if(!rows.has(label)) { fail(label,Error('No receipt was supplied')); return; }
  const {hash,ledger,createdAt,feeCharged}=rows.get(label);
  let result;
  try { result=await server.getTransaction(hash); }
  catch(e) { down(label,e.message); return; }
  if(result.status==='NOT_FOUND') { down(label,'Receipt not found in Testnet RPC retention window'); return; }
  try {
    assert.equal(result.txHash,hash);
    assert.equal(result.status,'SUCCESS');
    assert.equal(result.ledger,ledger);
    assert.equal(result.createdAt,createdAt);
    if(usdc) assert.equal(String(result.resultXdr.feeCharged()), feeCharged);
    const tx = TransactionBuilder.fromXDR(result.envelopeXdr.toXDR('base64'),Networks.TESTNET);
    assert.equal(hex(tx.hash()), hash);
    assert.equal(tx.operations.length, 1);
    return {result,tx,fn:tx.operations[0].func};
  } catch(e) { fail(label,e); }
}
const upload=await fetchTx('upload');
if(upload) try {
  assert.equal(upload.fn.switch().name,'hostFunctionTypeUploadContractWasm');
  assert.equal(createHash('sha256').update(upload.fn.wasm()).digest('hex'),evidence.wasmSha256);
  ok.push('upload');
} catch(e) {fail('upload',e);}
for (const [label,id,wanted,manifest] of [['settlement',paid,10n*M,evidence.settled.manifest],['fulfillment-timeout',late,5n*M,evidence.timedOut.manifest]]) {
  const t=await fetchTx(label+'/create');
  if(t) try {
    assert.equal(t.tx.source,organizer);
    assert.equal(t.fn.switch().name,'hostFunctionTypeCreateContractV2');
    const host=t.fn.createContractV2();
    assert.equal(hex(host.executable().wasmHash()),evidence.wasmSha256);
    assert.equal(Address.fromScVal(t.result.returnValue).toString(),id);
    const [owner,recipient,asset,target,funding,fulfillment,terms]=host.constructorArgs().map(scValToNative);
    assert.equal(owner,organizer); assert.equal(recipient,supplier); assert.equal(asset,paymentToken); assert.equal(target,wanted);
    assert.ok(funding<fulfillment); assert.equal(terms.length,32);
    if(usdc) {assert.equal(manifest.version,3);assert.equal(manifest.asset,'USDC');}
    const manifestHash=createHash('sha256').update(JSON.stringify(usdc?[manifest.version,manifest.title,manifest.items,manifest.share,manifest.asset]:[manifest.version,manifest.title,manifest.items,manifest.share])).digest();
    assert.equal(hex(terms),hex(manifestHash));
    checked.set(label,{funding,fulfillment,terms});
    ok.push(label+'/create');
  } catch(e) {fail(label+'/create',e);}
  let entry;
  try {entry=await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());}
  catch(e) {down(label+'/current-code',e.message);}
  if(entry) try {
    const instance=entry.val.contractData().val().instance();
    assert.equal(hex(instance.executable().wasmHash()),evidence.wasmSha256);
    if(usdc) {
      const slot=instance.storage()?.find(item=>JSON.stringify(scValToNative(item.key()))==='["Order"]');
      assert.ok(slot,'V3 terminal order data not found in instance storage');
      const order=scValToNative(slot.val());
      assert.equal(order.token,paymentToken);
      assert.equal(order.supplier,supplier);
      assert.equal(order.funded,wanted);
      assert.equal(order.settled,label==='settlement');
      assert.equal(order.refunded,label==='settlement'?0n:wanted);
    }
    ok.push(label+'/current-code');
  } catch(e) {fail(label+'/current-code',e);}
  if(usdc) {
    let balance;
    try {balance=await readTokenBalance(id);}
    catch(e) {down(label+'/current-escrow',e.message);}
    if(balance!==undefined) try {
      assert.equal(balance,0n,'The official USDC escrow does not currently read zero');
      ok.push(label+'/current-escrow');
    } catch(e) {fail(label+'/current-escrow',e);}
  }
}
const paymentTokenId = hex(StrKey.decodeContract(paymentToken));
for (const [label,[id,signer,method,transfers=[]]] of Object.entries(expected)) {
  const t=await fetchTx(label);
  if(!t) continue;
  try {
    assert.equal(t.tx.source,signer);
    const call=t.fn.invokeContract();
    assert.equal(Address.fromScAddress(call.contractAddress()).toString(),id);
    assert.equal(Buffer.from(call.functionName()).toString('utf8'),method);
    const args=call.args().map(scValToNative);
    assert.equal(args[0],signer);
    const terms=checked.get(label.split('/')[0]);
    if(method==='accept' && terms) assert.deepEqual(args[1],terms.terms);
    if(method==='refund' && terms) assert.ok(BigInt(t.result.createdAt)>=terms.fulfillment);
    const actual=[];
    for(const event of (t.result.events?.contractEventsXdr??[]).flat(Infinity)) {
      if(!event.contractId() || hex(event.contractId())!==paymentTokenId) continue;
      const body=event.body().v0(), [name,from,to,assetTag]=body.topics().map(scValToNative);
      if(name==='transfer' && (from===id || to===id)) {
        if(usdc) assert.equal(assetTag,'USDC:'+issuer);
        actual.push([from,to,scValToNative(body.data())]);
      }
    }
    assert.deepEqual(actual,transfers);
    ok.push(label);
  } catch(e) {fail(label,e);}
}
for(const label of ok) console.log('PASS',label);
console.log('Summary:',ok.length,'pass,',failed,'fail,',unavailable,'unavailable');
console.log('Scope: public Testnet transaction records, arguments, code and exact '+(usdc?'official USDC':'native XLM')+' transfer events; supplier declaration is not proof of delivery.');
if(failed || unavailable) process.exitCode=1;
