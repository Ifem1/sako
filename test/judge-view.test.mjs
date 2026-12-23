import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {parseProtectedFragment} from '../protected-network.mjs';
const root = new URL('..',import.meta.url);
const read = name=>readFileSync(new URL(name,root),'utf8');
test('judge links open the exact proven ledger orders and keep simulations separate',()=>{
 const dom=new JSDOM(read('web/judge.html'),{url:'https://example.test/judge'});
 const doc=dom.window.document;
 const cards=[...doc.querySelectorAll('.judge-card')];
 const proof=JSON.parse(read('evidence/protected-testnet.json'));
 assert.equal(cards.length,3);
 assert.match(cards[0].textContent,/simulation/i);
 assert.equal(cards[0].querySelector('a').getAttribute('href'),'/orders#demo');
 for(const [i,k] of [[1,'settled'],[2,'timedOut']]){
   const target=new URL(cards[i].querySelector('.judge-action').href);
   assert.equal(target.pathname,'/protected');
   assert.deepEqual(parseProtectedFragment(target.hash),{id:proof[k].id,manifest:proof[k].manifest});
 }
 assert.ok(JSON.parse(read('vercel.json')).rewrites.some(x=>x.source==='/judge'&&x.destination==='/judge.html'));
 dom.window.close();
});

test('judge USDC proof links match both V3 orders and show hold, payout and refund steps',()=>{
 const dom=new JSDOM(read('web/judge.html'),{url:'https://example.test/judge'});
 const proof=JSON.parse(read('evidence/official-usdc-testnet.json'));
 const section=dom.window.document.querySelector('[aria-labelledby=usdc-proof-heading]');
 const links=[...section.querySelectorAll('a')];
 for (const [index,key] of [[0,'settled'],[3,'timedOut']]) {
   const target=new URL(links[index].href);
   assert.equal(target.origin,'https://example.test');
   assert.equal(target.pathname,'/protected');
   assert.deepEqual(parseProtectedFragment(target.hash),{id:proof[key].id,manifest:proof[key].manifest});
 }
 const receipts=links.filter(link=>link.origin==='https://stellar.expert');
 assert.deepEqual(receipts.map(link=>link.pathname),[
   'settlement/final-contribution','settlement/majority-approval-and-payout',
   'fulfillment-timeout/first-refund','fulfillment-timeout/second-refund',
 ].map(label=>'/explorer/testnet/tx/'+proof.calls.find(row=>row.label===label).hash));
 assert.match(receipts[0].textContent,/no payout yet/i);
 dom.window.close();
});

test('proof-first links map exactly to the submitted hosted USDC demo without replacing historical cases',()=>{
 const dom=new JSDOM(read('web/judge.html'),{url:'https://example.test/judge'});
 const doc=dom.window.document, section=doc.querySelector('.judge-proof-first');
 const proof=JSON.parse(read('evidence/hosted-usdc-browser-2026-12-22.json'));
 const actual=[...section.querySelectorAll('a')].filter(a=>a.origin==='https://stellar.expert').map(a=>a.pathname.split('/').at(-1));
 assert.deepEqual(actual,['payout-majority-contribution','payout-minority-approval','payout-majority-approval','refund-first-claim','refund-second-claim'].map(label=>proof.calls.find(c=>c.label===label).hash));
 assert.deepEqual([...section.querySelectorAll('a')].filter(a=>a.pathname==='/protected').map(a=>parseProtectedFragment(a.hash).id),['Hosted-USDC-payout','Hosted-USDC-refund'].map(k=>proof.orders[k].id));
 assert.ok(section.querySelector('a[href="https://youtu.be/zIXW3R2PKdU"]'));
 assert.ok(section.compareDocumentPosition(doc.querySelector('.judge-grid'))&dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
 dom.window.close();
});

test('separate adversarial evidence links bind confirmed receipts and label unbroadcast probes',()=>{
 const dom=new JSDOM(read('web/judge.html'),{url:'https://example.test/judge'});
 const doc=dom.window.document, section=doc.querySelector('[aria-labelledby=adversarial-heading]');
 const rows=read('evidence/adversarial-testnet-2026-12-23.jsonl').trim().split('\n').map(JSON.parse);
 const labels=['first-exact-half-approval','first-refund','second-refund'];
 assert.deepEqual([...section.querySelectorAll('a')].filter(a=>a.origin==='https://stellar.expert').map(a=>a.pathname.split('/').at(-1)),labels.map(label=>rows.find(r=>r.label===label&&r.kind==='confirmed').hash));
 assert.match(section.textContent,/unsigned RPC preflight/i);
 assert.match(section.textContent,/not broadcast/i);
 assert.match(section.textContent,/not customer adoption/i);
 dom.window.close();
});
