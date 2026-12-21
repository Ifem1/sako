// Opt in: Stellar TESTNET only, official Friendbot, fresh disposable wallets.
// Usage: SAKO_TESTNET_WRITE=1 node scripts/protected-testnet.mjs path/to/v3.wasm /secure/disposable-stellar-testnet-seed
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {appendFileSync, readFileSync, statSync} from 'node:fs';
import {Address, Asset, Contract, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, scValToNative, xdr} from '@stellar/stellar-sdk';
import {network, pause, server} from '../network.mjs';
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
const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const asset=new Asset('USDC',issuer);
const token=asset.contractId(network);
assert.equal(token,'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA');
assert.equal(wasmHash.toString('hex'),'e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4','Expected reproducible V3 WASM');
assert.ok(process.argv[3], 'Supply a private file with an explicit disposable Stellar Testnet key.');
assert.equal(statSync(process.argv[3]).mode & 0o077, 0, 'The disposable key file must be readable only by its owner.');
const first=Keypair.fromSecret(readFileSync(process.argv[3],'utf8').trim());
const [organizer,supplier,second]=Array.from({length:3},()=>Keypair.random());
const horizon=new Horizon.Server('https://horizon-testnet.stellar.org',{timeout:25000});
const holder=await horizon.loadAccount(first.publicKey());
const line=holder.balances.find(x=>x.asset_code==='USDC' && x.asset_issuer===issuer);
const decimalUnits=(value)=>{
  assert.match(value,/^[0-9]+\.[0-9]{7}$/,'Expected a canonical Horizon amount');
  return BigInt(value.replace('.',''));
};
assert.ok(line?.is_authorized && decimalUnits(line.balance)>=150_000_000n, 'Authoritative official Circle Testnet USDC balance at least 15 required before any writes');

const publicActors = Object.fromEntries(Object.entries({organizer,supplier,first,second}).map(([name,key]) => [name,key.publicKey()]));
const calls = [];
const journal=(data)=> {
  if(process.env.SAKO_USDC_JOURNAL) appendFileSync(process.env.SAKO_USDC_JOURNAL,JSON.stringify(data)+'\n',{mode:0o600});
  console.error(data.phase,data.label,data.hash);
};
async function send(key, op,label) {
  const account=await server.getAccount(key.publicKey());
  const draft=new TransactionBuilder(account,{fee:'10000',networkPassphrase:network}).addOperation(op).setTimeout(90).build();
  const tx=await server.prepareTransaction(draft);
  tx.sign(key);
  const hash=tx.hash().toString('hex');
  journal({phase:'prepared',label,hash});
  const submitted=await server.sendTransaction(tx);
  assert.ok(['PENDING','DUPLICATE'].includes(submitted.status),'Not accepted for confirmation: '+submitted.status);
  assert.equal(submitted.hash,hash);
  for(let i=0;i<30;i++){
    const receipt=await server.getTransaction(hash);
    if(receipt.status==='SUCCESS') return receipt;
    if(receipt.status==='FAILED') throw Error('Transaction confirmed failed: '+hash);
    await pause(2000);
  }
  throw Error('Transaction outcome unresolved; verify by hash before manual retry: '+hash);
}

function record(label,r,id) {
  calls.push({label,id,hash:r.txHash,ledger:r.ledger,createdAt:r.createdAt,feeCharged:String(r.resultXdr.feeCharged())});
  journal({phase:'confirmed',...calls.at(-1)});
  return r;
}
async function classic(signer,label,ops) {
  const account=await horizon.loadAccount(signer.publicKey());
  const draft=new TransactionBuilder(account,{networkPassphrase:network,fee:BASE_FEE});
  for (const op of ops) draft.addOperation(op);
  const tx=draft.setTimeout(120).build();
  tx.sign(signer);
  journal({phase:'prepared',label,hash:tx.hash().toString('hex')});
  const r=await horizon.submitTransaction(tx);
  assert.equal(r.successful,true);
  calls.push({label,hash:r.hash,ledger:r.ledger,createdAt:r.created_at,feeCharged:r.fee_charged});
  journal({phase:'confirmed',...calls.at(-1)});
}
await classic(first,'create three disposable Testnet roles',[organizer,supplier,second].map(k=>Operation.createAccount({destination:k.publicKey(),startingBalance:'25'})));
for(const [label,k] of [['supplier',supplier],['second',second]]) {
  await classic(k,label+' USDC trustline',[Operation.changeTrust({asset,limit:'100'})]);
  const b=(await horizon.loadAccount(k.publicKey())).balances.find(x=>x.asset_code==='USDC' && x.asset_issuer===issuer);
  assert.equal(b?.is_authorized,true);
}
await classic(first,'distribute test USDC to second contributor',[Operation.payment({destination:second.publicKey(),asset,amount:'9'})]);
if (process.env.SAKO_TESTNET_UPLOAD) {
  const hash=process.env.SAKO_TESTNET_UPLOAD;
  assert.match(hash,/^[a-f0-9]{64}$/);
  const old=await server.getTransaction(hash);
  assert.equal(old.status,'SUCCESS');
  const previous=TransactionBuilder.fromXDR(old.envelopeXdr.toXDR('base64'),network).operations[0].func.wasm();
  assert.deepEqual(digest(previous),wasmHash,'The supplied upload was for different code');
  record('upload',old);
} else {
  record('upload', await send(organizer,Operation.uploadContractWasm({wasm}),'upload'));
}
async function create(label, target, funding, fulfillment) {
  const manifest={version:2,title:label==='settlement'?'Group trip: protected booking':'Group trip: missed fulfillment',items:['Shared accommodation'],share:null};
  const terms = digest(JSON.stringify([manifest.version,manifest.title,manifest.items,manifest.share]));
  const op = Operation.createCustomContract({address:new Address(organizer.publicKey()),wasmHash,constructorArgs:[
    addr(organizer), addr(supplier), addr(token), i128(target), u64(funding), u64(fulfillment), bytes(terms)
  ]});
  const r = await send(organizer,op,label+'/create');
  const id = Address.fromScVal(r.returnValue).toString();
  record(label+'/create',r,id);
  const entry = await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
  assert.equal(Buffer.from(entry.val.contractData().val().instance().executable().wasmHash()).toString('hex'),wasmHash.toString('hex'));
  return {id, terms, label, funding, fulfillment, target, manifest};
}
async function call(order,label,signer,method,...args) {
  return record(order.label+'/'+label,await send(signer,new Contract(order.id).call(method,...args),order.label+'/'+label),order.id);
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
const actorBalances = async () => Object.fromEntries(await Promise.all([['first',first],['second',second],['supplier',supplier]].map(async ([role,k])=>[role,String(await read(token,'balance',addr(k)))])));
const beforePaid=await actorBalances();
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
const afterPaid=await actorBalances();
assert.deepEqual(Object.fromEntries(Object.entries(afterPaid).map(([role,value])=>[role,String(BigInt(value)-BigInt(beforePaid[role]))])),{first:String(-4n*unit),second:String(-6n*unit),supplier:String(10n*unit)});
const startLate = await now();
const late = await create('fulfillment-timeout',5n*unit,startLate+150,startLate+180);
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
const afterRefund=await actorBalances();
assert.deepEqual(afterRefund,afterPaid,'Each participant recovered the full exact test USDC amount');
console.log(JSON.stringify({
  network:'Stellar Testnet',wasmSha256:wasmHash.toString('hex'),paymentToken:token,assetIssuer:issuer,actors:publicActors,calls,beforePaid,afterPaid,afterRefund,
  settled: {id:paid.id, manifest:paid.manifest, held:shape(held), heldEscrowBalance:String(heldBalance),supplierBefore:String(supplierBefore),supplierAfter:String(supplierAfter),paid:shape(paidState), escrowBalance:String(paidEscrowBalance)},
  timedOut:{id:late.id, manifest:late.manifest, held:shape(timeoutBefore), refunded:shape(refundState), escrowBalance:String(refundEscrowBalance)},
},null,2));
