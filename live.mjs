import {Address, StrKey} from '@stellar/stellar-sdk';
import freighter from '@stellar/freighter-api';
import {deployOrder, contribute, refund} from './network.mjs';
import {connectTestnetWallet} from './wallet.mjs';
import {wasmHash} from './contract-hash.mjs';
import {EXAMPLE_PAYOUT, SAMPLE, orderFragment, readOrder} from './order-read.mjs';

const scale = 10_000_000n;
const bytes = hex => Uint8Array.from(hex.match(/../g), hexByte => parseInt(hexByte,16));
const digest = async manifest => new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest))));
function validManifest(m) {
  return m && typeof m.title === 'string' && m.title.trim().length && m.title.length <= 80 &&
    Array.isArray(m.items) && m.items.length > 0 && m.items.every(item => typeof item === 'string' && item.trim().length) &&
    m.items.join('\n').length <= 500;
}

export function mount(doc, host, provider = freighter, lookup = readOrder) {
  const el = id => doc.getElementById(id);
  const status = msg => { el('liveStatus').textContent = msg; };
  let wallet, shared, busy = false;
  el('exampleLive').href = orderFragment(SAMPLE);
  async function connect() {
    status('Checking for a Stellar testnet wallet…');
    wallet = await connectTestnetWallet(provider);
    const key = wallet.publicKey();
    el('connect').textContent = 'Connected · ' + key.slice(0,6) + '…' + key.slice(-4);
  }
  async function refresh(orderLink = shared) {
    let order;
    try { order = await lookup(orderLink.id); }
    catch (error) {
      if (error.message === 'This link does not point to a Sako order.' || error.message === 'This order does not use test XLM.') throw error;
      throw new Error('Could not verify this order on Stellar Testnet. It may be unavailable or archived.');
    }
    const expected = await digest(orderLink.manifest);
    if (shared !== orderLink) return false;
    if (!order.manifest || order.manifest.length !== expected.length || !expected.every((value,index)=>order.manifest[index] === value)) {
      throw new Error('The items in this link do not match the order on Stellar. Do not contribute from this link.');
    }
    el('active').hidden = false;
    el('create').hidden = true;
    el('orderName').textContent = orderLink.manifest.title;
    el('liveItems').replaceChildren(...orderLink.manifest.items.map(item => {
      const li = doc.createElement('li');
      li.textContent = item;
      return li;
    }));
    el('dest').textContent = 'Fixed supplier wallet: ' + order.supplier;
    const expired = Date.now() / 1000 >= Number(order.deadline);
    const fmt = value => new Intl.NumberFormat('en',{maximumFractionDigits:7}).format(Number(value)/1e7);
    el('summary').textContent = fmt(order.raised) + ' of ' + fmt(order.target) +
      ' test XLM · ' + (order.paid ? 'Paid to supplier' : expired ? 'Deadline missed' : 'Collecting');
    el('deadline').textContent = 'Funding deadline: ' + new Date(Number(order.deadline)*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
    el('orderLedger').textContent = 'Order last updated on Stellar at ledger ' + new Intl.NumberFormat('en').format(order.updatedLedger) + '.';
    el('amountLabel').hidden = !!order.paid || expired;
    el('pay').hidden = el('pay').disabled = !!order.paid || expired;
    el('claim').hidden = el('claim').disabled = !!order.paid || !expired;
    el('samplePayout').hidden = orderLink.id !== SAMPLE.id;
    return true;
  }
  function receipt(result) {
    el('receipt').href = 'https://stellar.expert/explorer/testnet/tx/' + result.txHash;
    el('receipt').hidden = false;
  }
  async function confirmed(result, msg) {
    receipt(result);
    try { await refresh(); } catch (error) {
      return msg + ' View the receipt; order refresh failed: ' + error.message;
    }
    return msg;
  }
  async function run(action, needWallet = true) {
    if (busy) return;
    busy = true;
    el('connect').disabled = true;
    try {
      if (needWallet && !wallet) await connect();
      status(await action());
    } catch (error) {
      status(error.message || 'Sako could not finish this request.');
    } finally {
      busy = false;
      el('connect').disabled = false;
    }
  }
  async function loadOrder() {
    shared = undefined;
    el('active').hidden = el('receipt').hidden = el('retryOrder').hidden = true;
    el('create').hidden = false;
    el('connect').hidden = false;
    el('liveTitle').textContent = 'Start a shared order';
    status('');
    if (!host.location.hash.startsWith('#order=')) return;
    el('create').hidden = el('connect').hidden = true;
    el('liveTitle').textContent = 'View a Stellar testnet order';
    el('live').scrollIntoView?.({block:'start'});
    try {
      const hash = host.location.hash;
      if (hash.length > 4500) throw new Error('Invalid order link.');
      const parsed = JSON.parse(decodeURIComponent(hash.slice(7)));
      if (!StrKey.isValidContract(parsed.id) || !validManifest(parsed.manifest)) throw new Error('Invalid order link.');
      shared = {id:parsed.id,manifest:parsed.manifest};
    } catch {
      status('Invalid order link. You can still try the demo.');
      return;
    }
    const orderLink = shared;
    status('Checking this order on Stellar Testnet…');
    try {
      if (await refresh(orderLink)) status('Verified on Stellar Testnet. No wallet is needed to view this order.');
    } catch (error) {
      if (shared !== orderLink) return;
      el('retryOrder').hidden = error.message.startsWith('The items in this link') || error.message.startsWith('This link does not') || error.message.startsWith('This order does not');
      status(error.message);
    }
  }
  host.addEventListener('hashchange', loadOrder);
  el('retryOrder').onclick = loadOrder;
  const initial = loadOrder();
  el('connect').onclick = () => run(async () => 'Stellar testnet wallet connected.');

  el('create').onsubmit = event => {
    event.preventDefault();
    return run(async () => {
      const form = new host.FormData(event.currentTarget ?? el('create'));
      const manifest = {title:form.get('title').trim(),items:form.get('items').split('\n').map(x=>x.trim()).filter(Boolean)};
      const supplier = form.get('supplier').trim();
      const target = Number(form.get('target'));
      const minutes = Number(form.get('minutes'));
      if (!validManifest(manifest) || !StrKey.isValidEd25519PublicKey(supplier) ||
          !Number.isSafeInteger(target) || target < 1 || target > 1_000_000 ||
          !Number.isSafeInteger(minutes) || minutes < 2 || minutes > 1440) throw new Error('Check the order details and the supplier’s Stellar account.');
      status('Approve the testnet order in your wallet…');
      const deadline = Math.floor(Date.now()/1000) + minutes*60;
      const result = await deployOrder(wallet,bytes(wasmHash),await digest(manifest),supplier,BigInt(target)*scale,deadline);
      shared = {id:Address.fromScVal(result.returnValue).toString(),manifest};
      host.history.pushState(null,'',orderFragment(shared));
      el('liveTitle').textContent = 'View a Stellar testnet order';
      el('connect').hidden = true;
      return confirmed(result,'Testnet order confirmed.');
    });
  };
  el('pay').onclick = () => run(async () => {
    const amount = Number(el('amount').value);
    if (!shared || !Number.isSafeInteger(amount) || amount < 1 || amount > 1_000_000) throw new Error('Enter a positive whole share in test XLM.');
    status('Approve the testnet contribution in your wallet…');
    return confirmed(await contribute(wallet,shared.id,BigInt(amount)*scale),'Testnet contribution confirmed.');
  });
  el('claim').onclick = () => run(async () => {
    if (!shared) throw new Error('Open a valid group order first.');
    status('Approve the testnet refund in your wallet…');
    return confirmed(await refund(wallet,shared.id),'Testnet refund confirmed.');
  });
  el('copy').onclick = () => run(async () => {
    await host.navigator.clipboard.writeText(host.location.href);
    return 'Order link copied.';
  }, false);
  el('samplePayout').href = 'https://stellar.expert/explorer/testnet/tx/' + EXAMPLE_PAYOUT;
  return initial;
}

if (typeof window !== 'undefined') mount(document,window);
