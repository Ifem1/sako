// Opt in: Stellar TESTNET only, official Friendbot, fresh disposable wallets.
// Usage: SAKO_TESTNET_WRITE=1 node scripts/protected-testnet.mjs path/to/v2.wasm
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Address, Asset, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, scValToNative, xdr} from '@stellar/stellar-sdk';
import {network, pause, send, server} from '../network.mjs';
assert.equal(process.env.SAKO_TESTNET_WRITE,'1','Explicit Testnet opt-in required.');
assert.equal(network, Networks.TESTNET);
assert.ok(process.argv[2], 'Provide the compiled v2 WASM.');
const wasm = readFileSync(process.argv[2]);
const bytes = value => nativeToScVal(value, {type:'bytes'});
const i128 = value => nativeToScVal(value, {type:'i128'});
const u64 = value => nativeToScVal(BigInt(value), {type:'u64'});
const addr = value => new Address(typeof value === 'string' ? value : value.publicKey()).toScVal();
const digest = value => createHash('sha256').update(value).digest();
const wasmHash = digest(wasm);
const token = Asset.native().contractId(network);
const [organizer,supplier,first,second] = Array.from({length:4}, () => Keypair.random());
const publicActors = Object.fromEntries(Object.entries({organizer,supplier,first,second}).map(([name,key]) => [name,key.publicKey()]));
const calls = [];
function record(label,r,id) {
  calls.push({label,id,hash:r.txHash,ledger:r.ledger,createdAt:r.createdAt,feeCharged:String(r.resultXdr.feeCharged())});
  console.error(label, r.txHash);
  return r;
}
console.error('Funding four disposable Stellar Testnet accounts (no real funds).');
for (const group of [[organizer,supplier],[first,second]]) {
  await Promise.all(group.map(async key => {
    const result = await fetch('https://friendbot.stellar.org/?addr='+key.publicKey(),{signal:AbortSignal.timeout(30000)});
    assert.ok(result.ok,'Stellar Testnet faucet HTTP '+result.status);
  }));
}
if (process.env.SAKO_TESTNET_UPLOAD) {
  const hash=process.env.SAKO_TESTNET_UPLOAD;
  assert.match(hash,/^[a-f0-9]{64}$/);
  const old=await server.getTransaction(hash);
  assert.equal(old.status,'SUCCESS');
  const previous=TransactionBuilder.fromXDR(old.envelopeXdr.toXDR('base64'),network).operations[0].func.wasm();
  assert.deepEqual(digest(previous),wasmHash,'The supplied upload was for different code');
  record('upload',old);
} else {
  record('upload', await send(organizer,Operation.uploadContractWasm({wasm})));
}
async function create(label, target, funding, fulfillment) {
  const manifest={version:2,title:label==='settlement'?'Group trip: protected booking':'Group trip: missed fulfillment',items:['Shared accommodation'],share:null};
  const terms = digest(JSON.stringify([manifest.version,manifest.title,manifest.items,manifest.share]));
  const op = Operation.createCustomContract({address:new Address(organizer.publicKey()),wasmHash,constructorArgs:[
    addr(organizer), addr(supplier), addr(token), i128(target), u64(funding), u64(fulfillment), bytes(terms)
  ]});
  const r = await send(organizer,op);
  const id = Address.fromScVal(r.returnValue).toString();
  record(label+'/create',r,id);
  const entry = await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
  assert.equal(Buffer.from(entry.val.contractData().val().instance().executable().wasmHash()).toString('hex'),wasmHash.toString('hex'));
  return {id, terms, label, funding, fulfillment, target, manifest};
}
async function call(order,label,signer,method,...args) {
  return record(order.label+'/'+label,await send(signer,new Contract(order.id).call(method,...args)),order.id);
}
async function read(id,method,...args) {
  const account = await server.getAccount(organizer.publicKey());
  const tx = new TransactionBuilder(account,{networkPassphrase:network,fee:'10000'})
    .addOperation(new Contract(id).call(method,...args)).setTimeout(30).build();
  const result = await server.simulateTransaction(tx);
  assert.ok(result.result?.retval, 'Read simulation unavailable for '+method);
  return scValToNative(result.result.retval);
}
const shape = state => JSON.parse(JSON.stringify(state,(_,v)=>typeof v === 'bigint' ? String(v) : v instanceof Uint8Array ? Array.from(v) : v));
const now = async () => {
  const timestamp=Number((await server.getLatestLedger()).closeTime);
  assert.ok(Number.isSafeInteger(timestamp) && timestamp>0, "No verified Testnet close time");
  return timestamp;
};
async function awaitClosed(at) {
  const cutoff = Date.now()+240000;
  while (Date.now() < cutoff) {
    const latest = await server.getLatestLedger();
    const close = Number(latest.ledgerCloseTime ?? latest.closeTime);
    if (Number.isFinite(close) && close >= at) return;
    await pause(Number.isFinite(close) ? Math.min(15_000,Math.max(4500,(at-close)*1000)) : 7000);
  }
  throw Error('Testnet did not reach the required expiry.');
}
const unit = 10_000_000n;
const startPaid = await now();
const paid = await create('settlement',10n*unit,startPaid+360,startPaid+720);
await call(paid,'supplier-accepts',supplier,'accept',addr(supplier),bytes(paid.terms));
await call(paid,'first-installment',first,'contribute',addr(first),i128(unit));
await call(paid,'second-installment',first,'contribute',addr(first),i128(3n*unit));
await call(paid,'final-contribution',second,'contribute',addr(second),i128(6n*unit));
const held = await read(paid.id,'order');
assert.equal(held.funded,10n*unit);
assert.equal(held.settled,false);
const heldBalance=await read(token,'balance',addr(paid.id));
assert.equal(heldBalance,10n*unit);
await call(paid,'supplier-declares',supplier,'declare_fulfillment',addr(supplier),bytes(digest('fixture declaration (not delivery evidence)')));
await call(paid,'minority-approval',first,'approve',addr(first));
assert.equal((await read(paid.id,'order')).settled,false);
assert.equal(await read(token,'balance',addr(paid.id)),10n*unit);
const supplierBefore = await read(token,'balance',addr(supplier));
await call(paid,'majority-approval-and-payout',second,'approve',addr(second));
const supplierAfter = await read(token,'balance',addr(supplier));
const paidState=await read(paid.id,'order');
assert.equal(paidState.settled,true);
const paidEscrowBalance=await read(token,'balance',addr(paid.id));
assert.equal(paidEscrowBalance,0n);
assert.equal(supplierAfter-supplierBefore,10n*unit);
const startLate = await now();
const late = await create('fulfillment-timeout',5n*unit,startLate+100,startLate+130);
await call(late,'supplier-accepts',supplier,'accept',addr(supplier),bytes(late.terms));
await call(late,'first-contribution',first,'contribute',addr(first),i128(2n*unit));
await call(late,'final-contribution',second,'contribute',addr(second),i128(3n*unit));
await awaitClosed(late.fulfillment);
const timeoutBefore=await read(late.id,'order');
assert.equal(timeoutBefore.settled,false);
for (const [name,signer,value] of [['first',first,2n*unit],['second',second,3n*unit]]) {
  const receipt=await call(late,name+'-refund',signer,'refund',addr(signer));
  assert.equal(scValToNative(receipt.returnValue),value);
}
const refundState=await read(late.id,'order');
assert.equal(refundState.refunded,5n*unit);
const refundEscrowBalance=await read(token,'balance',addr(late.id));
assert.equal(refundEscrowBalance,0n);
console.log(JSON.stringify({
  network:'Stellar Testnet',wasmSha256:wasmHash.toString('hex'),paymentToken:token,actors:publicActors,calls,
  settled: {id:paid.id, manifest:paid.manifest, held:shape(held), heldEscrowBalance:String(heldBalance),supplierBefore:String(supplierBefore),supplierAfter:String(supplierAfter),paid:shape(paidState), escrowBalance:String(paidEscrowBalance)},
  timedOut:{id:late.id, manifest:late.manifest, held:shape(timeoutBefore), refunded:shape(refundState), escrowBalance:String(refundEscrowBalance)},
},null,2));
