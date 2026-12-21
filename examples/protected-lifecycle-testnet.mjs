// Explicit, bounded Stellar Testnet integration. Public journal only; never export keys.
import assert from 'node:assert/strict';
import {mkdir, appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Address, Keypair, Operation, Networks, StrKey, TransactionBuilder, scValToNative, xdr} from '@stellar/stellar-sdk';
import {server, pause} from '../network.mjs';
import {createOrder, createdOrderId, readOrder, readParticipation, submitOrderAction, hashManifest,
  protectedFragment, release, token, verifyInvocation, receiptUrl} from '../sdk/index.mjs';

const [mode,path]=process.argv.slice(2);
if(process.env.SAKO_TESTNET_WRITE!=='1'||!['settlement','funding-timeout','fulfillment-timeout'].includes(mode)||!path)
  throw Error('Set SAKO_TESTNET_WRITE=1 and provide settlement|funding-timeout|fulfillment-timeout plus a new local journal directory.');
assert.equal(release.networkPassphrase,Networks.TESTNET);
await mkdir(path,{mode:0o700});
const journal=join(path,'public-journal.jsonl');
const write=entry=>appendFile(journal,JSON.stringify(entry,(_,v)=>typeof v==='bigint'?v.toString():v)+'\n',{mode:0o600,flush:true});
const accounts={organizer:Keypair.random(),supplier:Keypair.random(),second:Keypair.random()};
const actors=Object.fromEntries(Object.entries(accounts).map(([role,key])=>[role,key.publicKey()]));
const signers=Object.fromEntries(Object.entries(accounts).map(([role,key])=>[role,{
  publicKey:()=>key.publicKey(),async sign(tx){tx.sign(key);return tx;},
}]));
await write({type:'start',network:release.network,mode,actors,contractVersion:'V2',wasmSha256:release.protectedWasmHash,paymentToken:token});
const pending=(label,actor)=>(hash,expiresAt)=>write({type:'pending',label,actor,hash,expiresAt,explorer:receiptUrl(hash)});
const fees=Object.fromEntries(Object.keys(actors).map(k=>[k,0n]));
const balanceKeys=Object.values(actors).map(accountId=>xdr.LedgerKey.account(new xdr.LedgerKeyAccount({accountId:Address.fromString(accountId).toScAddress().accountId()})));
async function balances(){
  const q=await server.getLedgerEntries(...balanceKeys);
  const pairs=q.entries.map(({val})=>[Address.fromScAddress(xdr.ScAddress.scAddressTypeAccount(val.account().accountId())).toString(),val.account().balance().toBigInt()]);
  return Object.fromEntries(Object.entries(actors).map(([role,account])=>{
    const found=pairs.find(([id])=>id===account);assert.ok(found,'Account balance not visible on Testnet: '+role);
    return [role,found[1]];
  }));
}
let link;
const addressHex=Buffer.from(StrKey.decodeContract(token)).toString('hex');
function transferEvents(receipt){
  const events=[];
  for(const event of (receipt.events?.contractEventsXdr??[]).flat(Infinity)){
    if (!event.contractId() || Buffer.from(event.contractId()).toString('hex')!==addressHex) continue;
    const body=event.body().v0();
    const [name,from,to]=body.topics().map(scValToNative);
    if(name==='transfer'&&(from===link.id||to===link.id))events.push([from,to,scValToNative(body.data())]);
  }
  return events;
}
async function verifyTx(label,actor,receipt,method,expectedTransfers){
  assert.equal(receipt.status,'SUCCESS');
  const tx=TransactionBuilder.fromXDR(receipt.envelopeXdr.toXDR('base64'),Networks.TESTNET);
  assert.equal(tx.hash().toString('hex'),receipt.txHash);
  assert.equal(tx.source,actors[actor]); assert.equal(tx.operations.length,1);
  const fee=receipt.resultXdr.feeCharged().toBigInt();
  fees[actor]+=fee;
  if(method){
    const check=await verifyInvocation({hash:receipt.txHash,contractId:link.id,method},{request:async()=>receipt});
    assert.equal(check.verified,true);assert.equal(check.args[0],actors[actor]);
  } else {
    const fn=tx.operations[0].func;
    assert.equal(fn.switch().name,'hostFunctionTypeCreateContractV2');
    const constructor=fn.createContractV2();
    assert.equal(Buffer.from(constructor.executable().wasmHash()).toString('hex'),release.protectedWasmHash);
    const [organizer,supplier,asset,target,funding,fulfillment,terms]=constructor.constructorArgs().map(scValToNative);
    assert.deepEqual([organizer,supplier,asset,target,funding,fulfillment],
      [actors.organizer,actors.supplier,token,draft.target,BigInt(draft.fundingDeadline),BigInt(draft.fulfillmentDeadline)]);
    assert.deepEqual(terms,Buffer.from(await hashManifest(draft.manifest)));
  }
  const transfers=transferEvents(receipt);
  assert.deepEqual(transfers,expectedTransfers.map(([a,b,amount])=>[actors[a]??link.id,actors[b]??link.id,amount]));
  await write({type:'confirmed',label,actor,method:method??'create',hash:receipt.txHash,explorer:receiptUrl(receipt.txHash),
    id:link.id,ledger:receipt.ledger,time:receipt.createdAt,feeStroops:fee,xlmTransfers:transfers});
}
async function state(label,expected,extras={}){
  const order=await readOrder(link);
  assert.equal(order.status,expected);
  for(const [key,value] of Object.entries(extras))assert.equal(order[key],value,key);
  await write({type:'state',label,id:link.id,status:order.status,funded:order.funded,approved:order.approval_weight,refunded:order.refunded,
    settled:order.settled,updatedLedger:order.updatedLedger});
}
async function action(label,actor,method,payload,expectedTransfers=[]){
  const receipt=await submitOrderAction(signers[actor],link,method,payload,{onPending:pending(label,actor)});
  await verifyTx(label,actor,receipt,method,expectedTransfers);
}
async function reject(label,actor,method,payload,match){
  const notExpected=()=>{throw Error('Rejected action unexpectedly reached the signing boundary');};
  await assert.rejects(submitOrderAction({publicKey:()=>actors[actor],sign:notExpected},link,method,payload,{onPending:notExpected}),match);
  await write({type:'rejection',label,actor,method,level:'SDK preflight only; nothing signed/broadcast'});
}
const M=10_000_000n;
const netDelta={organizer:0n,supplier:0n,second:0n};
let draft;
try{
  // One free faucet call, then a single Testnet create-account transaction for two more test roles.
  const faucet=await fetch('https://friendbot.stellar.org/?addr='+actors.organizer,{signal:AbortSignal.timeout(45000)});
  assert.ok(faucet.ok,'Stellar Testnet Friendbot HTTP '+faucet.status);
  const f=await faucet.json();
  await write({type:'faucet',actor:'organizer',hash:f.hash??null});
  const fund=new TransactionBuilder(await server.getAccount(actors.organizer),{fee:'1000',networkPassphrase:Networks.TESTNET})
    .addOperation(Operation.createAccount({destination:actors.supplier,startingBalance:'20'}))
    .addOperation(Operation.createAccount({destination:actors.second,startingBalance:'20'})).setTimeout(90).build();
  fund.sign(accounts.organizer);
  const fundingHash=fund.hash().toString('hex');
  await pending('fund-demo-roles','organizer')(fundingHash,Number(fund.timeBounds.maxTime));
  const resp=await server.sendTransaction(fund);
  assert.equal(resp.hash,fundingHash);
  assert.ok(['PENDING','DUPLICATE'].includes(resp.status),'Testnet account creation was not queued.');
  let confirmed;
  for(let i=0;i<20;i++){
    const r=await server.getTransaction(fundingHash);
    if(r.status==='SUCCESS'||r.status==='FAILED'){confirmed=r;break;}
    await pause(1500);
  }
  assert.equal(confirmed?.status,'SUCCESS','Check saved funding transaction hash; do not retry blindly.');
  await write({type:'funding-confirmed',hash:fundingHash,explorer:receiptUrl(fundingHash),ledger:confirmed.ledger,feeStroops:confirmed.resultXdr.feeCharged().toBigInt()});
  const initial=await balances();
  await write({type:'balances-initial',units:'stroops',values:initial});
  const now=Number((await server.getLatestLedger()).closeTime);
  assert.ok(Number.isSafeInteger(now)&&now>0);
  draft={manifest:{version:2,title:'SDK '+mode+' integration',items:['Testnet SDK lifecycle; no fulfillment claim'],share:null},
    supplier:actors.supplier,target:10n*M,fundingDeadline:now+(mode==='funding-timeout'?150:mode==='fulfillment-timeout'?145:360),
    fulfillmentDeadline:now+(mode==='fulfillment-timeout'?195:720)};
  const receipt=await createOrder(signers.organizer,draft,{onPending:pending('create','organizer')});
  link={id:createdOrderId(receipt),manifest:draft.manifest};
  await write({type:'order',...link,relativeUrl:'/protected'+protectedFragment(link),fundingDeadline:draft.fundingDeadline,fulfillmentDeadline:draft.fulfillmentDeadline});
  await verifyTx('create','organizer',receipt,null,[]);
  await state('initialized','AwaitingAcceptance',{funded:0n});
  await reject('wrong-role-accept','second','accept',undefined,/Only the named supplier/);
  await action('supplier-accepts','supplier','accept');
  await action('first-installment','organizer','contribute',M,[['organizer','order',M]]);
  await action('second-installment','organizer','contribute',3n*M,[['organizer','order',3n*M]]);
  assert.equal((await readParticipation(link.id,actors.organizer)).paid,4n*M);
  const second=mode==='funding-timeout'?2n*M:6n*M;
  await action('second-contributor','second','contribute',second,[['second','order',second]]);
  await state('before terminal action',mode==='funding-timeout'?'Collecting':'Funded',{funded:4n*M+second,settled:false});
  if(mode==='settlement'){
    const held=await balances();
    assert.equal(held.supplier,initial.supplier-fees.supplier,'Full funding must not pay the supplier');
    await write({type:'balances-while-held',units:'stroops',values:held});
    await reject('wrong-role-fulfillment','organizer','declare_fulfillment','Not authorized',/Only the named supplier/);
    await action('supplier-declares','supplier','declare_fulfillment','Testnet integration; no delivery asserted.');
    await action('minority-approves','organizer','approve');
    await state('minority holds','Fulfilled',{approval_weight:4n*M,settled:false});
    await reject('duplicate-approval','organizer','approve',undefined,/cannot approve again/);
    await action('majority-releases','second','approve',undefined,[['order','supplier',10n*M]]);
    await state('done','Settled',{approval_weight:10n*M,settled:true,refunded:0n});
    netDelta.organizer=-4n*M;netDelta.second=-6n*M;netDelta.supplier=10n*M;
  }else{
    const due=mode==='funding-timeout'?draft.fundingDeadline:draft.fulfillmentDeadline;
    if(due===draft.fulfillmentDeadline)await action('supplier-declares-without-approvals','supplier','declare_fulfillment','Testnet demonstration reference.');
    await reject('refund-before-deadline','organizer','refund',4n*M,/not refundable/);
    let actual;
    for(let i=0;i<90;i++){
      actual=Number((await server.getLatestLedger()).closeTime);
      if(actual>=due)break;
      await pause(Math.min(5000,Math.max(2000,(due-actual)*1000)));
    }
    assert.ok(actual>=due,'Deadline did not pass during the bounded Testnet check.');
    await state('claimable','Refundable');
    await action('first-refund','organizer','refund',4n*M,[['order','organizer',4n*M]]);
    await action('second-refund','second','refund',second,[['order','second',second]]);
    await reject('duplicate-refund','organizer','refund',4n*M,/refundable amount changed/);
    await state('done','Refundable',{refunded:4n*M+second,settled:false});
  }
  const final=await balances();
  for(const role of Object.keys(actors))assert.equal(final[role],initial[role]+netDelta[role]-fees[role],role+' balance reconciliation');
  await write({type:'reconciled',mode,id:link.id,feesStroops:fees,paymentDeltaStroops:netDelta,initial,final});
  console.log(JSON.stringify({mode,status:'verified',order:link.id,journal}));
}catch(error){
  await write({type:'stopped',reason:String(error.message).split('\n')[0]});
  console.error(error.message);
  process.exitCode=1;
}
