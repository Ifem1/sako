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
for (const [field,value] of Object.entries({title:'Classroom supplies',items:'Exercise books\nPencils',supplier:supplier.publicKey(),target:'1',minutes:'20'})) form.elements[field].value=value;
assert.equal(form.checkValidity(),true);
await form.onsubmit({preventDefault(){},currentTarget:form});
assert.match(el('liveStatus').textContent,/^Testnet order confirmed\.$/,el('liveStatus').textContent);
assert.equal(el('active').hidden,false);
assert.match(el('dest').textContent,new RegExp(supplier.publicKey()));
const created=el('receipt').href;
el('amount').value='1';
await el('pay').onclick();
assert.match(el('liveStatus').textContent,/^Testnet contribution confirmed\.$/,el('liveStatus').textContent);
assert.match(el('summary').textContent,/1 of 1 test XLM · Paid to supplier/);
assert.equal(signHistory.length,2);
console.log(JSON.stringify({created,settled:el('receipt').href,contractId:JSON.parse(decodeURIComponent(window.location.hash.slice(7))).id}));
