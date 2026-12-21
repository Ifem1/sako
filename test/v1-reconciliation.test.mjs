import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {Account, Keypair, Operation, Asset} from '@stellar/stellar-sdk';
import {mount} from '../live.mjs';
import {send} from '../network.mjs';
import {SAMPLE, orderFragment} from '../order-read.mjs';

const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const key=Keypair.random(), destination=Keypair.random().publicKey();
const now=Math.floor(Date.now()/1000);
const hash='a'.repeat(64);

test('immediate transport persists the exact reference before sending and never retries an uncertain broadcast',async()=>{
 const order=[];
 await assert.rejects(send(key,Operation.payment({destination,asset:Asset.native(),amount:'1'}),{
  rpcServer:{getAccount:async()=>new Account(key.publicKey(),'0'),prepareTransaction:async tx=>tx,
   sendTransaction:async()=>{order.push('broadcast');throw Error('Lost network');}},
  onPending:async(h,expiry)=>{assert.match(h,/^[a-f0-9]{64}$/);assert.ok(expiry>now);order.push('stored');}
 }),/did not confirm/);
 assert.deepEqual(order,['stored','broadcast']);
});

test('reopened immediate order only checks a saved reference when asked and keeps unknown outcomes unresolved',async t=>{
 const dom=new JSDOM(html,{url:'https://sako.test/order'+orderFragment(SAMPLE)});
 t.after(()=>dom.window.close());
 const w=dom.window, d=w.document;
 const original={hash,createdAt:now-20,expiresAt:now+60,kind:'contribute',link:SAMPLE};
 w.localStorage.setItem('sako.testnet.v1.pending',JSON.stringify(original));
 let checks=0,walletUse=0;
 const wallet=new Proxy({},{get(){walletUse++;throw Error('unexpected wallet');}});
 const receipt=async h=>{assert.equal(h,hash);checks++;return checks===1?
  {status:'NOT_FOUND',txHash:h,latestLedgerCloseTime:now,oldestLedgerCloseTime:now-100}:
  {status:'FAILED',txHash:h};};
 await mount(d,w,wallet,async()=>{throw Error('Unreachable');},undefined,undefined,receipt);
 assert.equal(checks,0);assert.equal(walletUse,0);
 const button=d.querySelector('[aria-label="Pending immediate order transaction"] button');
 await button.onclick();
 assert.match(d.querySelector('#liveStatus').textContent,/still unknown/);
 assert.deepEqual(JSON.parse(w.localStorage.getItem('sako.testnet.v1.pending')),original);
 await button.onclick();
 assert.equal(w.localStorage.getItem('sako.testnet.v1.pending'),null);
 assert.equal(walletUse,0);
});
