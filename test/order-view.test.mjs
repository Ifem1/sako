import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {mount} from '../live.mjs';
import {SAMPLE, orderFragment, readOrder} from '../order-read.mjs';
const html = await fs.readFile(new URL('../web/index.html',import.meta.url),'utf8');
const dummySupplier = 'GBBYVC37OUTN6AHLZXLANNAB732Y6KIZELUE5ACEFX42DFDSJHHNK46G';
const state = {
  asset:'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',
  supplier:dummySupplier, paid:true, raised:10_000_000n, target:10_000_000n,
  deadline:1797677842n, updatedLedger:6330600,
  manifest:createHash('sha256').update(JSON.stringify(SAMPLE.manifest)).digest(),
};
const forbidden = () => { throw new Error('Wallet must not be called by the public view'); };
const provider = new Proxy({}, {get:(target,key) => { if (key === 'then') return undefined; return forbidden; }});
async function open(order,lookup) {
  const w = new JSDOM(html,{url:'https://example.test/' + orderFragment(order)}).window;
  const el = id => w.document.getElementById(id);
  await mount(w.document,w,provider,lookup);
  return {w,el};
}
test('paid public order opens without contacting a wallet', async () => {
  const {w,el} = await open(SAMPLE,async id => {assert.equal(id,SAMPLE.id);return state;});
  try {
    assert.equal(el('active').hidden,false);
    assert.equal(el('connect').hidden,true);
    assert.equal(el('pay').hidden,true);
    assert.equal(el('claim').hidden,true);
    assert.equal(el('samplePayout').hidden,false);
    assert.equal(el('orderName').textContent,'Classroom supplies');
    assert.deepEqual([...el('liveItems').children].map(x=>x.textContent),['Exercise books','Pencils']);
    assert.match(el('summary').textContent,/1 of 1 test XLM · Paid to supplier/);
    assert.match(el('dest').textContent,new RegExp(dummySupplier));
  } finally {w.close();}
});
test('an altered item list is not displayed and never exposes payment controls', async () => {
  const {w,el} = await open({...SAMPLE,manifest:{...SAMPLE.manifest,items:['Unverified item']}},async () => state);
  try {
    assert.equal(el('active').hidden,true);
    assert.match(el('liveStatus').textContent,/do not match/);
  } finally {w.close();}
});
test('an unavailable Stellar read offers retry rather than claiming proof', async () => {
  const {w,el} = await open(SAMPLE,async () => {throw new Error('offline');});
  try {
    assert.equal(el('active').hidden,true);
    assert.equal(el('retryOrder').hidden,false);
    assert.match(el('liveStatus').textContent,/Could not verify/);
  } finally {w.close();}
});
test('live paid sample reads directly from Stellar Testnet', {skip:!process.env.SAKO_TESTNET_READ}, async () => {
  const {w,el} = await open(SAMPLE,readOrder);
  try {
    assert.match(el('summary').textContent,/1 of 1 test XLM · Paid to supplier/);
    assert.match(el('liveStatus').textContent,/Verified on Stellar Testnet/);
    assert.match(el('orderLedger').textContent,/6,330,600/);
  } finally {w.close();}
});

test('a long non-Latin item list can be shared and verified', async () => {
  const order = {...SAMPLE,manifest:{title:'東京旅行',items:['宿泊費'.repeat(166)]}};
  assert.ok(orderFragment(order).length > 4500);
  const manifest = createHash('sha256').update(JSON.stringify(order.manifest)).digest();
  const {w,el} = await open(order,async () => ({...state,manifest}));
  try {
    assert.equal(el('orderName').textContent,'東京旅行');
    assert.equal(el('liveItems').textContent,order.manifest.items[0]);
  } finally {w.close();}
});

test('an open order refreshes on focus and exposes refunds when closed', async () => {
  const initial = {...state,paid:false,raised:5000000n,deadline:BigInt(Math.floor(Date.now()/1000)+3600)};
  let ledger = initial, reads = 0;
  const w = new JSDOM(html,{url:'https://example.test/order' + orderFragment(SAMPLE),pretendToBeVisual:true}).window;
  const el = id => w.document.getElementById(id);
  try {
    await mount(w.document,w,provider,async () => {reads++;return ledger;});
    assert.match(el('summary').textContent,/Collecting/);
    ledger = {...initial,deadline:BigInt(Math.floor(Date.now()/1000)-1)};
    w.dispatchEvent(new w.Event('focus'));
    w.dispatchEvent(new w.Event('focus'));
    for(let i=0;i<50 && el('myRefund').hidden;i++) await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(reads,2);
    assert.match(el('summary').textContent,/Deadline missed/);
    assert.equal(el('pay').hidden,true);
    assert.equal(el('myRefund').hidden,false);
  } finally {w.close();}
});

test('manual refresh shows an external payout and labels last-known data on RPC failure', async () => {
  const collecting = {...state,paid:false,raised:5000000n,deadline:BigInt(Math.floor(Date.now()/1000)+3600)};
  let ledger=collecting;
  const {w,el} = await open(SAMPLE,async () => {
    if (!ledger) throw Error('offline');
    return ledger;
  });
  try {
    ledger = undefined;
    await el('refreshOrder').onclick();
    assert.match(el('orderFreshness').textContent,/Showing the last verified state/);
    assert.match(el('summary').textContent,/Collecting/);
    ledger = state;
    await el('refreshOrder').onclick();
    assert.match(el('orderFreshness').textContent,/Checked against Stellar/);
    assert.match(el('summary').textContent,/Paid to supplier/);
    assert.equal(el('pay').hidden,true);
  } finally {w.close();}
});
