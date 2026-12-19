import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Networks, nativeToScVal, scValToNative} from '@stellar/stellar-sdk';
import {JSDOM} from 'jsdom';
import {mount} from '../live.mjs';
import {SAMPLE, formatXlm, orderFragment, readContribution} from '../order-read.mjs';
const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const address='GBBYVC37OUTN6AHLZXLANNAB732Y6KIZELUE5ACEFX42DFDSJHHNK46G';
const base={
  supplier:address, manifest:createHash('sha256').update(JSON.stringify(SAMPLE.manifest)).digest(),
  paid:false, raised:12_345_678n,target:20_000_000n,deadline:1n,updatedLedger:1,
};
async function setup({order=base, amount=async()=>12_345_678n}={}) {
  const w=new JSDOM(html,{url:'https://example.test/'+orderFragment(SAMPLE)}).window;
  const el=id=>w.document.getElementById(id);
  const counts={connect:0,sign:0,claim:0};
  const provider={
    isConnected:async()=>({isConnected:true}),
    getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
    async requestAccess(){counts.connect++;return {address};},
    async signTransaction(){counts.sign++;throw Error('A quote must not prompt signing');},
  };
  const verify=async (id,wallet) => {assert.equal(id,SAMPLE.id);assert.equal(wallet,address);return amount();};
  const claim=async (wallet,id) => {
    assert.equal(wallet.publicKey(),address);assert.equal(id,SAMPLE.id);
    counts.claim++;return {txHash:'fixture'};
  };
  await mount(w.document,w,provider,async()=>order,verify,claim);
  return {w,el,counts};
}
test('expired order shows an exact fractional refund without signing; claim is separate',async()=>{
  const {w,el,counts}=await setup();
  try {
    assert.equal(el('myRefund').hidden,false);
    assert.equal(el('claim').hidden,true);
    assert.deepEqual(counts,{connect:0,sign:0,claim:0});
    await el('checkRefund').onclick();
    assert.equal(el('refundAmount').textContent,'You can claim 1.2345678 test XLM.');
    assert.equal(el('claim').hidden,false);
    assert.deepEqual(counts,{connect:1,sign:0,claim:0});
    await el('claim').onclick();
    assert.equal(el('claim').hidden,true);
    assert.equal(counts.claim,1);
    assert.match(el('refundAmount').textContent,/1\.2345678 test XLM refunded/);
  } finally {w.close();}
});
test('paid or open orders do not offer a refund',async()=>{
  for (const order of [{...base,paid:true},{...base,deadline:BigInt(Math.floor(Date.now()/1000)+300)}]) {
    const {w,el,counts}=await setup({order});
    try {assert.equal(el('myRefund').hidden,true);assert.equal(el('claim').disabled,true);assert.equal(counts.connect,0);}
    finally {w.close();}
  }
});
test('zero amounts and changed amounts do not ask anyone to sign',async()=>{
  let read=0;
  const {w,el,counts}=await setup({amount:async()=>++read===1?12_345_678n:0n});
  try {
    await el('checkRefund').onclick();
    await el('claim').onclick();
    assert.match(el('refundAmount').textContent,/No claimable contribution/);
    assert.match(el('liveStatus').textContent,/amount changed/);
    assert.equal(el('claim').hidden,true);
    assert.equal(counts.claim,0);
  } finally {w.close();}
});
test('a failed ledger read is not shown as a zero refund',async()=>{
  const {w,el,counts}=await setup({amount:async()=>{throw Error('RPC unavailable');}});
  try {
    await el('checkRefund').onclick();
    assert.equal(el('claim').hidden,true);
    assert.match(el('liveStatus').textContent,/RPC unavailable/);
    assert.doesNotMatch(el('refundAmount').textContent,/No claimable/);
    assert.equal(counts.sign,0);
  } finally {w.close();}
});
test('ledger reader requests only the connected address and preserves seven decimal places',async()=>{
  const rpc={getLedgerEntries:async key=>{
    assert.deepEqual(scValToNative(key.contractData().key()),['Contribution',address]);
    return {entries:[{val:{contractData:()=>({val:()=>nativeToScVal(12_345_678n,{type:'i128'})})}}]};
  }};
  assert.equal(await readContribution(SAMPLE.id,address,rpc),12_345_678n);
  assert.equal(formatXlm(1n),'0.0000001');
  assert.equal(formatXlm(20_000_000n),'2');
  assert.equal(await readContribution(SAMPLE.id,address,{getLedgerEntries:async()=>({entries:[]})}),0n);
});
