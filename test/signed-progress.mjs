// Run only deliberately: creates a single order using fresh, faucet-funded
// Stellar Testnet keys. Uses real signatures through a test wallet adapter;
// this exercises the website's handlers, not the extension popup.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {Keypair, Networks,TransactionBuilder} from '@stellar/stellar-sdk';
import {mount} from '../live.mjs';

const wallet=Keypair.random();
const supplier=Keypair.random();
for (const key of [wallet,supplier]) {
  const fund=await fetch('https://friendbot.stellar.org/?addr='+key.publicKey(),{signal:AbortSignal.timeout(20000)});
  if (!fund.ok) throw new Error('Stellar testnet faucet returned '+fund.status);
}
const {window}=new JSDOM(readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),{url:'https://sako.local/#live'});
const doc=window.document;
const el=id=>doc.getElementById(id);
const signHistory=[];
const provider={
  isConnected:async()=>({isConnected:true}),
  getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
  requestAccess:async()=>({address:wallet.publicKey()}),
  async signTransaction(encoded,{networkPassphrase,address}) {
    assert.equal(networkPassphrase,Networks.TESTNET);
    assert.equal(address,wallet.publicKey());
    const tx=TransactionBuilder.fromXDR(encoded,networkPassphrase);
    tx.sign(wallet);
    signHistory.push(tx.hash().toString('hex'));
    return {signedTxXdr:tx.toXDR()};
  }
};

mount(doc,window,provider);
await el('connect').onclick();
assert.match(el('liveStatus').textContent,/testnet wallet connected/i);
const form=el('create');
for (const [field,value] of Object.entries({title:'Group trip progress proof',items:'Accommodation\nTransport',supplier:supplier.publicKey(),target:'5',share:'5',minutes:'20'})) form.elements[field].value=value;
assert.equal(form.checkValidity(),true);
await form.onsubmit({preventDefault(){},currentTarget:form});
assert.match(el('liveStatus').textContent,/^Testnet order confirmed\.$/,el('liveStatus').textContent);
assert.equal(el('active').hidden,false);
assert.match(el('dest').textContent,new RegExp(supplier.publicKey()));
const created=el('receipt').href;
assert.equal(window.location.pathname,'/order');
const installments=[];
for (const [amount,expected] of [['0.5','0.5 of 5'],['1.25','1.75 of 5'],['3.25','5 of 5']]) {
  el('amount').value=amount;
  await el('pay').onclick();
  assert.match(el('liveStatus').textContent,/^Testnet contribution confirmed\.$/,el('liveStatus').textContent);
  assert.ok(el('personalSummary').textContent.startsWith(expected),el('personalSummary').textContent);
  installments.push(el('receipt').href);
}
assert.match(el('summary').textContent,/5 of 5 test XLM · Paid to supplier/);
assert.equal(signHistory.length,4);
const contractId=JSON.parse(decodeURIComponent(window.location.hash.slice(7))).id;
const orderLink=window.location.pathname+window.location.hash;
window.history.pushState(null,'','/orders');
await mount(doc,window,provider);
await el('dashConnect').onclick();
assert.match(el('savedOrders').textContent,/5 of 5 test XLM · share covered/);
assert.match(el('noticeList').textContent,/Goal reached · payout completed/);
console.log(JSON.stringify({created,installments,contractId,orderLink}));
window.close();
