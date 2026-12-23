import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {Account, Address, Asset, Contract, Keypair, Networks, Operation, TransactionBuilder, nativeToScVal, StrKey} from '@stellar/stellar-sdk';
import {fundFromOfficialFriendbot,newTemporaryTestnetWallet} from '../test-wallet.mjs';
import {mountProtected} from '../protected-ui.mjs';

const token=Asset.native().contractId(Networks.TESTNET);
const orderId=StrKey.encodeContract(Buffer.alloc(32,55));
const supplier=Keypair.fromRawEd25519Seed(Buffer.alloc(32,56)).publicKey();
const tnet=Networks.TESTNET;
const sc=(n,type)=>nativeToScVal(n,{type});
const addr=a=>new Address(a).toScVal();
const wasmHash='42'.repeat(32);
const digest=new Uint8Array(32).fill(25);
const options=(w,networkPassphrase=tnet)=>({address:w.address,networkPassphrase});
const approveWallet=({confirm=async()=>true,funded=async()=>({already:false})}={})=>newTemporaryTestnetWallet({funded,confirm,wasmHash});
const transaction=(w,operation,networkPassphrase=tnet)=>new TransactionBuilder(new Account(w.address,'1'),{fee:'10000',networkPassphrase}).addOperation(operation).setTimeout(90).build();
const contribution=(w,amount=8n,contract=orderId)=>new Contract(contract).call('contribute',addr(w.address),sc(amount,'i128'));
async function sign(w,op,request=options(w)) {
 return w.provider.signTransaction(transaction(w,op).toXDR(),request);
}
test('temporary testnet wallet requires separate funding, explicit review and one-shot approval',async()=>{
 let funds=0,reviews=0;
 const w=approveWallet({funded:async a=>{assert.ok(StrKey.isValidEd25519PublicKey(a));funds++;return {};},confirm:async info=>{reviews++;assert.equal(info.owner,w.address);assert.equal(info.fee,10000n);assert.equal(info.amount,8n);return true;}});
 assert.deepEqual(Object.keys(w).sort(),['address','arm','confirmFunding','disarm','funded','provider','retire']);
 assert.equal(funds,0);
 assert.throws(()=>w.arm({action:'contribute',orderId,amount:8n}),/Fund this temporary/);
 assert.ok((await sign(w,contribution(w))).error);
 await w.confirmFunding();assert.equal(funds,1);
 const tx=transaction(w,contribution(w));
 w.arm({action:'contribute',orderId,amount:8n});
 const {signedTxXdr}=await w.provider.signTransaction(tx.toXDR(),options(w));
 const signed=TransactionBuilder.fromXDR(signedTxXdr,tnet);
 assert.equal(tx.hash().toString('hex'),signed.hash().toString('hex'));
 assert.equal(signed.signatures.length,1);assert.equal(reviews,1);
 assert.ok((await sign(w,contribution(w))).error);
 w.retire();assert.deepEqual(await w.provider.isConnected(),{isConnected:false});
 assert.ok((await w.provider.requestAccess()).error);
});
test('contribution review labels the reviewed asset while network fees remain XLM',async()=>{
 const reviews=[];
 const w=newTemporaryTestnetWallet({enabledUsdc:true,funded:async()=>({already:true}),
  confirm:async info=>{reviews.push(info);return false;}});
 await w.confirmFunding();
 for(const asset of ['XLM','USDC']){
  w.arm({action:'contribute',orderId,amount:8n,asset});
  assert.ok((await sign(w,contribution(w))).error);
 }
 assert.deepEqual(reviews.map(({label,asset,amount,fee})=>({label,asset,amount,fee})),[
  {label:'Contribute test XLM',asset:'XLM',amount:8n,fee:10000n},
  {label:'Contribute test USDC',asset:'USDC',amount:8n,fee:10000n},
 ]);
 w.retire();
});
test('temporary wallet refuses mainnet, arbitrary operations, changed amount or destination',async()=>{
 let reviews=0;
 const w=approveWallet({confirm:async()=>{reviews++;return true;}});
 await w.confirmFunding();
 const expected={action:'contribute',orderId,amount:8n};
 w.arm(expected);assert.ok((await sign(w,contribution(w),options(w,Networks.PUBLIC))).error);
 w.arm(expected);assert.ok((await sign(w,Operation.payment({destination:supplier,asset:Asset.native(),amount:'1'}))).error);
 w.arm(expected);assert.ok((await sign(w,contribution(w,9n))).error);
 w.arm(expected);assert.ok((await sign(w,contribution(w,8n,token))).error);
 assert.equal(reviews,0);
});
test('cancelling review refuses signature and retirement aborts an in-flight review',async()=>{
 let finish;
 const w=approveWallet({confirm:()=>new Promise(r=>{finish=r;})});
 await w.confirmFunding();
 const expected={action:'contribute',orderId,amount:8n};
 w.arm(expected);const cancel=sign(w,contribution(w));finish(false);assert.ok((await cancel).error);
 w.arm(expected);const close=sign(w,contribution(w));w.retire();finish(true);assert.ok((await close).error);
});
test('temporary wallet signs exactly the verified V2 constructor and term digest',async()=>{
 const w=approveWallet();await w.confirmFunding();
 const expected={action:'create',supplier,target:7n,fundingDeadline:600,fulfillmentDeadline:900,digest};
 const args=[addr(w.address),addr(supplier),addr(token),sc(7n,'i128'),sc(600n,'u64'),sc(900n,'u64'),sc(digest,'bytes')];
 const op=code=>Operation.createCustomContract({address:new Address(w.address),wasmHash:Buffer.from(code,'hex'),constructorArgs:args});
 w.arm(expected);assert.ok((await sign(w,op('11'.repeat(32)))).error);
 w.arm({...expected,target:8n});assert.ok((await sign(w,op(wasmHash))).error);
 w.arm(expected);assert.ok((await sign(w,op(wasmHash))).signedTxXdr);
});
test('faucet sends only the public address to the official Testnet endpoint and only if needed',async()=>{
 let calls=0,reads=0;
 const lookup=async()=>{if(++reads===1)throw Error('Account not found');};
 const fetcher=async(url,opts)=>{
   assert.equal(url,'https://friendbot.stellar.org/?addr='+supplier);
   assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.equal(opts.body,undefined);calls++;
   return {ok:true};
 };
 assert.deepEqual(await fundFromOfficialFriendbot(supplier,{lookup,fetcher}),{already:false});
 assert.deepEqual(await fundFromOfficialFriendbot(supplier,{lookup,fetcher}),{already:true});
 assert.equal(calls,1);
 await assert.rejects(fundFromOfficialFriendbot(supplier,{lookup:async()=>{throw Error('Stellar RPC HTTP 503');},fetcher}),/could not check/);
 assert.equal(calls,1);
});
test('protected UI opt-in, funding, signing confirmation and discard never persist a wallet secret',async t=>{
 const html=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://preview.example/protected'});
 t.after(()=>dom.window.close());
 const w=dom.window,e=id=>w.document.getElementById(id);
 let created=0, funded=0, reviewStarted;
 const canReview=new Promise(r=>reviewStarted=r);
 await mountProtected(w.document,w,{
   configured:true,
   makeTemporaryWallet:({confirm})=>{
     created++;
     return approveWallet({confirm:info=>{reviewStarted();return confirm(info);},funded:async()=>{funded++;return {already:false};}});
   },
   create:async(signer,draft)=>{
     const {hashManifest}=await import('../protected-network.mjs');
     const op=Operation.createCustomContract({address:new Address(signer.publicKey()),wasmHash:Buffer.from(wasmHash,'hex'),
      constructorArgs:[addr(signer.publicKey()),addr(draft.supplier),addr(token),sc(draft.target,'i128'),sc(BigInt(draft.fundingDeadline),'u64'),sc(BigInt(draft.fulfillmentDeadline),'u64'),sc(await hashManifest(draft.manifest),'bytes')],
     });
     // Use the real existing signing adapter; the test deliberately declines before any broadcast.
     await signer.sign(transaction({address:signer.publicKey()},op));
     assert.fail('cancelled review yielded a signature');
   },
 });
 assert.equal(created,0);
 assert.equal(e('createTemporaryWallet').disabled,true);
 await e('createTemporaryWallet').onclick();assert.equal(created,0);
 e('temporaryConsent').checked=true;e('temporaryConsent').onchange();
 await e('createTemporaryWallet').onclick();
 assert.equal(created,1);assert.equal(funded,0);
 assert.ok(StrKey.isValidEd25519PublicKey(e('temporaryAddress').value));
 assert.equal(w.localStorage.length,0);
 await e('fundTemporaryWallet').onclick();assert.equal(funded,1);
 assert.match(e('temporaryFundingState').textContent,/Ready/);
 const form=e('createProtected');
 for(const [k,v] of Object.entries({title:'Trip',items:'1 room',supplier,target:'1',share:'0.5'}))form.elements.namedItem(k).value=v;
 form.onsubmit({preventDefault(){},currentTarget:form});
 const attempt=e('signCreateProtected').onclick();
 await canReview;
 assert.equal(e('temporaryDialog').open,true);
 assert.match(e('temporaryReviewDetails').textContent,/1 test XLM/);
 e('cancelTemporaryReview').onclick();
 await attempt;
 assert.match(e('protectedStatus').textContent,/declined/);
 assert.equal(w.localStorage.length,0);
 const discard=e('discardTemporaryWallet').onclick();
 assert.equal(e('temporaryDialog').open,true);
 e('confirmTemporaryReview').onclick();
 await discard;
 assert.equal(e('temporaryAddress').value,'');
 assert.equal(e('temporaryDetails').hidden,true);
 assert.equal(e('protectedConnect').disabled,false);
});

test('V4 local signing verifies pinned code, immutable policy type, constructor length and digest',async()=>{
 const {V4_WASM_HASH}=await import('../protected-v4-code.mjs');
 const reviews=[];
 const w=approveWallet({confirm:async review=>{reviews.push(review);return true;}});
 await w.confirmFunding();
 const manifest={version:4,asset:'XLM',policy:1};
 const expected={action:'create',manifest,asset:'XLM',supplier,target:7n,fundingDeadline:600,fulfillmentDeadline:900,digest};
 const args=[addr(w.address),addr(supplier),addr(token),sc(7n,'i128'),sc(600n,'u64'),sc(900n,'u64'),sc(digest,'bytes')];
 const op=(code,constructorArgs)=>Operation.createCustomContract({address:new Address(w.address),wasmHash:Buffer.from(code,'hex'),constructorArgs});
 for(const wrong of [op(wasmHash,[...args,sc(1,'u32')]),op(V4_WASM_HASH,args),op(V4_WASM_HASH,[...args,sc(2,'u32')]),op(V4_WASM_HASH,[...args,sc(1,'i32')]),op(V4_WASM_HASH,[...args.slice(0,6),sc(new Uint8Array(32).fill(7),'bytes'),sc(1,'u32')])]){
  w.arm(expected);assert.ok((await sign(w,wrong)).error);
 }
 w.arm(expected);assert.ok((await sign(w,op(V4_WASM_HASH,[...args,sc(1,'u32')]))).signedTxXdr);
 assert.equal(reviews.length,1);assert.equal(reviews[0].policy,1);
});
