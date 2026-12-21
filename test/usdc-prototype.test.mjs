import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Account,Keypair,Networks,StrKey,scValToNative,xdr} from '@stellar/stellar-sdk';
import {addOfficialUsdcTrustline,createProtected,getVerifiedOrder,hashManifest,submitProtectedAction,validateDraft,validateManifest} from '../protected-network.mjs';
import {readTestnetUsdc,requireTestnetUsdc,USDC_PUBLIC_ENABLED,USDC_ASSET,USDC_TESTNET_SAC,USDC_V3_WASM_HASH} from '../protected-assets.mjs';

const key=Keypair.random(),buyer=key.publicKey(),supplier=Keypair.random().publicKey();
const signer={publicKey:()=>buyer,sign:async tx=>{tx.sign(key);return tx;}};
const id=StrKey.encodeContract(Buffer.alloc(32,61));
const manifest={version:3,asset:'USDC',title:'Trip',items:['Bus'],share:'0.0000001'};
const draft={manifest,supplier,target:10_000_001n,fundingDeadline:600,fulfillmentDeadline:900};
const form=asset=>new Map(Object.entries({asset,title:'Trip',items:'Bus',supplier,target:'1.0000001',share:'0.0000001',fundingMinutes:'10',fulfillmentMinutes:'5'}));
function lineScope({flags=1,balance=17,limit=100,buying=4,selling=2,account=buyer,asset=USDC_ASSET}={}) {
  const v1=new xdr.TrustLineEntryV1({liabilities:new xdr.Liabilities({buying:xdr.Int64.fromString(String(buying)),selling:xdr.Int64.fromString(String(selling))}),ext:new xdr.TrustLineEntryV1Ext(0)});
  const entry=new xdr.TrustLineEntry({accountId:Keypair.fromPublicKey(account).xdrAccountId(),asset:asset.toTrustLineXDRObject(),
    balance:xdr.Int64.fromString(String(balance)),limit:xdr.Int64.fromString(String(limit)),flags,ext:new xdr.TrustLineEntryExt(1,v1)});
  return {async getLedgerEntries(key){
    assert.equal(key.switch().name,'trustline');
    assert.deepEqual(key.trustLine().asset().toXDR(),USDC_ASSET.toTrustLineXDRObject().toXDR());
    return {latestLedger:42,entries:[{val:xdr.LedgerEntryData.trustline(entry)}]};
  }};
}

test('USDC is opt-in and the canonical asset and version are committed in the terms',async()=>{
  assert.equal(typeof USDC_PUBLIC_ENABLED,'boolean');
  assert.equal(USDC_ASSET.contractId(Networks.TESTNET),USDC_TESTNET_SAC);
  assert.throws(()=>validateDraft(form('USDC'),{enabledUsdc:false}),/not enabled/);
  const prepared=validateDraft(form('USDC'),{enabledUsdc:true,now:100});
  assert.equal(prepared.target,10_000_001n);
  assert.deepEqual(prepared.manifest,manifest);
  assert.throws(()=>validateDraft(form('USD'),{enabledUsdc:true}),/not enabled/);
  const legacy={version:2,title:'Trip',items:['Bus'],share:'0.0000001'};
  assert.throws(()=>validateManifest({...legacy,asset:'USDC'}),/unsupported/);
  assert.throws(()=>validateManifest({...manifest,asset:'XLM'}),/unsupported/);
  assert.notDeepEqual(await hashManifest(manifest),await hashManifest(legacy));
  await assert.rejects(getVerifiedOrder({id,manifest},{rpcServer:{},enabledUsdc:false}),/not enabled/);
  assert.throws(()=>createProtected(signer,draft,{rpcServer:{},enabledUsdc:false}),/not enabled/);
});

test('V3 create pins USDC and the separately versioned code even if a caller supplies another hash',async()=>{
 let constructor;
 const rpcServer={
    getAccount:async address=>new Account(address,'99'),
    prepareTransaction:async tx=>{constructor=tx.operations[0].func.createContractV2();return tx;},
    sendTransaction:async tx=>({hash:tx.hash().toString('hex'),status:'PENDING'}),
    getTransaction:async hash=>({status:'SUCCESS',txHash:hash}),
 };
 await createProtected(signer,draft,{rpcServer,enabledUsdc:true,wasmHash:'b'.repeat(64)});
 assert.equal(constructor.executable().wasmHash().toString('hex'),USDC_V3_WASM_HASH);
 assert.equal(scValToNative(constructor.constructorArgs()[2]),USDC_TESTNET_SAC);
 assert.equal(scValToNative(constructor.constructorArgs()[3]),10_000_001n);
});

test('authorized trustline preserves exact available and receive quantities, refuses malformed or unrelated entries',async()=>{
 const rpcServer=lineScope();
 const got=await readTestnetUsdc(buyer,{rpcServer});
 assert.deepEqual(got,{status:'authorized',ledger:42,balance:17n,spendable:15n,receivable:79n});
 await assert.rejects(requireTestnetUsdc(buyer,{rpcServer,spend:16n}),/enough spendable/);
 await assert.rejects(requireTestnetUsdc(buyer,{rpcServer,receive:80n}),/insufficient capacity/);
 await assert.rejects(readTestnetUsdc(buyer,{rpcServer:lineScope({account:supplier})}),/different account/);
 await assert.rejects(requireTestnetUsdc(buyer,{rpcServer:lineScope({flags:2})}),/trustline/);
 let status=await readTestnetUsdc(buyer,{rpcServer:{getLedgerEntries:async()=>({latestLedger:42,entries:[]})}});
 assert.equal(status.status,'missing');
 await assert.rejects(readTestnetUsdc(buyer,{rpcServer:{getLedgerEntries:async()=>{throw Error('RPC unavailable');}}}),/RPC unavailable/);
});

test('V3 refuses to reach payment preparation without trustline and enough capacity',async()=>{
 const order={status:'Collecting',supplier,target:10_000_001n,funded:0n};
 let checked;
 await assert.rejects(submitProtectedAction(signer,{id,manifest},'contribute',1n,{enabledUsdc:true,
   lookup:async()=>order,rpcServer:{},verifyTrustline:async(address,opts)=>{checked={address,spend:opts.spend};throw Error('trustline absent');}}),/trustline absent/);
 assert.deepEqual(checked,{address:buyer,spend:1n});
 await assert.rejects(submitProtectedAction(signer,{id,manifest},'contribute',1n,{enabledUsdc:false,lookup:async()=>{throw Error('must not read');}}),/not enabled/);
});

test('the asset selector is not visible by default and can be reviewed only by an explicit development opt-in',async()=>{
 const {JSDOM}=await import('jsdom');
 const {readFileSync}=await import('node:fs');
 const {mountProtected}=await import('../protected-ui.mjs');
 const html=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
 for(const enabledUsdc of [false,true]){
  const dom=new JSDOM(html,{url:'https://candidate.test/protected'});
  try{
   const {document}=dom.window;
   await mountProtected(document,dom.window,{enabledUsdc});
   const select=document.querySelector('#settlementAsset');
   assert.equal(select.disabled,!enabledUsdc);
   assert.equal(document.querySelector('#settlementAssetChoice').hidden,!enabledUsdc);
   if(enabledUsdc){
    select.value='USDC';
    select.dispatchEvent(new dom.window.Event('change'));
    assert.match(document.querySelector('#groupTargetUnit').textContent,/USDC/);
    assert.match(document.querySelector('#protectedAssetHint').textContent,/trustline.*test XLM/);
   }
  } finally {dom.window.close();}
 }
});

test('a USDC-scoped local approval signs only the pinned USDC constructor and keeps the fee in XLM',async()=>{
 const {newScopedTestnetWallet}=await import('../test-wallet.mjs');
 const {connectTestnetWallet}=await import('../wallet.mjs');
 const exp=Math.floor(Date.now()/1000)+600;
 const localDraft={...draft,fundingDeadline:exp,fulfillmentDeadline:exp+600};
 const digest=await hashManifest(manifest);
 const reviewed=[],sent=[];
 const wallet=newScopedTestnetWallet(key,{enabledUsdc:true,funded:async()=>({already:true}),confirm:async review=>{reviewed.push(review);return true;}});
 await wallet.confirmFunding();
 const localSigner=await connectTestnetWallet(wallet.provider);
 const rpcServer={
    getAccount:async address=>new Account(address,'99'),
    prepareTransaction:async tx=>tx,
    sendTransaction:async tx=>{sent.push(tx);return {hash:tx.hash().toString('hex'),status:'PENDING'};},
    getTransaction:async hash=>({status:'SUCCESS',txHash:hash}),
 };
 const approval={action:'create',asset:'USDC',amount:localDraft.target,digest,...localDraft};
 wallet.arm(approval);
 await assert.rejects(createProtected(localSigner,{...localDraft,manifest:{version:2,title:'Trip',items:['Bus'],share:'0.0000001'}},{rpcServer}),/declined/);
 assert.deepEqual(sent,[]);
 wallet.arm(approval);
 await createProtected(localSigner,localDraft,{enabledUsdc:true,rpcServer});
 assert.equal(reviewed.length,1);
 assert.equal(reviewed[0].asset,'USDC');
 assert.equal(reviewed[0].fee,10_000n);
 assert.equal(reviewed[0].amount,10_000_001n);
 assert.equal(sent[0].signatures.length,1);
});

test('reviewed official trustline uses a single exact classic operation and persists before broadcast',async()=>{
 const {newScopedTestnetWallet}=await import('../test-wallet.mjs');
 const {connectTestnetWallet}=await import('../wallet.mjs');
 const logs=[];
 const wallet=newScopedTestnetWallet(key,{enabledUsdc:true,funded:async()=>({already:true}),confirm:async detail=>{
   assert.equal(detail.action,'usdc_trustline');assert.equal(detail.asset,'USDC');assert.equal(detail.fee,10000n);
   logs.push('review');return true;
 }});
 await wallet.confirmFunding();
 const localSigner=await connectTestnetWallet(wallet.provider);
 const rpcServer={
   getLedgerEntries:async()=>({latestLedger:42,entries:[]}),
   getAccount:async address=>new Account(address,'20'),
   sendTransaction:async tx=>{
     assert.equal(tx.operations.length,1);assert.equal(tx.operations[0].type,'changeTrust');
     assert.ok(tx.operations[0].line.equals(USDC_ASSET));assert.equal(tx.operations[0].limit,'1000000.0000000');
     logs.push('send');return {hash:tx.hash().toString('hex'),status:'PENDING'};
   },
   getTransaction:async hash=>({status:'SUCCESS',txHash:hash}),
 };
 const persist={enabledUsdc:true,rpcServer,onPending:hash=>{assert.match(hash,/^[a-f0-9]{64}$/);logs.push('persist');}};
 await assert.rejects(addOfficialUsdcTrustline(localSigner,{...persist,enabledUsdc:false}),/not enabled/);
 await assert.rejects(addOfficialUsdcTrustline(localSigner,{...persist,onPending:undefined}),/durable pending/);
 wallet.arm({action:'usdc_trustline',asset:'USDC'});
 await addOfficialUsdcTrustline(localSigner,persist);
 assert.deepEqual(logs,['review','persist','send']);
 // Don't replace or extend an existing authorized or restricted trustline.
 await assert.rejects(addOfficialUsdcTrustline(localSigner,{...persist,rpcServer:{...rpcServer,...lineScope({flags:2})}}),/already has/);
});

test('enabled wallet screen makes trustline review separate and keeps a receipt after confirmation',async()=>{
 const {JSDOM}=await import('jsdom');
 const {readFileSync}=await import('node:fs');
 const {mountProtected}=await import('../protected-ui.mjs');
 const html=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://candidate.test/protected'});
 try {
  const {window}=dom,e=id=>window.document.getElementById(id);
  let submitted=false;
  const txHash='a'.repeat(64);
  const provider={isConnected:async()=>({isConnected:true}),getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),requestAccess:async()=>({address:buyer})};
  await mountProtected(window.document,window,{provider,enabledUsdc:true,
   readUsdc:async address=>{assert.equal(address,buyer);return submitted?{status:'authorized',spendable:0n,receivable:10_000_000_000_000n}:{status:'missing'};},
   trustline:async (signer,opts)=>{
    assert.equal(signer.publicKey(),buyer);assert.equal(opts.enabledUsdc,true);
    await opts.onPending(txHash,Date.now()+600);
    assert.match(window.localStorage.getItem('sako.testnet.protected.pending'),new RegExp(txHash));
    assert.equal(e('protectedPending').hidden,false);
    submitted=true;return {status:'SUCCESS',txHash};
   }
  });
  assert.equal(e('addUsdcTrustline').disabled,true);
  await e('checkUsdcTrustline').onclick();
  assert.equal(e('addUsdcTrustline').disabled,false);
  assert.match(e('protectedUsdcBalance').textContent,/no official USDC trustline/);
  const attempt=e('addUsdcTrustline').onclick();
  for(let i=0;i<50&&!e('temporaryDialog').open;i++)await new Promise(resolve=>setTimeout(resolve,2));
  assert.equal(e('temporaryDialog').open,true);
  assert.match(e('temporaryReviewDetails').textContent,/Official Circle Testnet issuer/);
  assert.match(e('temporaryReviewMessage').textContent,/No USDC is moved/);
  assert.equal(submitted,false);
  e('confirmTemporaryReview').click();
  await attempt;
  assert.equal(submitted,true);
  assert.equal(e('protectedPending').hidden,true);
  assert.match(e('protectedStatus').textContent,/trustline confirmed/i);
  assert.match(e('usdcTrustReceipt').href,new RegExp(txHash));
 } finally {dom.window.close();}
});
