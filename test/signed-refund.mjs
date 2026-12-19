// Deliberate end-to-end test. Only uses a disposable faucet-funded key on
// Stellar Testnet. The test signer exercises the UI handlers, not the wallet popup.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Address, Keypair, Networks, TransactionBuilder} from '@stellar/stellar-sdk';
import {JSDOM} from 'jsdom';
import {mount} from '../live.mjs';
import {contribute, deployOrder, pause} from '../network.mjs';
import {orderFragment, readContribution} from '../order-read.mjs';
import {wasmHash} from '../contract-hash.mjs';
const member = Keypair.random();
const supplier = Keypair.random().publicKey();
const faucet = await fetch('https://friendbot.stellar.org/?addr='+member.publicKey(),{signal:AbortSignal.timeout(22000)});
assert.equal(faucet.ok,true,'Testnet faucet returned '+faucet.status);
const manifest={title:'Group supplies refund check',items:['Notebooks','Pencils']};
const amount=12_345_678n;
const deadline=Math.floor(Date.now()/1000)+38;
const creation=await deployOrder(member,Buffer.from(wasmHash,'hex'),createHash('sha256').update(JSON.stringify(manifest)).digest(),supplier,30_000_000n,deadline);
const id=Address.fromScVal(creation.returnValue).toString();
await contribute(member,id,amount);
assert.equal(await readContribution(id,member.publicKey()),amount);
console.log('Verified persistent contribution before expiry:',String(amount),'stroops');
while(Date.now()/1000<deadline+12) await pause(2400);
const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const {window}=new JSDOM(html,{url:'https://sako.local/'+orderFragment({id,manifest})});
const el=id=>window.document.getElementById(id);
let signatures=0;
const provider={
  isConnected:async()=>({isConnected:true}),
  getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
  requestAccess:async()=>({address:member.publicKey()}),
  async signTransaction(encoded,{networkPassphrase,address}) {
    assert.equal(networkPassphrase,Networks.TESTNET);
    assert.equal(address,member.publicKey());
    const tx=TransactionBuilder.fromXDR(encoded,networkPassphrase);
    tx.sign(member);
    signatures++;
    return {signedTxXdr:tx.toXDR()};
  }
};
try {
  await mount(window.document,window,provider);
  assert.equal(el('myRefund').hidden,false);
  assert.equal(el('claim').hidden,true);
  await el('checkRefund').onclick();
  assert.equal(el('refundAmount').textContent,'You can claim 1.2345678 test XLM.',el('liveStatus').textContent);
  assert.equal(signatures,0);
  await el('claim').onclick();
  assert.match(el('liveStatus').textContent,/^Testnet refund confirmed\.$/,el('liveStatus').textContent);
  assert.equal(signatures,1);
  assert.equal(await readContribution(id,member.publicKey()),0n);
  assert.equal(el('claim').hidden,true);
  const receipt=el('receipt').href;
  await el('checkRefund').onclick();
  assert.match(el('refundAmount').textContent,/No claimable contribution/);
  assert.equal(signatures,1);
  console.log(JSON.stringify({refund:receipt,id,manifest,shownBeforeSigning:'1.2345678 test XLM',remaining:'0',signatures}));
} finally {window.close();}
