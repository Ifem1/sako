import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {Networks, StrKey} from '@stellar/stellar-sdk';
import {mount} from '../live.mjs';
import {SAMPLE} from '../order-read.mjs';
import {orderUrl, parseXlm, saveOrder, reminder} from '../workspace.mjs';

const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const shared={...SAMPLE,manifest:{title:'December trip',items:['Stay','Transport'],share:500}};
const account='GBBYVC37OUTN6AHLZXLANNAB732Y6KIZELUE5ACEFX42DFDSJHHNK46G';
const until=(days)=>BigInt(Math.floor(Date.now()/1000)+86400*days-20);
const live={
  manifest:createHash('sha256').update(JSON.stringify(shared.manifest)).digest(),
  target:parseXlm('5000'),raised:parseXlm('2100'),paid:false,deadline:until(60),supplier:account,updatedLedger:1234,
};
const provider={
  isConnected:async()=>({isConnected:true}),
  getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
  requestAccess:async()=>({address:account}),
  signTransaction:()=>{throw Error('Read-only feature should never sign');},
};
function room(path) {
  const w=new JSDOM(html,{url:'https://sako.test'+path}).window;
  return {w,el:id=>w.document.getElementById(id)};
}
test('dedicated public order and separate personal progress after connecting',async()=>{
  const {w,el}=room(orderUrl(shared));
  let contribution=parseXlm('50');
  try{
    await mount(w.document,w,provider,async()=>live,async(id,key)=>{
      assert.equal(id,shared.id);assert.equal(key,account);return contribution;
    });
    assert.equal(el('home').hidden,true);
    assert.equal(el('create').hidden,true);
    assert.match(el('summary').textContent,/2,100 of 5,000 test XLM/);
    assert.match(el('personalSummary').textContent,/connect/i);
    await el('viewPersonal').onclick();
    assert.equal(el('personalSummary').textContent,'50 of 500 test XLM · 450 left');
    contribution=parseXlm('175');
    await el('viewPersonal').onclick();
    assert.equal(el('personalSummary').textContent,'175 of 500 test XLM · 325 left');
    await el('saveOrder').onclick();
    assert.match(el('liveStatus').textContent,/Saved in this browser/);
  }finally {w.close();}
});
test('My Orders shows fresh deadline and personal outstanding in the bell with no signature',async()=>{
  const {w,el}=room('/orders');
  try{
    saveOrder(w,shared);
    await mount(w.document,w,provider,async()=>live,async()=>parseXlm('175'));
    assert.equal(el('live').hidden,true);
    assert.equal(el('home').hidden,true);
    assert.match(el('noticeList').textContent,/2,900 test XLM left for the group/);
    await el('dashConnect').onclick();
    assert.match(el('noticeList').textContent,/60 days left · 325 test XLM left on your share/);
    assert.match(el('savedOrders').textContent,/175 of 500 test XLM/);
    assert.equal(el('noticeCount').textContent,'1');
    assert.equal(el('savedOrders').querySelector('a').getAttribute('href'),orderUrl(shared));
  }finally {w.close();}
});
test('demo is labeled and adds 125 to both totals and the notification',async()=>{
  const {w,el}=room('/orders#demo');
  try{
    await mount(w.document,w,provider);
    assert.equal(el('demoWorkspace').hidden,false);
    assert.match(el('tripPersonal').textContent,/^50 of 500/);
    el('tripPay').click();
    assert.match(el('tripPersonal').textContent,/^175 of 500/);
    assert.match(el('tripGroup').textContent,/^2,225 of 5,000/);
    assert.match(el('noticeList').textContent,/60 days left · 325 credits left/);
  }finally {w.close();}
});
test('failure does not invent a balance and expired deposits give a refund update',async()=>{
  const {w,el}=room('/orders');
  try{
    saveOrder(w,shared);
    await mount(w.document,w,provider,async()=>live,async()=>{throw Error('RPC unavailable')});
    await el('dashConnect').onclick();
    assert.match(el('savedOrders').textContent,/Could not verify your contribution/);
    assert.doesNotMatch(el('noticeList').textContent,/500 test XLM left on your share/);
    assert.match(reminder({...live,deadline:until(0)},parseXlm('12.5'),500),/claim 12.5 test XLM/);
    assert.match(reminder({...live,paid:true},null,500),/Goal reached/);
  }finally {w.close();}
});
test('fractional amounts stay exact and invalid or excess decimals fail closed',()=>{
  assert.equal(parseXlm('125.0000001'),1_250_000_001n);
  for(const input of ['1e3','-1','0.00000001','1000000.000001','']) assert.equal(parseXlm(input),0n);
});

test('40 saved orders and 90 duplicate refreshes use a single bounded read batch',async()=>{
  const {w,el}=room('/orders');
  let active=0,peak=0,calls=0;
  try {
    for(let i=0;i<40;i++){
      const key=Buffer.alloc(32);
      key.writeUInt32BE(i,28);
      saveOrder(w,{id:StrKey.encodeContract(key),manifest:shared.manifest});
    }
    const initial=mount(w.document,w,provider,async()=>{
      ++calls; ++active; peak=Math.max(active,peak);
      try{await new Promise(resolve=>setTimeout(resolve,5)); return live;} finally{active--;}
    });
    const queued=Array.from({length:90},()=>el('dashRefresh').onclick());
    await Promise.all([initial,...queued]);
    assert.equal(peak,4);
    assert.equal(calls,40);
    assert.equal(el('savedOrders').children.length,40);
    assert.equal(el('noticeCount').textContent,'40');
  } finally {w.close();}
});
test('copy has a visible fallback when clipboard access is denied',async()=>{
  const {w,el}=room(orderUrl(shared));
  try{
    Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied')}}});
    await mount(w.document,w,provider,async()=>live);
    await el('copy').onclick();
    assert.equal(el('shareFallback').hidden,false);
    assert.equal(el('plainShareUrl').value,'https://sako.test'+orderUrl(shared));
    assert.equal(el('plainShareUrl').selectionEnd,el('plainShareUrl').value.length);
  } finally {w.close();}
});
