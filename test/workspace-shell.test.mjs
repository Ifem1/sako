import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {Keypair, StrKey} from '@stellar/stellar-sdk';
import {decodeInvite, lookupPublicAccount, mountProtectedDashboard, mountWorkspace, protectedLinks, savedReceipts} from '../workspace-shell.mjs';
import {protectedFragment} from '../protected-network.mjs';

const shell = readFileSync(new URL('../web/workspace.html',import.meta.url),'utf8');
const home = readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const origin='https://sako.test';
const order={id:'CC7ADRNSL5NB3FP7BX5HDRRDX25CX6JTWVSXSBKSN4NM3M33APVSXC32',manifest:{version:2,title:'School supplies',items:['Books'],share:null}};
const address=Keypair.random().publicKey();
const invite=origin+'/protected'+protectedFragment(order);

const make=(route, html=shell)=>new JSDOM(html,{url:origin+route,pretendToBeVisual:true});
const submit=async form=>form.onsubmit({preventDefault(){}});
const store=(win,key,entries)=>win.localStorage.setItem(key,JSON.stringify(entries));

test('orders dashboard shows protected saved invites without a wallet or request',()=>{
 const {window}=make('/orders',home);
 store(window,'sako.testnet.protected.saved',[{id:order.id,fragment:protectedFragment(order)},{id:'wrong',fragment:protectedFragment(order)}]);
 assert.deepEqual(protectedLinks(window),[order]);
 mountProtectedDashboard(window.document,window);
 assert.equal(window.document.querySelector('#protectedDashList a').getAttribute('href'),'/protected'+protectedFragment(order));
 assert.match(window.document.getElementById('protectedDashHint').textContent,/without a wallet/);
 window.close();
});

test('explicit protected dashboard refresh reads verified funding with no wallet',async()=>{
 const {window}=make('/orders',home);
 store(window,'sako.testnet.protected.saved',[{id:order.id,fragment:protectedFragment(order)}]);
 let calls=0;
 mountProtectedDashboard(window.document,window,{orderLookup:async row=>{calls++;assert.equal(row.id,order.id);return {status:'Funded',funded:20000000n,target:20000000n};}});
 await new Promise(resolve=>window.setTimeout(resolve,0));
 assert.equal(calls,0);
 const refresh=window.document.getElementById('protectedDashRefresh');
 assert.equal(refresh.hidden,false);
 await refresh.onclick();
 assert.equal(calls,1);
 assert.match(window.document.querySelector('#protectedDashList .route-meta').textContent,/Fully funded · funds held · 2 \/ 2 test XLM funded/);
 window.close();
});

test('invite route accepts current and canonical Sako URLs but rejects redirects and lookalikes',()=>{
 assert.deepEqual(decodeInvite(invite,origin),{kind:'protected',row:order});
 assert.equal(decodeInvite('https://sako-group-orders.vercel.app/supplier'+protectedFragment(order),origin).row.id,order.id);
 for (const bad of ['javascript:alert(1)','https://sako.test.evil.test/protected'+protectedFragment(order),'https://user:pass@sako.test/protected'+protectedFragment(order),origin+'/protected#order=oops'])
   assert.throws(()=>decodeInvite(bad,origin));
});

test('public Stellar wallet query verifies requested account and formats XDR balance',async()=>{
 let calls=0;
 const accountId=Keypair.fromPublicKey(address).xdrPublicKey();
 const rpc={getLedgerEntries:async key=>{
   calls++;assert.equal(StrKey.encodeEd25519PublicKey(key.account().accountId().ed25519()),address);
   return {latestLedger:123,entries:[{val:{account:()=>({accountId:()=>accountId,balance:()=>10010005000n})}}]};
 }};
 await assert.rejects(lookupPublicAccount('S'.repeat(56),rpc),/valid public Stellar/);
 const result=await lookupPublicAccount(address,rpc);
 assert.equal(result.balance,'1,001.0005');
 assert.equal(calls,1);
 assert.deepEqual(await lookupPublicAccount(address,{getLedgerEntries:async()=>({latestLedger:123,entries:[]})}),{exists:false});
 await assert.rejects(lookupPublicAccount(address,{getLedgerEntries:async()=>({entries:[]})}),/unexpected account response/);
 await assert.rejects(lookupPublicAccount(address,{getLedgerEntries:async()=>{throw Error('Offline');}}),/Could not reach/);
});

test('signed-out wallet view does not auto-query or remember without opt-in',async()=>{
 const {window}=make('/my-wallet');
 let called=0;
 mountWorkspace(window.document,window,{accountLookup:async key=>{called++;assert.equal(key,address);return {exists:false};}});
 assert.equal(called,0);
 const form=window.document.querySelector('form');
 form.querySelector('input').value=address;
 await submit(form);
 assert.equal(called,1);
 assert.match(window.document.querySelector('[role=status]').textContent,/No funded Testnet account/);
 assert.equal(window.localStorage.getItem('sako.workspace.publicAddress'),null);
 window.close();
});

test('refund checker displays only a verified eligible balance and never connects',async()=>{
 const {window}=make('/refunds');
 let status='Refundable',reads=0;
 mountWorkspace(window.document,window,{
  orderLookup:async row=>{assert.equal(row.id,order.id);return {status};},
  participantLookup:async(id,key)=>{reads++;assert.equal(id,order.id);assert.equal(key,address);return {paid:25000000n};},
 });
 const form=window.document.querySelector('form');
 const [link,key]=form.querySelectorAll('input');
 link.value=invite;key.value=address;
 await submit(form);
 assert.match(window.document.querySelector('[role=status]').textContent,/2.5 test XLM available/);
 status='Settled';
 await submit(form);
 assert.match(window.document.querySelector('[role=status]').textContent,/No refund available/);
 assert.equal(reads,1);
 window.close();
});

test('history rejects tampered receipts and settings clears only opted-in public lookup address',()=>{
 const {window}=make('/settings');
 const valid='a'.repeat(64);
 store(window,'sako.testnet.protected.receipts',{[order.id]:{hash:valid,action:'refund'},bad:{hash:'javascript:warning'}});
 assert.deepEqual(savedReceipts(window),[{id:order.id,hash:valid,label:'Refund recorded'}]);
 window.localStorage.setItem('sako.workspace.publicAddress',address);
 window.localStorage.setItem('sako.workspace.rememberPublicAddress','1');
 mountWorkspace(window.document,window);
 const input=window.document.querySelector('input[type=checkbox]');
 assert.equal(input.checked,true);
 input.checked=false; input.onchange();
 assert.equal(window.localStorage.getItem('sako.workspace.publicAddress'),null);
 assert.equal(savedReceipts(window).length,1);
 window.close();
});

test('help and get-started expose useful signed-out actions',()=>{
 const {window: start}=make('/get-started#invite');
 mountWorkspace(start.document,start);
 assert.match(start.document.querySelector('main').textContent,/Got an invite/);
 assert(start.document.querySelector('main a[href="/supplier"]'));
 const {window: help}=make('/help');
 mountWorkspace(help.document,help);
 assert.equal(help.document.querySelectorAll('main details').length,5);
 assert(help.document.querySelector('main a[href="/judge"]'));
 start.close();help.close();
});
