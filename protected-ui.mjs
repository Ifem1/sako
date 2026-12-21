import freighter from '@stellar/freighter-api';
import {formatXlm} from './order-read.mjs';
import {parseXlm,percentage,timeLeft} from './workspace.mjs';
import {connectTestnetWallet} from './wallet.mjs';
import {protectedAvailable,getVerifiedOrder,getVerifiedParticipation,parseProtectedFragment,protectedFragment,validateDraft,createProtected,submitProtectedAction,readProtectedReceipt,receiptUrl,createdOrderId,hashProgressNote} from './protected-network.mjs';

const bookKey='sako.testnet.protected.saved';
const pendingKey='sako.testnet.protected.pending';
const receiptKey='sako.testnet.protected.receipts';
const maxSaved=30;
const progressCopy=(paid,share)=>{
  const target=share?parseXlm(share):0n;
  return !target?formatXlm(paid)+' test XLM contributed · no suggested share':
    formatXlm(paid)+' / '+formatXlm(target)+' test XLM · '+(paid>=target?'share covered':formatXlm(target-paid)+' left');
};
const hex=bytes=>Array.from(bytes??[], b=>b.toString(16).padStart(2,'0')).join('');
const localTime=seconds=>new Date(Number(seconds)*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const state={
  AwaitingAcceptance:['Awaiting supplier acceptance','The supplier must review and sign these terms before the group can contribute.'],
  Collecting:['Collecting','The supplier accepted. Group members can now contribute in installments.'],
  Funded:['Fully funded · funds held','The goal was reached. Funds are still held and the supplier must declare fulfillment.'],
  Fulfilled:['Awaiting group approval','The supplier has declared fulfillment. Contributors should verify it for themselves before approving.'],
  Settled:['Paid to supplier','Contributors holding more than half the goal approved. Stellar released the funds to the named supplier.'],
  Refundable:['Refunds available','The order missed a required deadline. Each contributor can claim their remaining refundable contribution.'],
};

function getStore(host,key,fallback) {
  try { const value=host.localStorage.getItem(key); return value===null?fallback:JSON.parse(value); }
  catch {return fallback;}
}
function putStore(host,key,value) {
  try {host.localStorage.setItem(key,JSON.stringify(value));return true;} catch {return false;}
}
function linkEntry(id,fragment,supplier) {return {id,fragment,supplier};}
function publicPath(path) {return path==='/supplier'?'/supplier':'/protected';}

export async function mountProtected(doc,host,{provider=freighter,configured=protectedAvailable,lookup=getVerifiedOrder,
    participation=getVerifiedParticipation,create=createProtected,submit=submitProtectedAction,receiptLookup=readProtectedReceipt}={}) {
  const el=id=>doc.getElementById(id);
  const status=msg=>{el('protectedStatus').textContent=msg;};
  const supplierRoute=host.location.pathname.replace(/\/$/,'')==='/supplier';
  let current,order,wallet,personal,draft,pending,runBusy=false,loadId=0,allReceipts;
  const thumb=value=>value?value.slice(0,6)+'…'+value.slice(-4):'';
  const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const disabled=msg=>!configured&&(status(msg??'Protected settlement is not configured in this build.'),true);
  function renderTerms(place,fields) {
    el(place).replaceChildren(...fields.flatMap(([label,value])=>[node('dt',label),node('dd',value)]));
  }
  function terms(order, manifest) {
    return [
      ['Order',manifest.title],['Items and quantities',manifest.items.join('\n')],
      ['Supplier wallet',order.supplier],
      ['Group funding goal',formatXlm(order.target)+' test XLM'],
      ['Suggested share',manifest.share?formatXlm(parseXlm(manifest.share))+' test XLM':'No suggested share'],
      ['Fund by',localTime(order.funding_deadline??order.fundingDeadline)],
      ['Approve by',localTime(order.fulfillment_deadline??order.fulfillmentDeadline)],
      ['Settlement','Supplier acceptance first. After funding, payout requires approval from contributors holding more than half the goal.'],
      ['Refund policy','If funding or approval misses its deadline, claim only your own contribution.'],
    ];
  }
  function saved() {
    const entries=getStore(host,bookKey,[]);
    return Array.isArray(entries)?entries.filter(v=>v&&typeof v.fragment==='string').slice(0,maxSaved):[];
  }
  function save(link,view) {
    const entries=saved().filter(row=>row.id!==link.id);
    return putStore(host,bookKey,[linkEntry(link.id,protectedFragment(link),view?.supplier),...entries].slice(0,maxSaved));
  }
  function renderSaved() {
    const container=el('protectedSaved'); container.replaceChildren();
    let count=0;
    for (const entry of saved()) {
      let link;
      try { link=parseProtectedFragment(entry.fragment); } catch {continue;}
      if (link.id!==entry.id) continue;
      if (supplierRoute && wallet && entry.supplier!==wallet.publicKey()) continue;
      const card=node('article');card.className='saved-card';
      const heading=node('h3',link.manifest.title);
      const open=node('a','Inspect order');open.href=publicPath(host.location.pathname)+protectedFragment(link);
      const remove=node('button','Remove');remove.className='link';remove.type='button';
      remove.onclick=()=>{if(putStore(host,bookKey,saved().filter(row=>row.id!==entry.id))) renderSaved();};
      card.append(heading,open,remove);container.append(card);count++;
    }
    el('savedHint').textContent=count?'Links saved on this device. Open each to verify its current Stellar state.':
      supplierRoute?'No supplier links saved for this view. Paste the order link the organizer sent you.':
        'No saved protected orders. Create one or open a link and save it here.';
  }
  function renderPending() {
    el('protectedPending').hidden=!pending;
    if(!pending)return;
    el('pendingInfo').textContent='Sako is waiting for a confirmed Stellar result for '+pending.action.replaceAll('_',' ')+'. It will not retry blindly.';
    el('pendingExplorer').href=receiptUrl(pending.hash);
  }
  function loadPending() {
    const saved=getStore(host,pendingKey,null);
    if(saved&&typeof saved.action==='string'&&/^[a-f0-9]{64}$/.test(saved.hash??'')&&Number.isSafeInteger(saved.expires))pending=saved;
    renderPending();
  }
  function rememberedReceipt() {
    const r=allReceipts?.[current?.id];
    el('protectedReceiptLine').hidden=!r;
    if(r) {
      el('protectedReceipt').href=receiptUrl(r.hash);
      el('protectedReceipt').textContent='View '+r.action.replaceAll('_',' ')+' receipt ↗';
    }
  }
  function rememberReceipt(id,action,hash) {
    allReceipts={...allReceipts,[id]:{action,hash}};
    allReceipts=Object.fromEntries(Object.entries(allReceipts).slice(-maxSaved));
    putStore(host,receiptKey,allReceipts);
    rememberedReceipt();
  }
  return await start();

  async function start() {
    allReceipts=getStore(host,receiptKey,{});
    loadPending();
    el('protectedConfig').hidden=configured;
    el('protectedConnect').onclick=()=>busy(async()=>{await connectWallet();await refresh();renderSaved();status('Wallet connected on Stellar Testnet. Nothing was signed.');});
    el('refreshProtected').onclick=()=>busy(async()=>{await refresh();status('Order refreshed from Stellar Testnet.');});
    el('openProtected').onsubmit=e=>{
      e.preventDefault();
      try {
        const url=new URL(new host.FormData(e.currentTarget).get('link'));
        if(!['https:','http:'].includes(url.protocol)||!['/protected','/supplier'].includes(url.pathname.replace(/\/$/,'')))throw Error();
        parseProtectedFragment(url.hash);
        host.location.hash=url.hash;
      } catch {status('Paste a complete Sako protected order link.');}
    };
    el('createProtected').onsubmit=e=>{
      e.preventDefault();
      if(disabled()||pending)return;
      try {
        draft=validateDraft(new host.FormData(e.currentTarget));
        renderTerms('reviewTerms',terms(draft,draft.manifest));
        el('createProtected').hidden=true;el('reviewProtected').hidden=false;status('Review the fixed payment terms before you sign.');
        el('signCreateProtected').focus();
      } catch(err){status(err.message);}
    };
    el('editProtected').onclick=()=>{el('reviewProtected').hidden=true;el('createProtected').hidden=false;draft=null;status('');};
    el('signCreateProtected').onclick=()=>busy(async()=>{
      if(disabled()||!draft||pending)return;
      const savedDraft=draft;
      if(savedDraft.fundingDeadline<=Math.floor(Date.now()/1000)+45)throw Error('Funding deadline is too close. Edit the terms and review them again.');
      const signer=await connectWallet(true);
      if(draft!==savedDraft||current)throw Error('The open screen changed; review the new order again.');
      if(signer.publicKey()===savedDraft.supplier)throw Error('The organizer and supplier need different testnet wallets.');
      status('Review the new protected order in your wallet.');
      const result=await create(signer,savedDraft,txOptions('create',null,savedDraft.manifest));
      await finalize(result);
    });
    el('saveProtected').onclick=()=>{if(current&&order&&save(current,order)){renderSaved();status('Saved in this browser.');}else status('Couldn’t save in this browser. Copy the link instead.');};
    el('shareProtected').onclick=()=>busy(async()=>{
      if(!current||!order)return;
      const url=new URL('/protected'+protectedFragment(current),host.location.origin).href;
      try {await host.navigator.clipboard.writeText(url);el('protectedCopyFallback').hidden=true;status('Order link copied. No wallet is needed to view it.');}
      catch {const field=el('protectedShareText');el('protectedCopyFallback').hidden=false;field.value=url;field.focus();field.select();status('Copy the selected order link.');}
    });
    el('supplierAccept').onclick=()=>act('accept');
    el('supplierFulfill').onsubmit=e=>{e.preventDefault();return act('declare_fulfillment',new host.FormData(e.currentTarget).get('reference'));};
    el('contributeProtected').onsubmit=e=>{e.preventDefault();return act('contribute',parseXlm(new host.FormData(e.currentTarget).get('amount')));};
    el('approvalAck').onchange=()=>{el('approveProtected').disabled=!el('approvalAck').checked||runBusy||!!pending;};
    el('approveProtected').onclick=()=>{if(el('approvalAck').checked)return act('approve');};
    el('claimProtected').onclick=()=>{if(personal?.paid>0n)return act('refund',personal.paid);};
    el('checkProtectedPending').onclick=()=>busy(reconcile);
    el('verifyFulfillment').onsubmit=async e=>{
      e.preventDefault();
      const active=current,seen=hex(order?.fulfillment_hash);
      try {
        const claimed=hex(await hashProgressNote(new host.FormData(e.currentTarget).get('reference')));
        if(active===current&&seen===hex(order?.fulfillment_hash))el('verifiedReference').textContent=claimed===seen?
          'This reference matches the Stellar declaration. It is not proof of delivery.':'This reference does not match the Stellar declaration.';
      } catch(error){el('verifiedReference').textContent=error.message;}
    };
    host.addEventListener('hashchange',()=>load());
    host.addEventListener('focus',()=>{if(!runBusy&&!doc.hidden&&current)refresh().catch(()=>{});});
    host.addEventListener('pagehide',()=>host.clearInterval(timer));
    host.addEventListener('pageshow',e=>{if(e.persisted)load();});
    const timer=host.setInterval(()=>{if(!runBusy&&!doc.hidden&&current)refresh().catch(()=>{});},20000);
    await load();
  }
  async function load({preserveStatus=false}={}) {
    loadId++;
    current=order=personal=draft=undefined;
    el('reviewProtected').hidden=el('viewProtected').hidden=el('protectedCopyFallback').hidden=true;
    el('verifiedReference').textContent='';
    el('verifyFulfillment').reset();
    el('createProtected').hidden=supplierRoute||!configured||!!host.location.hash;
    el('openProtected').hidden=!!host.location.hash;
    el('protectedTitle').textContent=supplierRoute?'Supplier workspace':host.location.hash?'Protected order':'Create a protected order';
    el('protectedIntro').textContent=supplierRoute?'Open the link your organizer shared. Review the terms, accept the quote, and declare fulfillment once the order is funded.':
      'Agree on the order first. Fund it together. Pay only after contributors approve fulfillment.';
    doc.title=el('protectedTitle').textContent+' · Sako';
    if(!preserveStatus)status('');
    rememberedReceipt();renderSaved();
    if(!host.location.hash)return;
    try { current=parseProtectedFragment(host.location.hash); }
    catch(err){status(err.message);el('openProtected').hidden=false;return;}
    if(!configured)return;
    try {await refresh();} catch(err){status(err.message);}
  }
  async function connectWallet(expectSame=false) {
    const before=wallet?.publicKey();
    const signer=await connectTestnetWallet(provider);
    wallet=signer;el('protectedConnect').textContent='Connected · '+thumb(wallet.publicKey());
    if(before!==wallet.publicKey()){personal=undefined;el('approvalAck').checked=false;}
    if(expectSame&&before&&before!==wallet.publicKey()){
      renderActions();
      throw Error('Wallet changed. Check the actions for this wallet before signing again.');
    }
    return signer;
  }
  async function refresh() {
    if(!current||!configured)return;
    const link=current,ticket=++loadId;
    try {
      const latest=await lookup(link);
      if(link!==current||ticket!==loadId)return;
      order=latest;
      el('viewProtected').hidden=false;
      el('protectedOrderName').textContent=link.manifest.title;
      el('protectedFunding').textContent=formatXlm(order.funded)+' / '+formatXlm(order.target)+' test XLM';
      el('protectedApproval').textContent=formatXlm(order.approval_weight)+' / '+formatXlm(order.target)+' test XLM';
      el('protectedMeter').value=percentage(order.funded,order.target);
      el('protectedRaisedLine').textContent=order.status==='Collecting'?
        formatXlm(order.target-order.funded)+' test XLM to go · '+timeLeft(order.funding_deadline):
        order.funded===order.target?'Funding target reached.':'Group goal not yet reached.';
      const [title,copy]=state[order.status];
      const refundedAll=order.status==='Refundable' && order.funded>0n && order.refunded===order.funded;
      el('v2Stage').textContent=refundedAll?'All contributions refunded':title;
      el('protectedPhase').textContent=refundedAll?'Every recorded contribution has been claimed. No further refund is available.':copy;
      renderTerms('viewTerms',terms(order,link.manifest));
      const proof=hex(order.fulfillment_hash);
      el('protectedProof').textContent=proof?'Fulfillment fingerprint on Stellar: '+proof:'No fulfillment declaration recorded.';
      el('verifyFulfillment').hidden=!proof;
      el('protectedFreshness').textContent='Verified against Stellar Testnet in this view.';
      el('inspectProtected').href='https://stellar.expert/explorer/testnet/contract/'+link.id;
      const activeWallet=wallet?.publicKey();
      let result;
      if(activeWallet)try {result=await participation(link.id,activeWallet);}catch{/* unverified, never zero */}
      if(link!==current||ticket!==loadId||activeWallet!==wallet?.publicKey())return;
      personal=result;renderActions();rememberedReceipt();
    } catch(err) {
      if(link===current&&ticket===loadId) {
        order=personal=undefined;renderActions();
        el('protectedFreshness').textContent='Unable to verify current Stellar state. Financial actions are disabled.';
        el('viewProtected').hidden=true;
      }
      throw err;
    }
  }
  function renderActions() {
    const w=wallet?.publicKey();
    const supplier=w&&w===order?.supplier;
    const ready=!pending&&w&&order?.status;
    const buttons=el('supplierAccept'), fulfill=el('supplierFulfill'), contribute=el('contributeProtected'), approve=el('approvalProtected'), refund=el('refundProtected');
    buttons.hidden=!(ready==='AwaitingAcceptance'&&supplier);
    fulfill.hidden=!(ready==='Funded'&&supplier);
    contribute.hidden=!(ready==='Collecting'&&!supplier);
    approve.hidden=!(ready==='Fulfilled'&&!supplier&&personal?.paid>0n&&!personal.approved);
    refund.hidden=!(ready==='Refundable'&&personal?.paid>0n);
    if(approve.hidden)el('approvalAck').checked=false;
    el('approveProtected').disabled=runBusy||!el('approvalAck').checked;
    el('protectedPersonal').textContent=!w?'Connect a testnet wallet to check your role and contribution.':
      supplier?'Your wallet is the named supplier.': !personal?'Your contribution couldn’t be verified. Refresh before acting.':
      progressCopy(personal.paid,current?.manifest?.share)+(personal.approved?' · approval is recorded.':'');
    if(!refund.hidden)el('protectedRefundAmount').textContent='You can claim '+formatXlm(personal.paid)+' test XLM.';
    el('signCreateProtected').disabled=!!pending||runBusy;
  }
  async function busy(fn) {
    if(runBusy)return;
    runBusy=true;el('protectedConnect').disabled=true;renderActions();
    try{await fn();}catch(err){status(err?.message??'Couldn’t finish this step. Try refreshing.');}
    finally{runBusy=false;el('protectedConnect').disabled=false;renderActions();}
  }
  function txOptions(action, orderId, manifest) {
    return {
      async onPending(hash,expires) {
        const candidate={hash,expires,action,orderId,manifest,started:Math.floor(Date.now()/1000)};
        if(!putStore(host,pendingKey,candidate))throw Error('The browser could not save a pending transaction reference. Nothing was broadcast.');
        pending=candidate;renderPending();
      },
      async onFinal(result){if(result.status==='FAILED')clearPending();},
    };
  }
  function clearPending() {
    putStore(host,pendingKey,null);pending=undefined;renderPending();
  }
  async function act(action,payload) {
    return busy(async()=>{
      if(!order||!current||pending||disabled())return;
      const link=current;
      const signer=await connectWallet(true);
      if(link!==current)throw Error('The open order changed. Review it before submitting.');
      status('Review this protected '+action.replaceAll('_',' ')+' in your testnet wallet.');
      const result=await submit(signer,link,action,payload,txOptions(action,link.id,link.manifest));
      if(action==='contribute')el('contributeProtected').reset();
      if(action==='approve')el('approvalAck').checked=false;
      if(action==='declare_fulfillment')el('supplierFulfill').reset();
      await finalize(result);
    });
  }
  async function finalize(result) {
    if(!pending||result.status!=='SUCCESS')throw Error('Stellar did not report this submission as successful.');
    const record=pending;
    const id=record.action==='create'?createdOrderId(result):record.orderId;
    const link={id,manifest:record.manifest};
    if(record.action==='create') {
      const path='/protected'+protectedFragment(link);
      if(!save(link,draft??{}))throw Error('Stellar confirmed the order but this browser could not save it. Check the transaction to recover its link.');
      host.history.pushState(null,'',path);
    }
    rememberReceipt(id,record.action,record.hash);clearPending();
    status('Confirmed on Stellar Testnet. The receipt is available.');
    if(record.action==='create'){await load({preserveStatus:true});}
    else if(current?.id===id) {
      await refresh();
      if(order)save(link,order);
      renderSaved();
    }
  }
  async function reconcile() {
    if(!pending||disabled())return;
    const result=await receiptLookup(pending.hash);
    if(result.status==='SUCCESS')return finalize(result);
    if(result.status==='FAILED') {clearPending();status('Stellar recorded a failed transaction. Check the order before retrying.');return;}
    const newest=Number(result.latestLedgerCloseTime),oldest=Number(result.oldestLedgerCloseTime);
    if(result.status==='NOT_FOUND'&&newest>pending.expires+15&&oldest<=pending.started) {
      clearPending();status('The transaction expired without appearing in retained Stellar records. Refresh the order before retrying.');return;
    }
    status('Stellar has not confirmed the outcome yet. Wait, then check again.');
  }
}

if(typeof window!=='undefined')mountProtected(document,window);
