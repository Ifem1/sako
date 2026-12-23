import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {Keypair, Networks, StrKey} from '@stellar/stellar-sdk';
import {mountProtected,approvalSummary,settlementSnapshot} from '../protected-ui.mjs';
import {MAX_FRAGMENT,hashManifest,parseProtectedFragment,protectedFragment,validateDraft,token} from '../protected-network.mjs';

const HTML=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
const owner=Keypair.fromRawEd25519Seed(Buffer.alloc(32,42)).publicKey();
const supplier=Keypair.fromRawEd25519Seed(Buffer.alloc(32,43)).publicKey();
const buyer=Keypair.fromRawEd25519Seed(Buffer.alloc(32,44)).publicKey();
const id=StrKey.encodeContract(Buffer.alloc(32,45));
const manifest={version:2,title:'December trip',items:['Rooms × 2','Pickup'],share:'2.5'};
const link={id,manifest}, hash=protectedFragment(link), target=50_000_000n;
function base(status='AwaitingAcceptance') {
 return {status,organizer:owner,supplier,token,target,funded:status==='AwaitingAcceptance'?0n:25_000_000n,
  approval_weight:0n,refunded:0n,funding_deadline:19_000_000_000n,fulfillment_deadline:19_000_100_000n};
}
const provider=address=>({isConnected:async()=>({isConnected:true}),getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),requestAccess:async()=>({address})});
async function fixture(t,path='/protected'+hash,options={}) {
 const dom=new JSDOM(HTML,{url:'https://preview.example'+path});
 t.after(()=>dom.window.close());
 const {window:w}=dom;
 const lookup=options.lookup??(async()=>base());
 await mountProtected(w.document,w,{configured:true,lookup,...options});
 const e=name=>w.document.getElementById(name);
 return {w,e,click:name=>e(name).onclick(),submit:name=>e(name).onsubmit({preventDefault(){},currentTarget:e(name)}),text:name=>e(name).textContent};
}

test('V2 manifest is versioned, stable and bound to each displayed item',async()=>{
 assert.deepEqual(parseProtectedFragment(hash),link);
 assert.deepEqual(await hashManifest(manifest),await hashManifest({items:manifest.items,share:'2.5',title:manifest.title,version:2}));
 assert.notDeepEqual(await hashManifest(manifest),await hashManifest({...manifest,items:['Rooms × 3']}));
 assert.throws(()=>parseProtectedFragment('#order=oops'));
 assert.throws(()=>parseProtectedFragment('#order='+'a'.repeat(MAX_FRAGMENT)));
});
test('draft validates long encoded links, exact decimal terms and short deadlines',()=>{
 const data={title:'Group trip',items:'2 rooms\n1 ride',supplier,target:'4.009',share:'1.2',fundingMinutes:'3',fulfillmentMinutes:'1'};
 const draft=validateDraft(new Map(Object.entries(data)),{now:100});
 assert.equal(draft.target,40_090_000n);
 assert.equal(draft.fundingDeadline,280);
 assert.equal(draft.fulfillmentDeadline,340);
 assert.throws(()=>validateDraft(new Map(Object.entries({...data,share:'7'}))),/cannot exceed/);
 const unicode=validateDraft(new Map(Object.entries({...data,title:'旅'.repeat(80),items:'物'.repeat(500)})));
 assert.deepEqual(parseProtectedFragment(protectedFragment({id,manifest:unicode.manifest})).manifest,unicode.manifest);
});
test('guest can inspect real-state UI without connecting a wallet',async t=>{
 const {e,text}=await fixture(t);
 assert.equal(e('viewProtected').hidden,false);
 assert.match(text('v2Stage'),/Awaiting supplier/);
 assert.match(text('viewTerms'),/Rooms × 2/);
 assert.equal(e('contributeProtected').hidden,true);
 assert.equal(e('supplierAccept').hidden,true);
});
test('missing code hash is fail-closed without making a lookup',async t=>{
 let reads=0;
 const {e}=await fixture(t,'/protected'+hash,{configured:false,lookup:async()=>{reads++;return base();}});
 assert.equal(reads,0);
 assert.equal(e('protectedConfig').hidden,false);
 assert.equal(e('viewProtected').hidden,true);
});
test('only connected supplier sees accept; buyer sees contribution after transition',async t=>{
 let status='AwaitingAcceptance';
 let acceptCalled;
 const s=await fixture(t,'/supplier'+hash,{lookup:async()=>base(status),provider:provider(supplier),participation:async()=>({paid:0n,approved:false}),
   submit:async(_signer,current,action,payload,options)=>{
     acceptCalled={current,action,payload};
     await options.onPending('1'.repeat(64),Math.floor(Date.now()/1000)+30);
     status='Collecting';return {status:'SUCCESS',txHash:'1'.repeat(64)};
   }});
 await s.click('protectedConnect');
 assert.equal(s.e('supplierAccept').hidden,false);
 assert.equal(s.e('contributeProtected').hidden,true);
 await s.click('supplierAccept');
 assert.deepEqual(acceptCalled,{current:link,action:'accept',payload:undefined});
 assert.equal(s.e('protectedPending').hidden,true);
 assert.match(s.text('v2Stage'),/Collecting/);
 assert.match(s.e('protectedReceipt').href,/\/testnet\/tx\/1{64}$/);
 const b=await fixture(t,'/protected'+hash,{lookup:async()=>base(status),provider:provider(buyer),participation:async()=>({paid:5_000_000n,approved:false})});
 await b.click('protectedConnect');
 assert.equal(b.e('supplierAccept').hidden,true);
 assert.equal(b.e('contributeProtected').hidden,false);
 assert.match(b.text('protectedPersonal'),/0.5 \/ 2.5 test XLM · 2 left/);
});
test('fully-funded order is still held; approval requires a deliberate check and contributor identity',async t=>{
 let stage='Funded',sent=0;
 const {e,click,text}=await fixture(t,'/protected'+hash,{provider:provider(buyer),
   lookup:async()=>({...base(stage),funded:target,...(stage==='Fulfilled'?{fulfillment_hash:Uint8Array.from({length:32},()=>1)}:{})}),
   participation:async()=>({paid:30_000_000n,approved:stage==='Settled'}),
   submit:async(_signer,_current,action,_payload,options)=>{
     assert.equal(action,'approve');sent++;await options.onPending('2'.repeat(64),Math.floor(Date.now()/1000)+30);stage='Settled';return {status:'SUCCESS',txHash:'2'.repeat(64)};
   }});
 await click('protectedConnect');
 assert.match(text('protectedPhase'),/still held/);
 assert.equal(e('approvalProtected').hidden,true);
 stage='Fulfilled';await click('refreshProtected');
 assert.equal(e('approvalProtected').hidden,false);
 await click('approveProtected');assert.equal(sent,0);
 e('approvalAck').checked=true;e('approvalAck').onchange();
 await click('approveProtected');assert.equal(sent,1);
 assert.match(text('v2Stage'),/Paid to supplier/);
});
test('unknown archived contribution disables claims and has no misleading amount',async t=>{
 let unknown=true;
 const {w,e,click,text}=await fixture(t,'/protected'+hash,{provider:provider(buyer),lookup:async()=>base('Refundable'),
  participation:async()=>{if(unknown)throw Error('archive');return {paid:12_345_678n,approved:false};},
  submit:async(_wallet,_link,action,value,options)=>{
    assert.equal(action,'refund');assert.equal(value,12_345_678n);
    await options.onPending('3'.repeat(64),Math.floor(Date.now()/1000)+30);throw Error('Submission outcome unknown.');
  }});
 await click('protectedConnect');
 assert.equal(e('refundProtected').hidden,true);
 assert.match(text('protectedPersonal'),/couldn’t be verified/);
 unknown=false;await click('refreshProtected');
 assert.match(text('protectedRefundAmount'),/1.2345678 test XLM/);
 await click('claimProtected');
 assert.equal(e('protectedPending').hidden,false);
 assert.equal(e('refundProtected').hidden,true);
 assert.equal(JSON.parse(w.localStorage.getItem('sako.testnet.protected.pending')).hash,'3'.repeat(64));
});

for (const version of [2,3]) test('V'+version+' storage recovery is a separate explicit action; a guest view never restores',async t=>{
 let quoted=0,signed=0, financial=0;
 const plan={kind:'archive-restore',network:'Stellar Testnet',orderId:id,source:buyer,
  entries:['order instance'],feeStroops:'123000',expiresAt:Math.floor(Date.now()/1000)+60};
 const testHash=version===2?hash:protectedFragment({id,manifest:{...manifest,version:3,asset:'USDC'}});
 const f=await fixture(t,'/protected'+testHash,{provider:provider(buyer),enabledUsdc:true,lookup:async()=>{throw Error('Public read is not available');},
  quoteStorage:async params=>{quoted++;assert.deepEqual(params,{orderId:id,source:buyer,participant:undefined,version});return plan;},
  restoreStorage:async (reviewed,opts)=>{
   assert.equal(reviewed,plan);
   assert.equal(await opts.authorize(plan),true);
   signed++; await opts.onPending('3'.repeat(64),plan.expiresAt);return {status:'SUCCESS',txHash:'3'.repeat(64)};
  },submit:async()=>{financial++;}});
 assert.equal(quoted,0);assert.equal(signed,0);
 assert.equal(f.e('storageRecovery').hidden,false);
 assert.equal(f.e('viewProtected').hidden,true);
 await f.click('quoteRestore');
 assert.equal(quoted,1);assert.equal(signed,0);
 assert.match(f.text('restoreTerms'),/0.0123 test XLM/);
 await f.click('cancelRestore'); await f.click('confirmRestore');
 assert.equal(signed,0);assert.equal(f.e('restoreReview').hidden,true);
 await f.click('quoteRestore'); await f.click('confirmRestore');
 assert.equal(signed,1);assert.equal(financial,0);
 assert.equal(f.e('protectedPending').hidden,true);
 assert.match(f.e('protectedReceipt').href,/\/testnet\/tx\/3{64}$/);
});

test('disconnect removes permission to act and retains guest inspection',async t=>{
 const {e,click,text}=await fixture(t,'/supplier'+hash,{provider:provider(supplier),
   lookup:async()=>base('AwaitingAcceptance'),participation:async()=>({paid:0n,approved:false})});
 await click('protectedConnect');
 assert.equal(e('protectedDisconnect').hidden,false);
 assert.equal(e('supplierAccept').hidden,false);
 await click('protectedDisconnect');
 assert.equal(e('protectedDisconnect').hidden,true);
 assert.equal(e('supplierAccept').hidden,true);
 assert.equal(e('viewProtected').hidden,false);
 assert.match(text('protectedStatus'),/disconnected from Sako/);
});

for(const [version,asset] of [[2,'XLM'],[3,'USDC']])test(`reopening a protected ${asset} order reconciles without signing or broadcasting`,async t=>{
 const currentManifest=version===3?{...manifest,version,asset}:manifest;
 const dom=new JSDOM(HTML,{url:'https://preview.example/protected'+protectedFragment({id,manifest:currentManifest})});
 t.after(()=>dom.window.close());
 const w=dom.window, e=name=>w.document.getElementById(name), key='sako.testnet.protected.pending';
 const ref='b'.repeat(64), time=Math.floor(Date.now()/1000);
 const original={hash:ref,started:time-20,expires:time+60,action:'contribute',orderId:id,manifest:currentManifest};
 w.localStorage.setItem(key,JSON.stringify(original));
 let reads=0;
 await mountProtected(w.document,w,{
  configured:true,enabledUsdc:true,lookup:async()=>base('Collecting'),
  provider:new Proxy({},{get(){assert.fail('reconciliation must not connect a signing provider');}}),
  submit:async()=>assert.fail('reconciliation must not submit'),
  receiptLookup:async hash=>{
   assert.equal(hash,ref);
   switch(++reads){
    case 1:throw Error('Stellar RPC unavailable');
    case 2:return {status:'SUCCESS',txHash:'c'.repeat(64)};
    case 3:return {status:'NOT_FOUND',txHash:ref,latestLedgerCloseTime:time,oldestLedgerCloseTime:time-100};
    default:return {status:'FAILED',txHash:ref};
   }
  }
 });
 assert.equal(reads,0,'do not read or retry automatically at load');
 assert.equal(e('protectedPending').hidden,false);
 for(const message of [/RPC unavailable/,/Nothing was resent/,/has not confirmed/]){
  await e('checkProtectedPending').onclick();
  assert.match(e('protectedStatus').textContent,message);
  assert.deepEqual(JSON.parse(w.localStorage.getItem(key)),original);
 }
 await e('checkProtectedPending').onclick();
 assert.match(e('protectedStatus').textContent,/recorded a failed transaction/);
 assert.equal(w.localStorage.getItem(key),null);
 assert.equal(e('protectedPending').hidden,true);
});


test('display uses exact strict majority in seven-decimal units, including odd targets',()=>{
 const even=approvalSummary(10_000_000n,5_000_000n,5_000_000n);
 assert.equal(even.threshold,5_000_001n);
 assert.equal(even.remaining,1n);
 assert.equal(even.dominant,false);
 assert.equal(even.percent,'50%');
 const odd=approvalSummary(11n,5n,5n,1n);
 assert.equal(odd.threshold,6n);assert.equal(odd.remaining,1n);
 assert.equal(odd.dominant,true);assert.equal(odd.percent,'≈54.54%');
 assert.equal(approvalSummary(100n,60n,60n).remaining,0n);
 assert.equal(approvalSummary(100n,0n,60n).dominant,true);
 assert.throws(()=>approvalSummary(100n,0n,90n,11n));
});

test('supplier sees withheld-approval risk before acceptance and buyer sees exact projected voting weight',async t=>{
 const s=await fixture(t,'/supplier'+hash,{provider:provider(supplier),participation:async()=>({paid:0n,approved:false})});
 await s.click('protectedConnect');
 assert.equal(s.e('supplierRisk').hidden,false);
 assert.match(s.text('supplierRisk'),/even if you have already delivered/);
 assert.match(s.text('supplierRisk'),/no independent dispute resolution/);
 assert.equal(s.e('supplierAccept').hidden,false);
 const b=await fixture(t,'/protected'+hash,{provider:provider(buyer),lookup:async()=>base('Collecting'),participation:async()=>({paid:10_000_000n,approved:false})});
 await b.click('protectedConnect');
 assert.match(b.text('approvalThreshold'),/2.5000001 test XLM/);
 assert.match(b.text('personalVotingWeight'),/20%/);
 const input=b.e('contributeProtected').elements.amount;
 input.value='1.5';input.oninput();
 assert.match(b.text('projectedVotingWeight'),/50%/);
 assert.match(b.text('projectedVotingWeight'),/would not meet/);
 input.value='2';input.oninput();
 assert.match(b.text('projectedVotingWeight'),/60%/);
 assert.match(b.text('projectedVotingWeight'),/alone could meet/);
 input.value='3';input.oninput();
 assert.equal(b.text('projectedVotingWeight'),'');
 await b.click('protectedDisconnect');
 assert.equal(b.e('personalVotingWeight').hidden,true);
 assert.equal(b.text('projectedVotingWeight'),'');
});

test('refund help distinguishes guest, verified refundable balance, and completed/no remaining contribution',async t=>{
 let paid=12_000_000n;
 const f=await fixture(t,'/protected'+hash,{provider:provider(buyer),lookup:async()=>base('Refundable'),participation:async()=>({paid,approved:false})});
 assert.match(f.text('refundHelp'),/same wallet/);
 assert.equal(f.e('refundProtected').hidden,true);
 await f.click('protectedConnect');
 assert.match(f.text('refundHelp'),/Claim my refund/);
 assert.match(f.text('protectedRefundAmount'),/1.2 test XLM/);
 paid=0n;await f.click('refreshProtected');
 assert.equal(f.e('refundProtected').hidden,true);
 assert.match(f.text('refundHelp'),/no remaining refundable contribution/);
 const complete=await fixture(t,'/protected'+hash,{lookup:async()=>({...base('Refundable'),refunded:25_000_000n})});
 assert.equal(complete.e('refundProtected').hidden,true);
 assert.match(complete.text('refundHelp'),/No further refund claims remain/);
});


test('settlement summary reconciles recorded principal while funding, held, settled and partially or fully refunded',()=>{
 const sample=[
  ['Collecting',25_000_000n,0n,25_000_000n,0n],
  ['Funded',target,0n,target,0n],
  ['Fulfilled',target,0n,target,0n],
  ['Settled',target,0n,0n,target],
  ['Refundable',target,10_000_000n,40_000_000n,0n],
  ['Refundable',target,target,0n,0n],
 ];
 for(const [status,funded,refunded,held,paid] of sample){
  const order={...base(status),funded,refunded,approval_weight:status==='Settled'?30_000_000n:0n};
  const summary=settlementSnapshot(order,manifest,1000);
  assert.equal(summary.held,held);
  assert.equal(summary.paid,paid);
  assert.equal(summary.refunded,refunded);
  assert.equal(summary.held+summary.paid+summary.refunded,funded);
  assert.equal(summary.threshold,25_000_001n);
  assert.equal(summary.readAt,1000);
 }
 assert.throws(()=>settlementSnapshot({...base('Settled'),funded:target,refunded:1n},manifest,1000),/Inconsistent/);
 const usdc=settlementSnapshot({...base('Funded'),funded:target},{...manifest,version:3,asset:'USDC'},2000);
 assert.equal(usdc.symbol,'USDC');
});

test('public snapshot copy includes dated verified terms, precise UTC deadlines and no buyer secrets',async t=>{
 const f=await fixture(t,'/protected'+hash,{lookup:async()=>({...base('Funded'),funded:target})});
 let text;
 Object.defineProperty(f.w.navigator,'clipboard',{value:{writeText:async v=>{text=v;}}});
 assert.equal(f.text('settlementHeld'),'5 test XLM');
 assert.equal(f.text('settlementPaid'),'0 test XLM');
 assert.equal(f.text('settlementRefunded'),'0 test XLM');
 assert.equal(f.text('settlementRecipient'),supplier);
 assert.match(f.text('settlementFundingDeadline'),/Z$/);
 assert.match(f.text('settlementNext'),/Supplier must declare fulfillment/);
 await f.click('shareSettlementSummary');
 assert.match(text,/read completed \d{4}-\d\d-\d\dT/);
 assert.match(text,/Recorded principal: 5 test XLM held, 0 test XLM paid to supplier, 0 test XLM refunded/);
 assert.match(text,/Approval rule: strictly over half of the target/);
 assert.match(text,/2.5000001 test XLM/);
 assert.match(text,/no automatic refund or independent delivery guarantee/);
 assert.ok(text.includes(new URL('/protected'+hash,f.w.location.origin).href));
 assert.ok(text.includes(supplier));
 assert.ok(!text.includes(buyer));
 assert.equal(f.e('settlementCopyFallback').hidden,true);
});

test('summary clipboard failure exposes exact selectable text, then a failed refresh clears it and disables copy',async t=>{
 let failed=false;
 const f=await fixture(t,'/protected'+hash,{lookup:async()=>{if(failed)throw Error('Stellar unavailable');return base('Collecting');}});
 Object.defineProperty(f.w.navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied');}}});
 await f.click('shareSettlementSummary');
 assert.equal(f.e('settlementCopyFallback').hidden,false);
 assert.match(f.e('settlementShareText').value,/Sako · December trip/);
 assert.equal(f.e('settlementShareText').selectionEnd,f.e('settlementShareText').value.length);
 failed=true;await f.click('refreshProtected');
 assert.equal(f.e('shareSettlementSummary').disabled,true);
 assert.equal(f.e('settlementCopyFallback').hidden,true);
 assert.equal(f.e('settlementShareText').value,'');
 assert.equal(f.e('viewProtected').hidden,true);
});

test('settlement snapshot stays public across buyer/supplier connection changes and clears role copy while participation cannot be verified',async t=>{
 let address=supplier,unknown=false;
 const f=await fixture(t,'/protected'+hash,{
  lookup:async()=>({...base('Funded'),funded:target}),
  provider:{...provider(supplier),requestAccess:async()=>({address})},
  participation:async()=>{if(unknown)throw Error('archived');return {paid:address===buyer?20_000_000n:0n,approved:false};}
 });
 await f.click('protectedConnect');
 assert.match(f.text('settlementNext'),/Your wallet is the named supplier/);
 await f.click('protectedDisconnect');
 assert.match(f.text('settlementNext'),/Connect the relevant wallet/);
 assert.doesNotMatch(f.text('settlementNext'),/Your wallet is the named supplier/);
 address=buyer;unknown=true;
 await f.click('protectedConnect');
 assert.match(f.text('settlementNext'),/participation is not verified/);
 assert.doesNotMatch(f.text('settlementNext'),/Your wallet is the named supplier/);
 assert.equal(f.text('settlementHeld'),'5 test XLM');
});

test('copy cannot reuse an earlier snapshot while a fresh Stellar lookup is outstanding',async t=>{
 let nextRead,reads=0;
 const f=await fixture(t,'/protected'+hash,{lookup:async()=>++reads===1?base('Collecting'):new Promise(resolve=>{nextRead=resolve;})});
 assert.equal(f.e('shareSettlementSummary').disabled,false);
 const loading=f.click('refreshProtected');
 assert.equal(f.e('shareSettlementSummary').disabled,true);
 assert.match(f.text('settlementCheckedAt'),/previous values may be outdated/);
 nextRead({...base('Funded'),funded:target});
 await loading;
 assert.equal(f.e('shareSettlementSummary').disabled,false);
 assert.equal(f.text('settlementHeld'),'5 test XLM');
});

test('V4 selectable policy is bound into review, terms and immutable hash; USDC remains V3',async t=>{
 const f=await fixture(t,'/protected');
 const form=f.e('createProtected');
 Object.assign(form.elements.title,{value:'Policy test'});
 form.elements.items.value='Two rooms';form.elements.supplier.value=supplier;form.elements.target.value='10.0000001';
 form.elements.approvalPolicy.value='1';f.submit('createProtected');
 assert.match(f.text('reviewTerms'),/At least two-thirds/);assert.match(f.text('reviewTerms'),/6.6666668 test XLM/);
 const draft=validateDraft(new f.w.FormData(form),{now:100});
 assert.equal(draft.manifest.version,4);assert.equal(draft.manifest.policy,1);assert.equal(draft.manifest.asset,'XLM');
 assert.notDeepEqual(await hashManifest(draft.manifest),await hashManifest({...draft.manifest,policy:2}));
 f.click('editProtected'); f.e('settlementAsset').value='USDC';f.e('settlementAsset').onchange();
 assert.equal(f.e('approvalPolicyChoice').hidden,true);assert.equal(f.e('approvalPolicy').disabled,true);
 assert.equal(validateDraft(new f.w.FormData(form),{now:100}).manifest.version,3);
});
test('V4 verified policy updates display, summary and wallet weight without misrepresenting majority',async t=>{
 const m={...manifest,version:4,asset:'XLM',policy:2},v4link={id,manifest:m};
 const record={...base('Fulfilled'),funded:target,policy:2,approval_weight:30_000_000n};
 const f=await fixture(t,'/protected'+protectedFragment(v4link),{provider:provider(buyer),lookup:async()=>record,participation:async()=>({paid:30_000_000n,approved:false})});
 assert.match(f.text('approvalRemaining'),/2 test XLM more approval needed \(all contributed value\)/);
 assert.match(f.text('approvalWeightHint'),/entire target/);
 await f.click('protectedConnect');
 assert.match(f.text('personalVotingWeight'),/60%/);assert.match(f.text('personalVotingWeight'),/cannot meet/);
 await f.click('shareSettlementSummary');
 assert.match(f.e('settlementShareText').value,/Unanimity by contributed value/);
 assert.doesNotMatch(f.e('settlementShareText').value,/over half/);
 assert.throws(()=>settlementSnapshot({...record,policy:1},m,Date.now()),/policy does not match/);
});
