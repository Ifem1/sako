// Opt-in acceptance test: only fresh, faucet-funded Stellar Testnet wallets.
// Uses the real UI handlers and ledger with a disposable signer adapter.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {Keypair, Networks, TransactionBuilder} from '@stellar/stellar-sdk';
import {mount} from '../live.mjs';
import {readContribution, readOrder} from '../order-read.mjs';
const html = readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
const origin = 'https://sako.test';
const [organizer,friend,vendor] = [Keypair.random(),Keypair.random(),Keypair.random()];
for (const wallet of [organizer,friend,vendor]) {
  const result=await fetch('https://friendbot.stellar.org/?addr='+wallet.publicKey(),{signal:AbortSignal.timeout(25000)});
  assert.ok(result.ok,'Could not fund disposable testnet wallet: '+result.status);
}
function session(path,key) {
  const {window} = new JSDOM(html,{url:origin+path});
  const attempts=[], signed=[];
  let blocked=false;
  const provider={
    isConnected:async()=>({isConnected:true}),
    getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
    requestAccess:async()=>({address:key.publicKey()}),
    async signTransaction(encoded,{networkPassphrase,address}) {
      assert.equal(address,key.publicKey());
      assert.equal(networkPassphrase,Networks.TESTNET);
      attempts.push(address);
      if (blocked) return {error:'Declined by test signer'};
      const tx=TransactionBuilder.fromXDR(encoded,networkPassphrase);
      tx.sign(key);
      signed.push(tx.hash().toString('hex'));
      return {signedTxXdr:tx.toXDR()};
    },
  };
  const el=id=>window.document.getElementById(id);
  return {window,el,attempts,signed,setDeclined:value=>{blocked=value;},open:()=>mount(window.document,window,provider)};
}
const owner=session('/create',organizer);
let member;
try {
  await owner.open();
  assert.equal(owner.el('home').hidden,true);
  const form=owner.el('create');
  for (const [name,value] of Object.entries({title:'Two-person trip check',items:'Hotel\nTrain',supplier:vendor.publicKey(),target:'5',share:'2',minutes:'20'})) form.elements[name].value=value;
  await form.onsubmit({preventDefault(){},currentTarget:form});
  assert.match(owner.el('liveStatus').textContent,/^Testnet order confirmed\.$/);
  const {pathname,hash}=owner.window.location;
  assert.equal(pathname,'/order');
  const body=JSON.parse(decodeURIComponent(hash.slice(7)));
  assert.equal(body.manifest.share,2);
  const creation=owner.el('receipt').href;
  member=session(pathname+hash,friend);
  await member.open();
  assert.match(member.el('summary').textContent,/0 of 5 test XLM/);
  assert.match(member.el('personalSummary').textContent,/connect/i);
  await member.el('viewPersonal').onclick();
  assert.match(member.el('personalSummary').textContent,/^0 of 2 test XLM/);
  assert.equal(member.attempts.length,0,'Progress read must not sign');
  member.setDeclined(true);
  member.el('amount').value='0.75';
  await member.el('pay').onclick();
  assert.match(member.el('liveStatus').textContent,/declined/i);
  assert.equal(await readContribution(body.id,friend.publicKey()),0n);
  member.setDeclined(false);
  const contributions=[];
  for (const [value,expected] of [['0.75','0.75 of 2'],['1.25','2 of 2']]) {
    member.el('amount').value=value;
    const before=member.signed.length;
    await Promise.all(Array.from({length:12},()=>member.el('pay').onclick()));
    assert.equal(member.signed.length,before+1,'A repeat click requested an extra signature');
    assert.match(member.el('liveStatus').textContent,/^Testnet contribution confirmed\.$/);
    assert.ok(member.el('personalSummary').textContent.startsWith(expected),member.el('personalSummary').textContent);
    contributions.push(member.el('receipt').href);
  }
  member.window.history.pushState(null,'','/orders');
  await member.open();
  await member.el('dashConnect').onclick();
  assert.match(member.el('savedOrders').textContent,/2 of 2 test XLM · share covered/);
  assert.equal((await readOrder(body.id)).raised,20_000_000n);
  owner.el('amount').value='3';
  await owner.el('pay').onclick();
  assert.match(owner.el('summary').textContent,/5 of 5 test XLM · Paid to supplier/);
  assert.equal((await readOrder(body.id)).paid,true);
  assert.equal(await readContribution(body.id,organizer.publicKey()),30_000_000n);
  assert.equal(await readContribution(body.id,friend.publicKey()),20_000_000n);
  console.log(JSON.stringify({creation,contributions,payout:owner.el('receipt').href,id:body.id,order:pathname+hash,declinedWithoutPayment:true,repeatClicksPerInstallment:12}));
} finally {owner.window.close();member?.window.close();}
