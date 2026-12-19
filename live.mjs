import {Address, Contract, TransactionBuilder, scValToNative, StrKey} from '@stellar/stellar-sdk';
import freighter from '@stellar/freighter-api';
import {deployOrder, contribute, refund, network, server} from './network.mjs';
import {connectTestnetWallet} from './wallet.mjs';
import {wasmHash} from './contract-hash.mjs';

const scale = 10_000_000n;
const bytes = hex => Uint8Array.from(hex.match(/../g), hexByte => parseInt(hexByte,16));
const digest = async manifest => new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest))));
function validManifest(m) {
  return m && typeof m.title === 'string' && m.title.trim().length && m.title.length <= 80 &&
    Array.isArray(m.items) && m.items.length > 0 && m.items.every(item => typeof item === 'string' && item.trim().length) &&
    m.items.join('\n').length <= 500;
}

export function mount(doc, host, provider = freighter) {
  const el = id => doc.getElementById(id);
  const status = msg => { el('liveStatus').textContent = msg; };
  let wallet, shared, busy = false;
  async function connect() {
    status('Checking for a Stellar testnet wallet…');
    wallet = await connectTestnetWallet(provider);
    const key = wallet.publicKey();
    el('connect').textContent = 'Connected · ' + key.slice(0,6) + '…' + key.slice(-4);
  }
  async function refresh() {
    const account = await server.getAccount(wallet.publicKey());
    const read = new TransactionBuilder(account,{fee:'100',networkPassphrase:network}).addOperation(new Contract(shared.id).call('order')).setTimeout(30).build();
    const sim = await server.simulateTransaction(read);
    if (!sim.result) throw new Error('This order could not be read from Stellar Testnet.');
    const order = scValToNative(sim.result.retval);
    const expected = await digest(shared.manifest);
    if (!order.manifest || order.manifest.length !== expected.length || !expected.every((value,index)=>order.manifest[index] === value)) {
      throw new Error('The items in this link do not match the order on Stellar. Do not contribute from this link.');
    }
    el('active').hidden = false;
    el('create').hidden = true;
    el('orderName').textContent = shared.manifest.title;
    el('liveItems').textContent = shared.manifest.items.join(' · ');
    el('dest').textContent = 'Fixed supplier · ' + order.supplier;
    const expired = Date.now() / 1000 >= Number(order.deadline);
    el('summary').textContent = (Number(order.raised)/1e7) + ' of ' + (Number(order.target)/1e7) +
      ' test XLM · ' + (order.paid ? 'Paid to supplier' : expired ? 'Deadline missed' : 'Closes ' + new Date(Number(order.deadline)*1000).toLocaleString());
    el('pay').disabled = !!order.paid || expired;
    el('claim').disabled = !!order.paid || !expired;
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
  if (host.location.hash.startsWith('#order=')) {
    try {
      const parsed = JSON.parse(decodeURIComponent(host.location.hash.slice(7)));
      if (!StrKey.isValidContract(parsed.id) || !validManifest(parsed.manifest)) throw new Error('Invalid order link.');
      shared = {id:parsed.id,manifest:parsed.manifest};
      el('create').hidden = true;
      status('Connect your testnet wallet to open this group order.');
    } catch {
      status('Invalid order link. You can still try the demo.');
    }
  }
  el('connect').onclick = () => run(async () => {
    if (shared) await refresh();
    return 'Stellar testnet wallet connected.';
  });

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
      host.location.hash = 'order=' + encodeURIComponent(JSON.stringify(shared));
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
}

if (typeof window !== 'undefined') mount(document,window);
