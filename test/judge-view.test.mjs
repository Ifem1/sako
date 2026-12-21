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
