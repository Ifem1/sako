import {immediatePendingKey as pendingKey,readPending,assertNoPending,writePending,removePending,matchingReceipt,expiredWithinRetainedHistory} from './pending-journal.mjs';
import {Address, StrKey} from '@stellar/stellar-sdk';
import freighter from '@stellar/freighter-api';
import {deployOrder, contribute, refund, server} from './network.mjs';
import {connectTestnetWallet} from './wallet.mjs';
import {wasmHash} from './contract-hash.mjs';
import {EXAMPLE_PAYOUT, SAMPLE, formatXlm, orderFragment, readOrder, readContribution} from './order-read.mjs';

import {UNIT as scale, orderUrl, orderBook, saveOrder, timeLeft, percentage, personalLine, reminder, parseXlm} from './workspace.mjs';
const MAX_ORDER_FRAGMENT = 6000;
const POLL_ORDER_MS = 20_000;
const bytes = hex => Uint8Array.from(hex.match(/../g), hexByte => parseInt(hexByte,16));
const digest = async manifest => new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(manifest))));
function validManifest(m) {
  return m && typeof m.title === 'string' && m.title.trim().length && m.title.length <= 80 &&
    Array.isArray(m.items) && m.items.length > 0 && m.items.every(item => typeof item === 'string' && item.trim().length) &&
    m.items.join('\n').length <= 500 && (m.share === undefined || Number.isSafeInteger(m.share) && m.share > 0 && m.share <= 1_000_000);
}

export function mount(doc, host, provider = freighter, lookup = readOrder, contributionLookup = readContribution, refundOrder = refund, receiptLookup = hash => server.getTransaction(hash)) {
  const el = id => doc.getElementById(id);
  const status = msg => { el('liveStatus').textContent = msg; };
  let wallet, shared, busy = false, refundQuote, orderTimer, pendingRead, readGeneration = 0;
  const pendingBox=doc.createElement('section'), pendingCopy=doc.createElement('p'), pendingCheck=doc.createElement('button');
  const pendingExplorer=doc.createElement('a');
  pendingBox.hidden=true;pendingBox.className='terms';pendingBox.setAttribute('aria-label','Pending immediate order transaction');
  pendingCopy.setAttribute('role','status');pendingCheck.type='button';pendingCheck.textContent='Check transaction';
  pendingExplorer.textContent='View on Stellar';
  pendingBox.append(pendingCopy,pendingCheck,doc.createTextNode(' · '),pendingExplorer);
  el('liveStatus').after(pendingBox);
  const validPending=record=>Number.isSafeInteger(record.createdAt)&&Number.isSafeInteger(record.expiresAt)&&
    ['create','contribute','refund'].includes(record.kind)&&validManifest(record.link?.manifest)&&
    (record.kind==='create'||StrKey.isValidContract(record.link.id));
  const pendingRecord=()=>readPending(host,pendingKey,validPending);
  function drawPending(){
    try {
      const current=pendingRecord();
      pendingBox.hidden=!current;
      if(current){pendingCopy.textContent='A previous Testnet '+current.kind+' transaction still needs checking. Sako will not resend it.';pendingExplorer.href='https://stellar.expert/explorer/testnet/tx/'+current.hash;}
    } catch(error){pendingBox.hidden=false;pendingCopy.textContent=error.message;pendingExplorer.removeAttribute('href');}
  }
  function guardPending(){pendingRecord();assertNoPending(host);}
  function optionsFor(kind,link){
    return {async onPending(hash,expiresAt){
      await writePending(host,pendingKey,{kind,link,hash,expiresAt,createdAt:Math.floor(Date.now()/1000)});
      drawPending();
    }};
  }
  async function clearPending(hash){
    await removePending(host,pendingKey,hash,validPending);drawPending();
  }
  pendingCheck.onclick=()=>run(async ()=>{
    const record=pendingRecord();
    if(!record)return 'No pending transaction in this browser.';
    const result=matchingReceipt(await receiptLookup(record.hash),record.hash);
    if(result.status==='FAILED'){await clearPending(record.hash);return 'Stellar recorded this transaction as failed. Refresh before trying again.';}
    if(result.status==='SUCCESS'){
      if(record.kind==='create'){
        const created={id:Address.fromScVal(result.returnValue).toString(),manifest:record.link.manifest};
        if(!saveOrder(host,created))throw Error('Order confirmed but its link could not be saved. Keep the receipt.');
        host.history.pushState(null,'',orderUrl(created));
        await loadOrder();
      }
      await clearPending(record.hash);
      return confirmed(result,'Recovered the confirmed Testnet transaction. Nothing was resent.');
    }
    if(expiredWithinRetainedHistory(result,record.expiresAt,record.createdAt)){
      await clearPending(record.hash);return 'The transaction expired without appearing in Stellar’s retained history.';
    }
    return 'The outcome is still unknown. Keep the reference and check again. Nothing was resent.';
  },false);
  drawPending();
  host.addEventListener('storage',e=>{if(e.key===pendingKey||e.key===null)drawPending();});
  el('exampleLive').href = orderUrl(SAMPLE);
  let dashboardRun = 0, activeOrder, pendingDashboard, noticeFingerprint, personalIdentity;
  function setMeter(id,value) {
    const meter=el(id), limit=Number(meter.getAttribute('aria-valuemax')) || 100;
    value=Math.max(0,Math.min(limit,value));
    meter.setAttribute('aria-valuenow',String(value));
    meter.firstElementChild.style.width=(value*100/limit)+'%';
  }
  function notifyMotion(next) {
    if (noticeFingerprint !== undefined && noticeFingerprint !== next) {
      const badge=el('noticeCount');
      badge.classList.remove('has-update');
      if (typeof host.requestAnimationFrame === 'function') {
        host.requestAnimationFrame(()=>host.requestAnimationFrame(()=>badge.classList.add('has-update')));
      }
    }
    noticeFingerprint=next;
  }
  const label = () => wallet ? 'Connected · ' + wallet.publicKey().slice(0,6) + '…' + wallet.publicKey().slice(-4) : 'Connect testnet wallet';
  function make(tag,text) {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function parseOrder(hash) {
    if (!hash.startsWith('#order=') || hash.length > MAX_ORDER_FRAGMENT) throw Error('Invalid order link.');
    const parsed = JSON.parse(decodeURIComponent(hash.slice(7)));
    if (!StrKey.isValidContract(parsed.id) || !validManifest(parsed.manifest)) throw Error('Invalid order link.');
    return {id:parsed.id,manifest:parsed.manifest};
  }
  function expectedOrder(order) {
    if (!order || !StrKey.isValidContract(order.id) || !validManifest(order.manifest)) throw Error('Invalid order link.');
    return order;
  }
  async function verified(orderLink) {
    let order;
    try { order = await lookup(orderLink.id); }
    catch (error) {
      if (error.message === 'This link does not point to a Sako order.' || error.message === 'This order does not use test XLM.') throw error;
      throw new Error('Could not verify this order on Stellar Testnet. It may be unavailable or archived.');
    }
    const expected = await digest(orderLink.manifest);
    if (!order.manifest || order.manifest.length !== expected.length || !expected.every((value,index)=>order.manifest[index] === value)) {
      throw new Error('The items in this link do not match the order on Stellar. Do not contribute from this link.');
    }
    return order;
  }
  async function checkPersonal(orderLink, order) {
    const target = orderLink.manifest.share;
    const address = wallet?.publicKey();
    const previous = personalIdentity;
    personalIdentity = address ? orderLink.id + ':' + address : undefined;
    if (!personalIdentity || personalIdentity !== previous) el('personalProgress').hidden = true;
    el('personalSummary').textContent = address ? 'Checking Stellar Testnet…' : personalLine(null,target);
    if (!address) return;
    let value;
    try { value = await contributionLookup(orderLink.id,address); } catch { /* unknown is not zero */ }
    if (shared !== orderLink || wallet?.publicKey() !== address) return;
    el('personalSummary').textContent = value === 0n && !order.paid && Number(order.deadline)*1000 <= Date.now() ?
      'No claimable contribution is visible for this wallet.' :
      personalLine(value,target);
    if (target && typeof value === 'bigint' && (order.paid || Number(order.deadline)*1000 > Date.now())) {
      setMeter('personalProgress',percentage(value,BigInt(target)*scale));
      el('personalProgress').hidden = false;
    } else { el('personalProgress').hidden=true; }
  }

  function identityControls(){
    el('connect').textContent = el('dashConnect').textContent = label();
    for(const id of ['disconnect','orderDisconnect','dashDisconnect'])el(id).hidden=!wallet;
  }
  async function connect() {
    status('Checking for a Stellar testnet wallet…');
    wallet = await connectTestnetWallet(provider);
    identityControls();
  }
  async function disconnect() {
    if(busy)return;
    wallet=refundQuote=personalIdentity=undefined;readGeneration++;
    identityControls();
    el('personalProgress').hidden=el('claim').hidden=el('claim').disabled=true;
    el('personalSummary').textContent='Connect a testnet wallet to see what you’ve paid. No signature needed.';
    el('refundAmount').textContent='Check the amount on your testnet wallet. Signing is only needed to claim it.';
    if(!el('dashboard').hidden){await renderDashboard();el('dashStatus').textContent='Wallet disconnected from Sako.';el('dashConnect').focus();}
    else{status('Wallet disconnected from Sako.');(el('connect').hidden?el('viewPersonal'):el('connect')).focus();}
  }
  async function refresh(orderLink = shared, background = false) {
    const generation = readGeneration;
    const order = await verified(orderLink);
    if (shared !== orderLink || (background && (busy || generation !== readGeneration))) return false;
    activeOrder = order;
    el('active').hidden = false;
    el('create').hidden = true;
    el('orderName').textContent = orderLink.manifest.title;
    el('liveItems').replaceChildren(...orderLink.manifest.items.map(item => {
      const li = doc.createElement('li');
      li.textContent = item;
      return li;
    }));
    el('dest').textContent = 'Group payment wallet: ' + order.supplier;
    const expired = Date.now() / 1000 >= Number(order.deadline);
    el('summary').textContent = formatXlm(order.raised) + ' of ' + formatXlm(order.target) +
      ' test XLM · ' + (order.paid ? 'Paid to supplier' : expired ? 'Deadline missed' : 'Collecting');
    setMeter('groupProgress',percentage(order.raised,order.target));
    el('saveOrder').textContent = orderBook(host).some(row=>row.id===orderLink.id) ? 'Saved to My Orders' : 'Save to My Orders';
    el('deadline').textContent = (order.paid ? '' : timeLeft(order.deadline) + ' · ') + 'Funding deadline: ' + new Date(Number(order.deadline)*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
    el('orderLedger').textContent = 'Order last updated on Stellar at ledger ' + new Intl.NumberFormat('en').format(order.updatedLedger) + '.';
    el('amountLabel').hidden = !!order.paid || expired;
    el('payActions').hidden = el('pay').hidden = el('pay').disabled = !!order.paid || expired;
    el('myRefund').hidden = order.paid || !expired;
    if (order.paid || !expired) clearRefundQuote();
    el('samplePayout').hidden = orderLink.id !== SAMPLE.id;
    el('orderFreshness').textContent = 'Checked against Stellar Testnet.';
    if (!expired || order.paid || !wallet) await checkPersonal(orderLink,order);
    else { el('personalProgress').hidden=true; el('personalSummary').textContent='This order has closed. Use My Refund to check what you can reclaim.'; }
    return shared === orderLink;
  }
  function stopOrderWatch() {
    host.clearInterval(orderTimer);
    orderTimer = undefined;
  }
  function updateOpenOrder({manual = false} = {}) {
    const link = shared;
    if (!link || !activeOrder || busy || (!manual && (doc.hidden || activeOrder.paid))) return;
    if (pendingRead?.link === link) return pendingRead.promise;
    const generation = readGeneration;
    const promise = refresh(link,true).catch(() => {
      if (shared === link && !busy && readGeneration === generation) el('orderFreshness').textContent =
        'Could not refresh. Showing the last verified state. Try again before acting.';
    }).finally(() => { if (pendingRead?.promise === promise) pendingRead = undefined; });
    pendingRead = {link,promise};
    return promise;
  }
  function watchOpenOrder() {
    if (orderTimer !== undefined) return;
    orderTimer = host.setInterval(() => updateOpenOrder(),POLL_ORDER_MS);
  }
  function receipt(result) {
    el('receipt').href = 'https://stellar.expert/explorer/testnet/tx/' + result.txHash;
    el('receipt').hidden = false;
  }
  async function confirmed(result, msg) {
    receipt(result);
    try {
      if (await refresh()) watchOpenOrder();
    } catch (error) {
      return msg + ' View the receipt; order refresh failed: ' + error.message;
    }
    return msg;
  }
  async function run(action, needWallet = true) {
    if (busy) return;
    busy = true;
    readGeneration++;
    el('connect').disabled = true;
    try {
      if (needWallet) await connect();
      status(await action());
    } catch (error) {
      if(error.finalizedReceipt?.txHash)await clearPending(error.finalizedReceipt.txHash);
      status(error.message || 'Sako could not finish this request.');
    } finally {
      busy = false;
      el('connect').disabled = false;
    }
  }
  async function loadOrder() {
    readGeneration++;
    stopOrderWatch();
    const path = host.location.pathname.replace(/\/$/,'') || '/';
    const hash = host.location.hash;
    const isOrder = path === '/order' || hash.startsWith('#order=');
    const isCreate = path === '/create' || hash === '#live';
    const dashboard = path === '/orders' && !isOrder;
    el('home').hidden = dashboard || isCreate || isOrder;
    el('live').hidden = dashboard || (!isCreate && !isOrder);
    el('dashboard').hidden = !dashboard;
    doc.title = (dashboard ? 'My Orders' : isOrder ? 'Group order' : isCreate ? 'Create order' : 'Group orders') + ' · Sako';
    shared = activeOrder = personalIdentity = undefined;
    el('shareFallback').hidden=true;
    if (dashboard) {
      el('demoWorkspace').hidden = hash !== '#demo';
      return renderDashboard();
    }
    dashboardRun++;

    clearRefundQuote();
    el('myRefund').hidden = true;
    el('active').hidden = el('receipt').hidden = el('retryOrder').hidden = true;
    el('create').hidden = false;
    el('connect').hidden = false;
    el('liveTitle').textContent = 'Start a shared order';
    status('');
    if (!isOrder) return;
    el('create').hidden = el('connect').hidden = true;
    el('liveTitle').textContent = 'View a Stellar testnet order';
    if (path !== '/order') el('live').scrollIntoView?.({block:'start'});
    try {
      shared = parseOrder(hash);
    } catch {
      status('Invalid order link. You can still try the demo.');
      return;
    }
    const orderLink = shared;
    status('Checking this order on Stellar Testnet…');
    try {
      if (await refresh(orderLink)) {
        status('Verified on Stellar Testnet. No wallet is needed to view this order.');
        watchOpenOrder();
      }
    } catch (error) {
      if (shared !== orderLink) return;
      el('retryOrder').hidden = error.message.startsWith('The items in this link') || error.message.startsWith('This link does not') || error.message.startsWith('This order does not');
      status(error.message);
    }
  }
  host.addEventListener('hashchange', loadOrder);
  host.addEventListener('pagehide', stopOrderWatch);
  host.addEventListener('pageshow', event => {
    if (event.persisted && shared && activeOrder) {
      watchOpenOrder();
      updateOpenOrder();
    }
  });
  host.addEventListener('focus', () => updateOpenOrder());
  doc.addEventListener('visibilitychange', () => updateOpenOrder());
  el('refreshOrder').onclick = () => updateOpenOrder({manual:true});
  el('retryOrder').onclick = loadOrder;
  el('connect').onclick = () => run(async () => 'Stellar testnet wallet connected.');
  for(const id of ['disconnect','orderDisconnect','dashDisconnect'])el(id).onclick=disconnect;
  el('viewPersonal').onclick = () => run(async () => {
    if (!shared || !activeOrder) throw Error('Open a verified order first.');
    await checkPersonal(shared,activeOrder);
    return 'Wallet connected. No transaction was signed.';
  });
  el('saveOrder').onclick = () => run(async () => {
    if (!shared || !activeOrder) throw Error('Open a verified order first.');
    if (!saveOrder(host,shared)) return 'This browser could not save the order. Copy its link instead.';
    el('saveOrder').textContent = 'Saved to My Orders';
    return 'Saved in this browser. Open My Orders to see updates.';
  },false);

  el('create').onsubmit = event => {
    event.preventDefault();
    return run(async () => {
      guardPending();
      const form = new host.FormData(event.currentTarget ?? el('create'));
      const manifest = {title:form.get('title').trim(),items:form.get('items').split('\n').map(x=>x.trim()).filter(Boolean)};
      const supplier = form.get('supplier').trim();
      const target = Number(form.get('target'));
      const shareText = form.get('share').trim();
      if (shareText) manifest.share = Number(shareText);
      const minutes = Number(form.get('minutes'));
      const date = form.get('endDate');
      const now = Math.floor(Date.now()/1000);
      const deadline = date ? Math.floor(new Date(date).getTime()/1000) : now + minutes*60;
      if (!validManifest(manifest) || !StrKey.isValidEd25519PublicKey(supplier) ||
          !Number.isSafeInteger(target) || target < 1 || target > 1_000_000 ||
          (manifest.share && manifest.share > target)) throw new Error('Check the payment wallet, funding goal and agreed share.');
      if (!Number.isSafeInteger(deadline) || deadline < now+120 || deadline > now+90*86400 ||
          (!date && (!Number.isSafeInteger(minutes) || minutes < 2 || minutes > 1440))) throw new Error('Choose a deadline 2 minutes to 90 days away.');
      if (orderFragment({id:SAMPLE.id,manifest}).length > MAX_ORDER_FRAGMENT) {
        throw Error('Shorten the order name or item list before creating a shareable order.');
      }
      await connect();
      status('Approve the testnet order in your wallet…');
      const result = await deployOrder(wallet,bytes(wasmHash),await digest(manifest),supplier,BigInt(target)*scale,deadline,optionsFor('create',{manifest}));
      await clearPending(result.txHash);
      shared = {id:Address.fromScVal(result.returnValue).toString(),manifest};
      saveOrder(host,shared);
      host.history.pushState(null,'',orderUrl(shared));
      doc.title = 'Group order · Sako';
      el('liveTitle').textContent = 'View a Stellar testnet order';
      el('connect').hidden = true;
      return confirmed(result,'Testnet order confirmed.');
    },false);
  };
  el('pay').onclick = () => run(async () => {
    guardPending();
    const amount = parseXlm(el('amount').value);
    const pending = shared;
    if (!pending || !activeOrder || amount <= 0n) throw new Error('Enter a positive amount in test XLM (up to seven decimals).');
    status('Checking the amount still needed on Stellar Testnet…');
    const latest = await verified(pending);
    if (shared !== pending) throw Error('The open order changed. Review it before contributing.');
    if (latest.paid || Number(latest.deadline)*1000 <= Date.now()) throw Error('This order is no longer collecting.');
    if (amount > latest.target - latest.raised) throw Error('Enter no more than the amount the group still needs.');
    await connect();
    if (shared !== pending) throw Error('The open order changed. Review it before contributing.');
    status('Approve the testnet contribution in your wallet…');
    const result = await contribute(wallet,pending.id,amount,optionsFor('contribute',pending));
    await clearPending(result.txHash);
    saveOrder(host,pending);
    if (shared !== pending) return 'Contribution confirmed for the previous order.';
    el('amount').value = '';
    return confirmed(result,'Testnet contribution confirmed.');
  },false);
  function clearRefundQuote(message = 'Check the amount on your testnet wallet. Signing is only needed to claim it.') {
    refundQuote = undefined;
    el('refundAmount').textContent = message;
    el('claim').hidden = el('claim').disabled = true;
  }
  function revealRefund(orderLink, address, amount) {
    if (amount === 0n) {
      clearRefundQuote('No claimable contribution is visible for this testnet wallet.');
      return;
    }
    refundQuote = {orderLink, address, amount};
    el('refundAmount').textContent = 'You can claim ' + formatXlm(amount) + ' test XLM.';
    el('claim').hidden = el('claim').disabled = false;
  }
  async function currentRefund(orderLink, address) {
    if (!orderLink || !(await refresh(orderLink)) || el('myRefund').hidden) {
      throw new Error('Refunds are only available if the order expired below its target.');
    }
    const amount = await contributionLookup(orderLink.id, address);
    if (shared !== orderLink) throw new Error('The open order changed. Check your refund again.');
    return amount;
  }
  el('checkRefund').onclick = () => run(async () => {
    const orderLink = shared;
    clearRefundQuote();
    if (!orderLink || el('myRefund').hidden) throw new Error('Open an expired, underfunded order first.');
    await connect();
    const address = wallet.publicKey();
    status('Checking your contribution on Stellar Testnet…');
    revealRefund(orderLink,address,await currentRefund(orderLink,address));
    return 'Amount checked on Stellar Testnet. No transaction was signed.';
  }, false);
  el('claim').onclick = () => run(async () => {
    guardPending();
    if (!wallet || !refundQuote || refundQuote.orderLink !== shared) throw new Error('Check your refund amount first.');
    const {orderLink,address,amount} = refundQuote;
    status('Rechecking your contribution on Stellar Testnet…');
    const latest = await currentRefund(orderLink,address);
    if (latest !== amount) {
      revealRefund(orderLink,address,latest);
      return 'The amount changed. Review the updated amount before signing.';
    }
    clearRefundQuote('Waiting for your testnet wallet to approve the refund…');
    status('Approve the testnet refund in your wallet…');
    const signer=await connect();
    if(wallet.publicKey()!==address) throw Error('The wallet changed. Check the refund amount for this account again.');
    const result = await refundOrder(signer??wallet,orderLink.id,optionsFor('refund',orderLink));
    await clearPending(result.txHash);
    if (shared !== orderLink) return 'The refund confirmed on Stellar Testnet for the previous order.';
    clearRefundQuote(formatXlm(amount) + ' test XLM refunded. The receipt is below.');
    return confirmed(result,'Testnet refund confirmed.');
  }, false);
  el('copy').onclick = () => run(async () => {
    if (!shared || !activeOrder) throw Error('Open a verified order first.');
    const url = new URL(orderUrl(shared),host.location.origin).href;
    try { await host.navigator.clipboard.writeText(url); }
    catch {
      el('shareFallback').hidden=false;
      const field=el('plainShareUrl');
      field.value=url; field.focus(); field.select();
      return 'Clipboard unavailable. Copy the selected order link.';
    }
    el('shareFallback').hidden=true;
    return 'Order link copied. Paste it anywhere.';
  }, false);
  el('samplePayout').href = 'https://stellar.expert/explorer/testnet/tx/' + EXAMPLE_PAYOUT;
  function renderDashboard() {
    const address = wallet?.publicKey();
    const rows = orderBook(host).filter(row=>{try {return expectedOrder(row);} catch {return false;}});
    const demo = host.location.hash === '#demo';
    const key = JSON.stringify([address,rows,demo]);
    if (pendingDashboard?.key === key) return pendingDashboard.promise;
    const promise = renderDashboardRows(address,rows,demo).finally(()=>{
      if (pendingDashboard?.promise === promise) pendingDashboard=undefined;
    });
    pendingDashboard = {key,promise};
    return promise;
  }
  async function renderDashboardRows(address,rows,demo) {
    const seq = ++dashboardRun;
    const cards = el('savedOrders'), updates = el('noticeList');
    cards.replaceChildren();
    updates.replaceChildren();
    if (demo) appendDemoNotice();
    el('dashStatus').textContent = rows.length ?
      'Checking saved orders on Stellar Testnet…' :
      'No saved orders yet. Open a shared link without a wallet, then save it here, or create an order.';
    if (rows.length === 0) {
      if (!demo) updates.append(make('li','No saved orders to check.'));
      el('noticeCount').textContent=demo ? '1' : '0';
      notifyMotion(updates.textContent);
      return;
    }
    // Small batches keep an older order list from flooding the public testnet RPC.
    const results = [];
    for (let i=0; i<rows.length && seq===dashboardRun; i+=4) {
      results.push(...await Promise.all(rows.slice(i,i+4).map(async row=>{
        let order,payment=address ? undefined : null;
        try { order = await verified(row); } catch { return {row}; }
        if (address) try { payment = await contributionLookup(row.id,address); } catch { /* unknown */ }
        return {row,order,payment};
      })));
      if (seq!==dashboardRun) return;
    }
    if (seq!==dashboardRun) return;
    let count=0;
    for (const {row,order,payment} of results) {
      const card=make('article'); card.className='saved-card';
      const title=make('h2',order ? row.manifest.title : 'Couldn’t verify saved order');
      const link=make('a','Open order'); link.href=orderUrl({id:row.id,manifest:row.manifest});
      const remove=make('button','Remove'); remove.type='button'; remove.className='link';
      remove.onclick=()=>{ if (saveOrder(host,row,true)) renderDashboard(); else el('dashStatus').textContent='Could not remove this link from browser storage.'; };
      card.append(title);
      if (order) {
        card.append(make('p',formatXlm(order.raised)+' of '+formatXlm(order.target)+' test XLM raised'));
        if (address && (order.paid || Number(order.deadline)*1000 > Date.now())) card.append(make('p',personalLine(payment,row.manifest.share)));
        const line=reminder(order,payment,row.manifest.share);
        const notice=make('li'); const jump=make('a',row.manifest.title); jump.href=link.href;
        notice.append(jump,doc.createTextNode(' · '+line)); updates.append(notice); count++;
        card.append(make('p',line));
      } else {card.append(make('p','This order could not be verified. No totals shown.'));}
      card.append(link,remove); cards.append(card);
    }
    if (!count && !demo) updates.append(make('li','No verified order updates. Try refreshing.'));
    el('noticeCount').textContent=String(count+(demo ? 1 : 0));
    notifyMotion(updates.textContent);
    el('dashStatus').textContent=address ?
      'Showing current testnet records for '+label().replace('Connected · ','')+'. Saved links stay in this browser.' :
      'Connect your testnet wallet for personal progress. Updates are in-app only. Saved links stay in this browser.';
  }
  el('dashConnect').onclick = async () => {
    el('dashConnect').disabled=true;
    try { await connect(); await renderDashboard(); }
    catch (error) { el('dashStatus').textContent=error.message; }
    finally { el('dashConnect').disabled=false; }
  };
  el('dashRefresh').onclick=renderDashboard;
  host.addEventListener('focus',()=>{if (!el('dashboard').hidden) renderDashboard();});

  let tripGroup=2100, tripPersonal=50;
  const fmt=n=>n.toLocaleString('en');
  const demoNotice=()=>tripGroup>=5000 ? 'Demo update · Group goal reached' :
      'Demo update · 60 days left · '+(tripPersonal>=500 ? 'your share is covered' : fmt(500-tripPersonal)+' credits left on your share');
  function appendDemoNotice() {
    const item=make('li',demoNotice());
    item.id='dashDemoNotice';
    el('noticeList').append(item);
  }
  function renderTrip() {
    el('tripGroup').textContent=fmt(tripGroup)+' of 5,000 credits';
    el('tripPersonal').textContent=fmt(tripPersonal)+' of 500 credits';
    setMeter('tripGroupBar',tripGroup); setMeter('tripPersonalBar',tripPersonal);
    el('tripAmount').max=String(5000-tripGroup);
    el('tripPay').disabled=tripGroup>=5000;
    el('tripNotice').textContent=demoNotice();
    if (el('dashDemoNotice')) { el('dashDemoNotice').textContent=demoNotice(); notifyMotion(el('noticeList').textContent); }
  }
  el('dashDemo').onclick=()=>{
    if (host.location.hash !== '#demo') host.location.hash = '#demo';
    el('demoWorkspace').hidden=false;
    el('demoWorkspace').scrollIntoView?.({block:'nearest',behavior:'smooth'});
  };
  el('tripReset').onclick=()=>{tripGroup=2100;tripPersonal=50;el('tripAmount').value='125';renderTrip();};
  el('tripPay').onclick=()=>{
    const input=el('tripAmount'), amount=Number(input.value);
    if (!input.reportValidity() || !Number.isSafeInteger(amount) || amount<=0 || amount>5000-tripGroup) return;
    tripGroup+=amount; tripPersonal+=amount; renderTrip();
  };
  renderTrip();
  return loadOrder();
}

if (typeof window !== 'undefined') mount(document,window);
