import test from 'node:test';
import assert from 'node:assert/strict';
import {Account,Address,Keypair,Networks,Operation,SorobanDataBuilder,StrKey,TransactionBuilder,nativeToScVal,xdr} from '@stellar/stellar-sdk';
import {USDC_V3_WASM_HASH} from '../protected-assets.mjs';
import {newScopedTestnetWallet} from '../test-wallet.mjs';
import {connectTestnetWallet} from '../wallet.mjs';
import {protectedWasmHash} from '../protected-code.mjs';
import {inspectStorageSimulation,prepareProtectedRestore,simulationNeedsStorageRestore,submitProtectedRestore,transactionNeedsStorageRestore} from '../protected-restore.mjs';

const owner = Keypair.fromRawEd25519Seed(Buffer.alloc(32,1));
const other = Keypair.fromRawEd25519Seed(Buffer.alloc(32,2));
const source = owner.publicKey();
const orderId = StrKey.encodeContract(Buffer.alloc(32,3));
const member = source;
const contract = new Address(orderId).toScAddress();
const key = value => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
  contract,key:value,durability:xdr.ContractDataDurability.persistent(),
}));
const instance = key(xdr.ScVal.scvLedgerKeyContractInstance());
const code = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(protectedWasmHash,'hex')}));
const participant = key(nativeToScVal(['Participant',Address.fromString(member)],{type:['symbol','address']}));
const somebodyElse = key(nativeToScVal(['Participant',Address.fromString(other.publicKey())],{type:['symbol','address']}));
const foreignCode = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.alloc(32,4)}));
const amount = 4_900n;
const fees = 10_000n + amount;
const result = {retval:xdr.ScVal.scvVoid()};
const mk = (ro,rw,fee=0n) => new SorobanDataBuilder().setFootprint(ro,rw).setResourceFee(fee).build();

function integrated({rw=[participant],ro=[code,instance],indices=[0]}={}) {
  const data=mk(ro,rw);
  data.ext(new xdr.SorobanTransactionDataExt(1,new xdr.SorobanResourcesExtV0({archivedSorobanEntries:indices})));
  return {transactionData:new SorobanDataBuilder(data),result};
}
function legacy(manual=[participant], invocation=mk([code,instance,participant],[])) {
  return {transactionData:new SorobanDataBuilder(invocation),
    restorePreamble:{transactionData:new SorobanDataBuilder(mk([],manual,amount)),minResourceFee:String(amount)},result};
}
function fixture({probe=integrated(),quotes=[{transactionData:new SorobanDataBuilder(mk([],[participant],amount)),minResourceFee:String(amount)}],passphrase=Networks.TESTNET,sendFault=false,quoteStatuses=['SUCCESS']}={}) {
  const logs=[];
  const server = {
    async getNetwork(){ return {passphrase}; },
    async getAccount(address){ return new Account(address,'33'); },
    async simulateTransaction(tx){
      logs.push(tx.operations[0].type);
      assert.equal(tx.networkPassphrase,Networks.TESTNET);
      assert.equal(tx.signatures.length,0);
      return tx.operations[0].type==='restoreFootprint' ? quotes.shift() : probe;
    },
    async sendTransaction(tx){
      logs.push('sent');
      if(sendFault) throw new Error('connection lost after send');
      assert.equal(tx.operations.length,1);
      assert.equal(tx.operations[0].type,'restoreFootprint');
      const data=tx.toEnvelope().v1().tx().ext().value();
      assert.equal(data.resources().footprint().readWrite().length,1);
      assert.equal(data.resources().footprint().readWrite()[0].toXDR('hex'),participant.toXDR('hex'));
      assert.equal(BigInt(tx.fee),fees);
      assert.equal(tx.source,source);
      logs.push(tx.hash().toString('hex'));
      return {hash:tx.hash().toString('hex'),status:'PENDING'};
    },
    async getTransaction(hash){return {txHash:hash,status:quoteStatuses.shift()??'NOT_FOUND'};},
  };
  const signer = {publicKey:()=>source,async sign(tx){logs.push('signed');tx.sign(owner);return tx;}};
  const options={rpcServer:server};
  const args={orderId,source,participant:member};
  return {server,signer,options,args,logs};
}
test('verified absence is different from unavailable/missing or archive',()=>{
  const scope={orderId,participant:member};
  assert.deepEqual(inspectStorageSimulation({error:'Ledger entry not found'},scope).kind,'unavailable');
  assert.deepEqual(inspectStorageSimulation({transactionData:new SorobanDataBuilder(mk([instance,code,participant],[])),result},scope),{kind:'not-recorded'});
  assert.deepEqual(inspectStorageSimulation(integrated(),scope),{kind:'archived',entries:['your contribution record']});
  assert.deepEqual(inspectStorageSimulation(legacy(),scope),{kind:'archived',entries:['your contribution record']});
});
test('valid archive list can include known instance/code, but unknown code or unrelated keys fails closed',()=>{
  assert.deepEqual(inspectStorageSimulation(integrated({rw:[code,instance],ro:[],indices:[0,1]}),{orderId}),
    {kind:'archived',entries:['protected contract code','order state']});
  const scope={orderId,participant:member};
  for(const sim of [
    integrated({ro:[foreignCode,instance]}), integrated({rw:[somebodyElse]}),
    integrated({indices:[1]}),integrated({indices:[0,0]}),
    legacy([somebodyElse]),{...integrated(),restorePreamble:legacy([instance]).restorePreamble},
  ]) assert.equal(inspectStorageSimulation(sim,scope).kind,'unavailable');
});
test('quote is read-only, pinned to exact fee/scope/network, and cannot be edited',async()=>{
  const f=fixture();
  const plan=await prepareProtectedRestore(f.args,f.options);
  assert.equal(plan.kind,'archive-restore');
  assert.equal(plan.feeStroops,fees.toString());
  assert.equal(plan.source,source);
  assert.equal(plan.network,'Stellar Testnet');
  assert.match(plan.hash,/^[0-9a-f]{64}$/);
  assert.deepEqual(plan.entries,['your contribution record']);
  assert.deepEqual(f.logs,['invokeHostFunction','restoreFootprint']);
  assert.throws(()=>{plan.feeStroops='0';},TypeError);
  assert.throws(()=>{plan.entries.push('other');},TypeError);
});
test('refuse changed scope, invalid quote fees, or Mainnet before requesting signature',async()=>{
  const data=(rw,fee)=>new SorobanDataBuilder(mk([],rw,fee));
  for(const item of [
    {transactionData:data([participant,somebodyElse],amount),minResourceFee:String(amount)},
    {transactionData:data([participant],amount),minResourceFee:String(amount+1n)},
    {transactionData:data([participant],100_000_000n),minResourceFee:'100000000'},
    {transactionData:data([participant],0n),minResourceFee:'0'},
  ]) {
    const f=fixture({quotes:[item]});
    await assert.rejects(prepareProtectedRestore(f.args,f.options),/storage scope|outside this protected order|recovery fee/);
    assert.ok(!f.logs.includes('sent'));
  }
  const mainnet=fixture({passphrase:Networks.PUBLIC});
  await assert.rejects(prepareProtectedRestore(mainnet.args,mainnet.options),/Testnet/);
  assert.deepEqual(mainnet.logs,[]);
  const f=fixture();
  await assert.rejects(prepareProtectedRestore({...f.args,participant:other.publicKey()},f.options),/your own/);
});
test('requires literal approval once, rejects copied or reused plans without signing',async()=>{
  const f=fixture(), plan=await prepareProtectedRestore(f.args,f.options);
  const consent={...f.options,signer:f.signer,authorize:async()=>true};
  await assert.rejects(submitProtectedRestore({...plan},consent),/fresh/);
  await assert.rejects(submitProtectedRestore(plan,{...consent,authorize:async()=>'yes'}),/not approved/);
  await assert.rejects(submitProtectedRestore(plan,consent),/fresh/);
  assert.deepEqual(f.logs,['invokeHostFunction','restoreFootprint']);
});
test('one approved restoration signs one exact no-payment transaction',async()=>{
  const f=fixture(), plan=await prepareProtectedRestore(f.args,f.options);
  const receipt=await submitProtectedRestore(plan,{...f.options,signer:f.signer,
    authorize:async quoted=>{assert.equal(quoted,plan);return true;},
    onPending:async(hash,expiry)=>{assert.equal(hash,plan.hash);assert.equal(expiry,plan.expiresAt);f.logs.push('pending saved');},
    onFinal:async result=>{assert.equal(result.txHash,plan.hash);f.logs.push('final saved');},
  });
  assert.equal(receipt.status,'SUCCESS');
  assert.deepEqual(f.logs.slice(2),['signed','pending saved','sent',plan.hash,'final saved']);
});
test('refuses altered or unrelated wallet signatures before broadcast',async()=>{
  for(const sign of [
    async tx=>{tx.sign(other);return tx;},
    async()=>new TransactionBuilder(new Account(source,'33'),{networkPassphrase:Networks.TESTNET,fee:'10000'})
      .setTimeout(90).addOperation(Operation.restoreFootprint({})).build(),
  ]) {
    const f=fixture(), plan=await prepareProtectedRestore(f.args,f.options);
    await assert.rejects(submitProtectedRestore(plan,{...f.options,signer:{publicKey:()=>source,sign},authorize:async()=>true}),/did not authorize/);
    assert.ok(!f.logs.includes('sent'));
  }
});
test('unexpected broadcast outcome retains exact hash without automatic retry',async()=>{
  const f=fixture({sendFault:true}), plan=await prepareProtectedRestore(f.args,f.options);
  await assert.rejects(submitProtectedRestore(plan,{...f.options,signer:f.signer,
    onPending:hash=>assert.equal(hash,plan.hash),authorize:async()=>true,
  }),e=>e.transactionHash===plan.hash && /not confirmed/.test(e.message));
  assert.equal(f.logs.filter(x=>x==='sent').length,1);
});


test('ordinary reads and prepared payments can detect automatic restoration even without legacy preamble',()=>{
  assert.equal(simulationNeedsStorageRestore(integrated()),true);
  assert.equal(simulationNeedsStorageRestore(legacy()),true);
  assert.equal(simulationNeedsStorageRestore({transactionData:new SorobanDataBuilder(mk([instance,code],[])),result}),false);
  const tx=new TransactionBuilder(new Account(source,'33'),{networkPassphrase:Networks.TESTNET,fee:'10000'})
    .setTimeout(90).setSorobanData(integrated().transactionData.build())
    .addOperation(Operation.restoreFootprint({})).build();
  assert.equal(transactionNeedsStorageRestore(tx),true);
});

test('concurrent buttons can never consume one authorization plan twice',async()=>{
  const f=fixture(), plan=await prepareProtectedRestore(f.args,f.options);
  let count=0;
  const options={...f.options,signer:f.signer,authorize:async()=>{count++;return true;}};
  const all=await Promise.allSettled([submitProtectedRestore(plan,options),submitProtectedRestore(plan,options)]);
  assert.deepEqual(all.map(x=>x.status),['fulfilled','rejected']);
  assert.equal(count,1);
  assert.equal(f.logs.filter(x=>x==='sent').length,1);
});

test('USDC V3 quote is pinned to V3 code and refuses either version substitution',async()=>{
  const v3=xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(USDC_V3_WASM_HASH,'hex')}));
  const v3Probe=integrated({ro:[v3,instance]});
  const f=fixture({probe:v3Probe});
  assert.equal((await prepareProtectedRestore(f.args,f.options)).kind,'unavailable');
  assert.equal(inspectStorageSimulation(integrated(),{...f.args,version:3}).kind,'unavailable');
  const quoted=await prepareProtectedRestore({...f.args,version:3},f.options);
  assert.equal(quoted.version,3);
  assert.deepEqual(quoted.entries,['your contribution record']);
  assert.deepEqual(f.logs,['invokeHostFunction','invokeHostFunction','restoreFootprint']);
  await assert.rejects(prepareProtectedRestore({...f.args,version:1},f.options),/supported protected order/);
});

test('embedded wallet can sign a scoped V3 storage recovery but refuses a changed intent',async()=>{
  const v3=xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(USDC_V3_WASM_HASH,'hex')}));
  const f=fixture({probe:integrated({ro:[v3,instance]})});
  const reviews=[];
  const local=newScopedTestnetWallet(owner,{funded:async()=>({already:true}),confirm:async info=>{reviews.push(info);return true;}});
  await local.confirmFunding();
  const signer=await connectTestnetWallet(local.provider);
  const plan=await prepareProtectedRestore({...f.args,version:3},f.options);
  local.arm({action:'restore_storage',asset:'USDC',orderId,hash:plan.hash,entries:plan.entries});
  const receipt=await submitProtectedRestore(plan,{...f.options,signer,authorize:()=>true});
  assert.equal(receipt.status,'SUCCESS');
  assert.deepEqual(reviews.map(({action,fee,entries})=>({action,fee,entries})),[
    {action:'restore_storage',fee:fees,entries:['your contribution record']},
  ]);
  assert.equal(f.logs.filter(x=>x==='sent').length,1);

  const changed=fixture({probe:integrated({ro:[v3,instance]})});
  const second=await prepareProtectedRestore({...changed.args,version:3},changed.options);
  local.arm({action:'restore_storage',asset:'USDC',orderId,hash:'00'.repeat(32),entries:second.entries});
  await assert.rejects(submitProtectedRestore(second,{...changed.options,signer,authorize:()=>true}),/declined/);
  assert.ok(!changed.logs.includes('sent'));
  assert.equal(reviews.length,1);
});
