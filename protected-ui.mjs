import {minimumApproval} from './sdk/v4.mjs';
import {V4_WASM_HASH} from './protected-v4-code.mjs';
import {protectedPendingKey as pendingKey,readPending,assertNoPending,writePending,removePending,matchingReceipt,expiredWithinRetainedHistory} from './pending-journal.mjs';
import {prepareProtectedRestore,submitProtectedRestore} from './protected-restore.mjs';
import {mountSupplierDiscovery} from './workspace-shell.mjs';
import freighter from '@stellar/freighter-api';
import {server} from './network.mjs';
import {USDC_PUBLIC_ENABLED,USDC_TESTNET_ISSUER,USDC_TRUST_LIMIT,USDC_TRUST_FEE,termsAsset,readTestnetUsdc} from './protected-assets.mjs';
import {formatXlm} from './order-read.mjs';
import {parseXlm,percentage,timeLeft} from './workspace.mjs';
import {connectTestnetWallet} from './wallet.mjs';
import {newTemporaryTestnetWallet} from './test-wallet.mjs';
import {openProtectedVault} from './wallet-vault.mjs';
import {mountWalletVault} from './wallet-vault-ui.mjs';
import {protectedAvailable,getVerifiedOrder,getVerifiedParticipation,parseProtectedFragment,protectedFragment,validateDraft,createProtected,submitProtectedAction,readProtectedReceipt,addOfficialUsdcTrustline,receiptUrl,createdOrderId,hashProgressNote,hashManifest} from './protected-network.mjs';

const bookKey='sako.testnet.protected.saved';
const receiptKey='sako.testnet.protected.receipts';
const maxSaved=30;
const amount=(value,asset='XLM')=>formatXlm(value)+' test '+asset;
const policyOf=m=>m?.version===4?m.policy:0;
const policyText=p=>['strictly over 50%','at least two-thirds','all contributed value'][p];
const dominanceText=p=>p===0?'A single wallet above 50% can authorize payout after the supplier’s declaration.':p===1?'A single wallet holding at least two-thirds can authorize payout after the supplier’s declaration.':'All contributed value must approve; a wallet that funded the entire target can authorize payout alone.';
const v4PolicyCopy=p=>['Strict majority by contributed value','At least two-thirds by contributed value','Unanimity by contributed value'][p];

const progressCopy=(paid,share,symbol)=>{
  const target=share?parseXlm(share):0n;
  return !target?amount(paid,symbol)+' contributed · no suggested share':
    formatXlm(paid)+' / '+amount(target,symbol)+' · '+(paid>=target?'share covered':formatXlm(target-paid)+' left');
};
// Display-only arithmetic. Soroban remains the authority for every action.
// Amounts are seven-decimal integer stroops; a strict majority is floor(target/2)+1.
export function approvalSummary(target,approved,paid=0n,additional=0n,policy=0) {
  if(typeof target!=='bigint'||target<=0n||[approved,paid,additional].some(n=>typeof n!=='bigint'||n<0n||n>target)||paid+additional>target) throw new Error('Invalid approval amounts.');
  const threshold=minimumApproval(target,policy), weight=paid+additional;
  const remaining=approved>=threshold?0n:threshold-approved;
  const basisPoints=weight*10000n/target;
  const whole=basisPoints/100n, fraction=(basisPoints%100n).toString().padStart(2,'0').replace(/0+$/,'');
  return {threshold,remaining,weight,percent:(weight*10000n%target?'≈':'')+whole+(fraction?'.'+fraction:'')+'%',dominant:weight>=threshold};
}
const hex=bytes=>Array.from(bytes??[], b=>b.toString(16).padStart(2,'0')).join('');
// These amounts describe the order's verified principal accounting, not an
// independent token-balance query (unsolicited transfers are not order funds).
export function settlementSnapshot(order,manifest,readAt) {
  const {symbol}=termsAsset(manifest);
  if(manifest.version===4&&order.policy!==manifest.policy)throw Error('Stellar policy does not match the shared terms.');
  const {threshold,remaining}=approvalSummary(order.target,order.approval_weight,0n,0n,policyOf(manifest));
  const paid=order.status==='Settled'?order.funded:0n;
  const held=order.funded-order.refunded-paid;
  if(held<0n)throw Error('Inconsistent Stellar order totals.');
  const stage=order.status==='Refundable'&&held===0n
    ?'No recorded contribution remains to refund'
    :state[order.status][0];
  const next={
    AwaitingAcceptance:'Supplier acceptance is required before contributions.',
    Collecting:amount(order.target-order.funded,symbol)+' still needs funding before the funding deadline.',
    Funded:'Supplier must declare fulfillment. Full funding has not paid the supplier.',
    Fulfilled:amount(remaining,symbol)+' more verified approval weight is required; the supplier is not paid yet.',
    Settled:'Settlement is complete. No further payout or refund is available for this order.',
    Refundable:held===0n?'No further contribution remains to claim.':'Each contributor must sign their own refund claim with the original wallet.',
  }[order.status];
  return {symbol,stage,next,paid,held,refunded:order.refunded,threshold,remaining,readAt};
}
const utcTime=seconds=>new Date(Number(seconds)*1000).toISOString().replace('.000Z','Z');
const localTime=seconds=>new Date(Number(seconds)*1000).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const state={
  AwaitingAcceptance:['Awaiting supplier acceptance','The supplier must review and sign these terms before the group can contribute.'],
  Collecting:['Collecting','The supplier accepted. Group members can now contribute in installments.'],
  Funded:['Fully funded · funds held','The goal was reached. Funds are still held and the supplier must declare fulfillment.'],
  Fulfilled:['Awaiting group approval','The supplier has declared fulfillment. Contributors should verify it for themselves before approving.'],
  Settled:['Paid to supplier','Contributors holding more than half the goal approved. Stellar released the funds to the named supplier.'],
  Refundable:['Refunds available','A required deadline was missed. Refunds are not automatic: each contributor must sign their own claim.'],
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
    participation=getVerifiedParticipation,create=createProtected,submit=submitProtectedAction,receiptLookup=readProtectedReceipt,makeTemporaryWallet=newTemporaryTestnetWallet,quoteStorage=prepareProtectedRestore,restoreStorage=submitProtectedRestore,openVault,enabledUsdc=USDC_PUBLIC_ENABLED,trustline=addOfficialUsdcTrustline,readUsdc=address=>readTestnetUsdc(address,{rpcServer:server})}={}) {
  const el=id=>doc.getElementById(id);
  const status=msg=>{el('protectedStatus').textContent=msg;};
  mountSupplierDiscovery(doc,host);
  const supplierRoute=host.location.pathname.replace(/\/$/,'')==='/supplier';
  let current,order,wallet,personal,draft,pending,pendingError,runBusy=false,loadId=0,allReceipts,temporary,finishTemporaryReview,storageQuote,vaultUI,trustCheckId=0,trustState,verifiedSnapshot;
  const thumb=value=>value?value.slice(0,6)+'…'+value.slice(-4):'';
  const node=(tag,text)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const disabled=msg=>!configured&&(status(msg??'Protected settlement is not configured in this build.'),true);
  function renderTerms(place,fields) {
    el(place).replaceChildren(...fields.flatMap(([label,value])=>[node('dt',label),node('dd',value)]));
  }
  function terms(order, manifest) {
    const {symbol}=termsAsset(manifest);
    return [
      ['Order',manifest.title],['Items and quantities',manifest.items.join('\n')],
      ['Supplier wallet',order.supplier],
      ['Group funding goal',amount(order.target,symbol)],
      ['Suggested share',manifest.share?amount(parseXlm(manifest.share),symbol):'No suggested share'],
      ['Fund by',localTime(order.funding_deadline??order.fundingDeadline)],
      ['Approve by',localTime(order.fulfillment_deadline??order.fulfillmentDeadline)],
      ['Settlement',manifest.version===4?
        'Supplier acceptance, full funding, supplier declaration, then '+v4PolicyCopy(manifest.policy)+'. Exact minimum: '+amount(approvalSummary(order.target,0n,0n,0n,manifest.policy).threshold,symbol)+'. '+dominanceText(manifest.policy):
        'Supplier acceptance, full funding, supplier declaration, then approval of more than half the goal. Exact minimum: '+amount(approvalSummary(order.target,0n).threshold,symbol)+'. One contributor above half can authorize alone.'],
      ...(manifest.version===4?[['Approval policy','V4 · '+v4PolicyCopy(manifest.policy)+' · immutable. Higher approval requirements can increase the risk of buyers withholding supplier payment.']]:[]),
      ['Refund policy','If funding or approval misses its deadline, each contributor must claim their own contribution with the original wallet. Refunds are not automatic.'],
      ['Supplier risk','If approvals are withheld or late, contributors can reclaim their money even after the supplier declares fulfillment. Sako does not verify delivery or arbitrate disputes.'],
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
  const validPending=saved=>['create','accept','contribute','declare_fulfillment','approve','refund','restore_storage','usdc_trustline'].includes(saved.action)&&
    Number.isSafeInteger(saved.expires)&&Number.isSafeInteger(saved.started);
  function renderPending() {
    el('protectedPending').hidden=!pending&&!pendingError;
    el('checkProtectedPending').disabled=!!pendingError;
    if(pendingError){
      el('pendingInfo').textContent=pendingError;
      el('pendingExplorer').removeAttribute('href');return;
    }
    if(!pending)return;
    el('pendingInfo').textContent='Sako is waiting for a confirmed Stellar result for '+pending.action.replaceAll('_',' ')+'. It will not retry blindly.';
    el('pendingExplorer').href=receiptUrl(pending.hash);
  }
  function loadPending() {
    try{pending=readPending(host,pendingKey,validPending);pendingError=undefined;}
    catch(error){pending=undefined;pendingError=error.message;}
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
  const localSigner=()=>temporary??vaultUI?.current();
  function renderTemporary() {
    el('temporaryWallet').hidden=!configured;
    el('temporarySetup').hidden=!!temporary;
    el('temporaryDetails').hidden=!temporary;
    el('createTemporaryWallet').disabled=runBusy||!!pending||!el('temporaryConsent').checked||!configured;
    el('fundTemporaryWallet').disabled=runBusy||!!pending||!temporary||temporary.funded;
    el('discardTemporaryWallet').disabled=runBusy||!!pending;
    el('protectedConnect').disabled=runBusy||!!localSigner();
    el('protectedDisconnect').hidden=!wallet||!!localSigner();
    el('protectedDisconnect').disabled=runBusy;
    vaultUI?.render();
    if (temporary) {
      el('temporaryAddress').value=temporary.address;
      el('protectedConnect').textContent='Temporary wallet · '+thumb(temporary.address);
    } else {
      el('temporaryAddress').value='';
      const saved=vaultUI?.current();
      if(saved)el('protectedConnect').textContent='Saved wallet · '+thumb(saved.address);
    }
  }
  function reviewTemporary(title,message,fields,confirmLabel) {
    if(finishTemporaryReview) return Promise.resolve(false);
    const dialog=el('temporaryDialog');
    const cancel=el('cancelTemporaryReview');
    const confirm=el('confirmTemporaryReview');
    const previous=doc.activeElement;
    el('temporaryReviewHeading').textContent=title;
    el('temporaryReviewMessage').textContent=message;
    confirm.textContent=confirmLabel;
    renderTerms('temporaryReviewDetails',fields);
    return new Promise(resolve=>{
      const timer=host.setTimeout(()=>close(false),45000);
      const close=answer=>{
        host.clearTimeout(timer);finishTemporaryReview=undefined;
        if(dialog.open&&typeof dialog.close==='function')dialog.close();
        else dialog.removeAttribute('open');
        previous?.focus?.();
        resolve(answer);
      };
      finishTemporaryReview=close;
      cancel.onclick=()=>close(false);
      confirm.onclick=()=>close(true);
      dialog.oncancel=e=>{e.preventDefault();close(false);};
      dialog.onclose=()=>{if(finishTemporaryReview===close)close(false);};
      if(typeof dialog.showModal==='function')dialog.showModal();
      else dialog.setAttribute('open',''); // deterministic DOM test environments
      cancel.focus();
    });
  }
  function confirmTemporarySignature(info) {
    const fields=[['Local testnet wallet',info.owner],['Maximum network fee',formatXlm(info.fee)+' test XLM']];
    if(info.policy!==undefined)fields.push(['Immutable approval policy',v4PolicyCopy(info.policy)]);
    if(info.orderId)fields.push(['Order contract',info.orderId]);
    if(info.supplier)fields.push(['Supplier wallet',info.supplier]);
    if(info.action==='restore_storage')fields.push(['Storage scope',info.entries.join(', ')]);
    if(info.action==='usdc_trustline')fields.push(['Official Circle Testnet issuer',USDC_TESTNET_ISSUER],['Receive limit',USDC_TRUST_LIMIT+' test USDC']);
    if(info.amount!==undefined)fields.push([info.action==='create'?'Group target (not charged now)':'Amount',amount(info.amount,info.asset)]);
    const message=info.action==='accept'?'Accepting fixes your agreement. Even after delivery, payment requires sufficient buyer approval before the final deadline. If that fails, buyers can reclaim contributions; there is no arbitrator.':info.action==='contribute'?'Contributions set financial voting weight, not headcount. '+dominanceText(info.policy??0)+' Refunds require this wallet and an individual claim.':info.action==='refund'?'This claims only your remaining contribution. Check the amount and maximum network fee.':info.action==='usdc_trustline'?'No USDC is moved. Creating a trustline may increase the minimum test XLM reserve.':info.action==='restore_storage'?'Storage only. This cannot pay the supplier, move contributions or claim a refund.':'Only Stellar Testnet will be used. Check the action and maximum fee before signing.';
    return reviewTemporary(info.label,message,fields,'Sign testnet transaction');
  }
  function endTemporary() {
    if(!temporary)return;
    temporary.retire();
    temporary=wallet=personal=trustState=undefined;trustCheckId++;
    el('temporaryConsent').checked=false;
    el('temporaryFundingState').textContent='Not funded yet.';
    el('protectedConnect').textContent='Connect testnet wallet';
    el('approvalAck').checked=false;
    renderTemporary();
    renderActions();
  }
  async function withTemporaryApproval(expected,perform) {
    const session=localSigner();
    if(!session)return perform();
    session.arm(expected);
    try{return await perform();}finally{session.disarm();}
  }
  return await start();

  async function start() {
    allReceipts=getStore(host,receiptKey,{});
    loadPending();
    host.addEventListener('storage',e=>{if(e.key===pendingKey||e.key===null){loadPending();renderTemporary();renderActions();}});
    el('protectedConfig').hidden=configured;
    el('settlementAssetChoice').hidden=!enabledUsdc;
    const picked=el('settlementAsset');
    const policyChoice=el('approvalPolicyChoice'), policy=el('approvalPolicy');
    policyChoice.hidden=false;
    picked.disabled=!enabledUsdc;
    picked.onchange=()=>{
      policyChoice.hidden=picked.value==='USDC';policy.disabled=policyChoice.hidden;if(policy.disabled)policy.value='';
      el('groupTargetUnit').textContent='Group target in test '+picked.value;
      el('protectedAssetHint').textContent=picked.value==='USDC'?
        'Official Circle USDC on Stellar Testnet. Participant wallets need a USDC trustline and test XLM for fees.':
        'XLM is selected. Have your supplier’s public Stellar Testnet wallet ready.';
    };
    const usdcWallet=el('protectedUsdcWallet');
    usdcWallet.hidden=!enabledUsdc;
    el('checkUsdcTrustline').onclick=()=>busy(async()=>{
      if(!enabledUsdc||pending)return;
      const signer=await connectWallet();
      await checkUsdcWallet(signer.publicKey());
    });
    el('addUsdcTrustline').onclick=()=>busy(async()=>{
      if(!enabledUsdc||pending||trustState?.status!=='missing')return;
      assertNoPending(host);
      const expected=trustState, signer=await connectWallet(true);
      if(expected.address!==signer.publicKey())throw Error('The wallet changed. Check its Testnet USDC trustline again.');
      const session=localSigner();
      if(!session){
        const accepted=await reviewTemporary('Review USDC Testnet trustline',
          'No USDC is moved. Creating a trustline may increase the wallet’s minimum test XLM reserve.',
          [['Wallet',expected.address],['Official Circle Testnet issuer',USDC_TESTNET_ISSUER],
           ['Receive limit',USDC_TRUST_LIMIT+' test USDC'],['Maximum fee',amount(BigInt(USDC_TRUST_FEE))]],'Continue to Testnet wallet');
        if(!accepted)return;
        const active=await connectWallet(true);
        if(active.publicKey()!==expected.address||localSigner())throw Error('The wallet changed. Review again before signing.');
      }
      const perform=()=>trustline(signer,txOptions('usdc_trustline',undefined,undefined,expected.address));
      const result=session?await withTemporaryApproval({action:'usdc_trustline',asset:'USDC'},perform):await perform();
      await finalize(result);
    });
    vaultUI=mountWalletVault(doc,host,{
      enabled:configured,run:busy,review:reviewTemporary,confirmSignature:confirmTemporarySignature,
      canUse:()=>!temporary&&!pending,busy:()=>runBusy,
      openVault:openVault??((record,passphrase,opts)=>openProtectedVault(record,passphrase,{...opts,enabledUsdc})),
      ready:async()=>{await connectWallet();await refresh();renderSaved();},
      changed:active=>{
        wallet=personal=trustState=undefined;trustCheckId++;el('approvalAck').checked=false;
        el('protectedConnect').textContent='Connect testnet wallet';
        clearStorageQuote();renderTemporary();renderActions();renderSaved();
      },
    });
    renderTemporary();
    el('temporaryConsent').onchange=renderTemporary;
    el('createTemporaryWallet').onclick=()=>busy(async()=>{
      if(disabled()||temporary||pending||!el('temporaryConsent').checked)return;
      if(vaultUI?.current())throw Error('Lock the saved wallet before creating a temporary wallet.');
      if(host.isSecureContext===false)throw Error('Use the HTTPS Sako site to create a temporary wallet.');
      temporary=makeTemporaryWallet({confirm:confirmTemporarySignature,enabledUsdc});
      wallet=undefined;personal=undefined;el('approvalAck').checked=false;
      renderTemporary();
      status('Temporary testnet wallet created. Fund it separately when ready. Keep this tab open.');
      el('fundTemporaryWallet').focus();
    });
    el('fundTemporaryWallet').onclick=()=>busy(async()=>{
      if(!temporary||temporary.funded||pending)return;
      const session=temporary;
      el('temporaryFundingState').textContent='Checking this public address with Stellar Testnet…';
      try{
        await session.confirmFunding();
        if(temporary!==session)return;
        el('temporaryFundingState').textContent='Ready · funded with test XLM. This tab holds the only copy of the signing key.';
      }catch(error){if(temporary===session)el('temporaryFundingState').textContent='Funding not verified.';throw error;}
      await connectWallet();
      await refresh();renderSaved();
      status('Temporary wallet funded and connected on Stellar Testnet. Nothing was signed.');
    });
    el('discardTemporaryWallet').onclick=()=>busy(async()=>{
      if(!temporary||pending)return;
      if(!await reviewTemporary('Discard this temporary wallet?', 'You will lose access to this testnet account, its balance, and any refundable contributions. This cannot be undone.',[],'Discard wallet'))return;
      endTemporary();
      await refresh();renderSaved();status('Temporary wallet discarded. Public orders remain viewable.');
    });
    el('copyTemporaryAddress').onclick=()=>busy(async()=>{
      if(!temporary)return;
      try {await host.navigator.clipboard.writeText(temporary.address);status('Public testnet address copied.');}
      catch{el('temporaryAddress').focus();el('temporaryAddress').select();status('Copy the selected public testnet address.');}
    });
    el('protectedConnect').onclick=()=>busy(async()=>{await connectWallet();await refresh();renderSaved();status('Wallet connected on Stellar Testnet. Nothing was signed.');});
    el('protectedDisconnect').onclick=()=>busy(async()=>{
      if(!wallet||localSigner())return;
      wallet=personal=trustState=undefined;trustCheckId++;
      el('approvalAck').checked=false;
      el('protectedConnect').textContent='Connect testnet wallet';
      clearStorageQuote();renderTemporary();renderActions();renderSaved();
      status('Wallet disconnected from Sako. Public data and saved transaction references are still available.');
      el('protectedConnect').disabled=false;
      el('protectedConnect').focus();
    });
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
        draft=validateDraft(new host.FormData(e.currentTarget),{enabledUsdc});
        renderTerms('reviewTerms',terms(draft,draft.manifest));
        el('createProtected').hidden=true;el('reviewProtected').hidden=false;status('Review the fixed payment terms before you sign.');
        el('signCreateProtected').focus();
      } catch(err){status(err.message);}
    };
    el('editProtected').onclick=()=>{el('reviewProtected').hidden=true;el('createProtected').hidden=false;draft=null;status('');};
    el('signCreateProtected').onclick=()=>busy(async()=>{
      if(disabled()||!draft||pending)return;
      assertNoPending(host);
      const savedDraft=draft;
      if(savedDraft.fundingDeadline<=Math.floor(Date.now()/1000)+45)throw Error('Funding deadline is too close. Edit the terms and review them again.');
      const signer=await connectWallet(true);
      if(draft!==savedDraft||current)throw Error('The open screen changed; review the new order again.');
      if(signer.publicKey()===savedDraft.supplier)throw Error('The organizer and supplier need different testnet wallets.');
      status('Review the new protected order in your wallet.');
      const perform=()=>create(signer,savedDraft,txOptions('create',null,savedDraft.manifest));
      const result=localSigner()?await withTemporaryApproval({action:'create',...savedDraft,amount:savedDraft.target,asset:termsAsset(savedDraft.manifest).symbol,digest:await hashManifest(savedDraft.manifest)},perform):await perform();
      await finalize(result);
    });
    el('saveProtected').onclick=()=>{if(current&&order&&save(current,order)){renderSaved();status('Saved in this browser.');}else status('Couldn’t save in this browser. Copy the link instead.');};
    el('shareProtected').onclick=()=>busy(async()=>{
      if(!current||!order)return;
      const url=new URL('/protected'+protectedFragment(current),host.location.origin).href;
      try {await host.navigator.clipboard.writeText(url);el('protectedCopyFallback').hidden=true;status('Order link copied. No wallet is needed to view it.');}
      catch {const field=el('protectedShareText');el('protectedCopyFallback').hidden=false;field.value=url;field.focus();field.select();status('Copy the selected order link.');}
    });
    el('shareSettlementSummary').onclick=()=>busy(async()=>{
      const snap=verifiedSnapshot,link=current;
      if(!snap||!link||!order||Date.now()-snap.readAt>60_000) {
        status('Refresh Stellar data before copying a verified summary.');return;
      }
      const url=new URL('/protected'+protectedFragment(link),host.location.origin).href;
      const {symbol,paid,held,refunded,threshold,remaining,stage,next,readAt}=snap;
      const summary=[
        'Sako · '+link.manifest.title+' (Stellar Testnet; no real money)',
        'Order state: '+stage+' · read completed '+new Date(readAt).toISOString(),
        'Supplier: '+order.supplier,
        'Group goal: '+amount(order.target,symbol)+'; funded: '+amount(order.funded,symbol),
        'Recorded principal: '+amount(held,symbol)+' held, '+amount(paid,symbol)+' paid to supplier, '+amount(refunded,symbol)+' refunded.',
        'Funding deadline (UTC): '+utcTime(order.funding_deadline),
        'Fulfillment/approval deadline (UTC): '+utcTime(order.fulfillment_deadline),
        link.manifest.version===4?'Approval rule: '+v4PolicyCopy(link.manifest.policy)+'; minimum '+amount(threshold,symbol)+'. '+dominanceText(link.manifest.policy):'Approval rule: strictly over half of the target (contribution-weighted); minimum '+amount(threshold,symbol)+'. A single wallet above half may authorize payout alone.',
        'Recorded approval weight: '+amount(order.approval_weight,symbol)+
          (order.status==='Refundable'||order.status==='Settled'?'; approval closed.':'; '+amount(remaining,symbol)+' remaining.'),
        'Next step: '+next,
        'Terms are fixed. If a required deadline is missed, each eligible contributor must claim their own refund using their original wallet; no automatic refund or independent delivery guarantee.',
        'Snapshot only; verify the latest state and terms at '+url,
      ].join('\n');
      try {
        await host.navigator.clipboard.writeText(summary);
        if(verifiedSnapshot===snap&&current===link){
          el('settlementCopyFallback').hidden=true;status('Verified order snapshot copied. The link opens current Stellar data.');
        }
      } catch {
        if(verifiedSnapshot!==snap||current!==link)return;
        const field=el('settlementShareText');el('settlementCopyFallback').hidden=false;
        field.value=summary;field.focus();field.select();status('Copy the selected order snapshot.');
      }
    });
    el('supplierAccept').onclick=()=>act('accept');
    el('supplierFulfill').onsubmit=e=>{e.preventDefault();return act('declare_fulfillment',new host.FormData(e.currentTarget).get('reference'));};
    el('contributeProtected').elements.amount.oninput=renderProjectedWeight;
    el('contributeProtected').onsubmit=e=>{e.preventDefault();return act('contribute',parseXlm(new host.FormData(e.currentTarget).get('amount')));};
    el('approvalAck').onchange=()=>{el('approveProtected').disabled=!el('approvalAck').checked||runBusy||!!pending;};
    el('approveProtected').onclick=()=>{if(el('approvalAck').checked)return act('approve');};
    el('claimProtected').onclick=()=>{if(personal?.paid>0n)return act('refund',personal.paid);};
    el('quoteRestore').onclick=()=>busy(async()=>{
      if(!current||pending||disabled())return;
      const link=current;
      clearStorageQuote();
      const signer=await connectWallet(true);
      if(link!==current)throw Error('The open order changed. Open it again before checking storage.');
      const source=signer.publicKey();
      const participant=el('restoreScope').value==='participant'?source:undefined;
      const plan=await quoteStorage({orderId:link.id,source,participant,version:link.manifest.version,...(link.manifest.version===4?{v4WasmHash:V4_WASM_HASH}:{})});
      if(link!==current||source!==wallet?.publicKey())return;
      const msg=el('restoreMessage');
      if(plan.kind!=='archive-restore'){
        msg.textContent=plan.kind==='readable'?'This record is currently readable. No recovery is needed.':
          plan.kind==='not-recorded'?'No contribution is recorded for this wallet. Nothing needs recovery.':
          'Stellar couldn’t verify storage status. No transaction was prepared.';
        return;
      }
      storageQuote={plan,link};
      renderTerms('restoreTerms',[
        ['Network',plan.network],['Storage scope',plan.entries.join(', ')],
        ['Maximum requested fee',formatXlm(BigInt(plan.feeStroops))+' test XLM'],
        ['Quote expires',localTime(plan.expiresAt)],
      ]);
      el('restoreReview').hidden=false;
      msg.textContent='Storage recovery only. Review the scope and fee before signing.';
      el('confirmRestore').focus();
    });
    el('confirmRestore').onclick=()=>busy(async()=>{
      const reviewed=storageQuote;
      if(!reviewed||reviewed.link!==current||pending)return;
      assertNoPending(host);
      const signer=await connectWallet(true);
      if(reviewed!==storageQuote||reviewed.link!==current||reviewed.plan.source!==signer.publicKey())
        throw Error('The order or wallet changed. Request a fresh storage quote.');
      const perform=()=>restoreStorage(reviewed.plan,{
        signer,authorize:async plan=>storageQuote===reviewed&&reviewed.plan===plan&&current===reviewed.link,
        ...txOptions('restore_storage',reviewed.link.id,reviewed.link.manifest),
      });
      const result=localSigner()?await withTemporaryApproval({action:'restore_storage',orderId:reviewed.link.id,
        asset:termsAsset(reviewed.link.manifest).symbol,hash:reviewed.plan.hash,entries:reviewed.plan.entries},perform):await perform();
      clearStorageQuote();
      await finalize(result);
    });
    el('cancelRestore').onclick=()=>{clearStorageQuote();el('restoreMessage').textContent='Storage recovery canceled. Nothing was sent.';};
    el('restoreScope').onchange=()=>{clearStorageQuote();el('restoreMessage').textContent='';};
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
    host.addEventListener('pagehide',()=>{host.clearInterval(timer);finishTemporaryReview?.(false);endTemporary();});
    host.addEventListener('pageshow',e=>{if(e.persisted)load();});
    const timer=host.setInterval(()=>{if(!runBusy&&!doc.hidden&&current)refresh().catch(()=>{});},20000);
    await load();
  }
  function clearStorageQuote(){
    storageQuote=undefined;
    el('restoreReview').hidden=true;
    el('restoreTerms').replaceChildren();
  }
  async function load({preserveStatus=false}={}) {
    loadId++;
    current=order=personal=draft=undefined;
    invalidateSummary('Waiting for current Stellar data.');
    clearStorageQuote();el('storageRecovery').hidden=true;el('restoreMessage').textContent='';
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
    if(!configured||(!enabledUsdc&&current.manifest.version===3))return;
    el('storageRecovery').hidden=false;
    try {await refresh();} catch(err){status(err.message);}
  }
  async function connectWallet(expectSame=false) {
    const before=wallet?.publicKey();
    const local=localSigner();
    if(local&&!local.funded)throw Error(temporary?
      'Fund the temporary testnet wallet first. Existing Varial wallets can still connect after you discard it.':
      'Check funding for the unlocked testnet wallet first. You can lock it and use Varial instead.');
    const signer=await connectTestnetWallet(local?.provider??provider);
    if(local&&local!==localSigner())throw Error('The local wallet locked. Unlock or reconnect before signing.');
    wallet=signer;el('protectedConnect').textContent=(temporary?'Temporary wallet · ':local?'Saved wallet · ':'Connected · ')+thumb(wallet.publicKey());
    if(before!==wallet.publicKey()){personal=trustState=undefined;trustCheckId++;el('approvalAck').checked=false;clearStorageQuote();}
    if(expectSame&&before&&before!==wallet.publicKey()){
      renderActions();
      throw Error('Wallet changed. Check the actions for this wallet before signing again.');
    }
    return signer;
  }
  function invalidateSummary(message) {
    verifiedSnapshot=undefined;
    el('shareSettlementSummary').disabled=true;
    el('settlementCopyFallback').hidden=true;
    el('settlementShareText').value='';
    el('settlementCheckedAt').textContent=message;
    el('settlementNext').textContent=message;
  }
  function renderSettlement(order,manifest) {
    const snap=settlementSnapshot(order,manifest,Date.now());
    verifiedSnapshot=snap;
    el('settlementHeld').textContent=amount(snap.held,snap.symbol);
    el('settlementPaid').textContent=amount(snap.paid,snap.symbol);
    el('settlementRefunded').textContent=amount(snap.refunded,snap.symbol);
    el('settlementRecipient').textContent=order.supplier;
    el('settlementFundingDeadline').textContent=utcTime(order.funding_deadline);
    el('settlementApprovalDeadline').textContent=utcTime(order.fulfillment_deadline);
    el('settlementCheckedAt').textContent='Stellar Testnet read completed '+new Date(snap.readAt).toISOString()+'. Refresh before acting.';
    el('shareSettlementSummary').disabled=false;
    el('settlementNext').textContent=snap.next;
  }
  function renderSettlementNext() {
    if(!verifiedSnapshot||!order)return;
    const snap=verifiedSnapshot,w=wallet?.publicKey(),supplier=w===order.supplier;
    let next=snap.next;
    const open=!['Settled','Refundable'].includes(order.status);
    if(pending||pendingError)next='A previous transaction needs checking. Reconcile it before taking another action.';
    else if(w&&supplier&&order.status==='AwaitingAcceptance')
      next='Your wallet is the named supplier. Review the fixed terms, then accept only if they work for you.';
    else if(w&&supplier&&order.status==='Funded')
      next='Your wallet is the named supplier. Declare fulfillment only after providing what the group agreed to buy.';
    else if(w&&!supplier&&personal&&order.status==='Collecting')
      next='Your wallet can contribute. Review your share, the approval rule and deadlines before signing.';
    else if(w&&!supplier&&personal&&order.status==='Fulfilled'&&personal.paid>0n&&!personal.approved)
      next='Your wallet can approve. Check fulfillment first: your approval may trigger payment.';
    else if(w&&!supplier&&personal&&order.status==='Refundable'&&snap.held>0n)
      next=personal.paid>0n?'Your wallet can claim '+amount(personal.paid,snap.symbol)+'. The refund is not automatic.':'No remaining claim was recorded for this wallet.';
    else if(!w&&(open||snap.held>0n))next+=' Connect the relevant wallet to see your actions.';
    else if(w&&!supplier&&!personal&&(open||snap.held>0n))next+=' Your wallet’s participation is not verified; refresh before acting.';
    el('settlementNext').textContent=next;
  }
  async function refresh() {
    if(!current||!configured)return;
    const link=current,ticket=++loadId;
    personal=undefined;
    invalidateSummary('Refreshing from Stellar Testnet; previous values may be outdated.');
    try {
      const latest=await lookup(link,{enabledUsdc});
      if(link!==current||ticket!==loadId)return;
      order=latest;
      const {symbol}=termsAsset(link.manifest);
      el('contributionUnit').textContent='Contribution in test '+symbol;
      el('viewProtected').hidden=false;
      el('protectedOrderName').textContent=link.manifest.title;
      el('protectedFunding').textContent=formatXlm(order.funded)+' / '+amount(order.target,symbol);
      el('protectedApproval').textContent=formatXlm(order.approval_weight)+' / '+amount(order.target,symbol);
      const {threshold,remaining}=approvalSummary(order.target,order.approval_weight,0n,0n,policyOf(link.manifest));
      el('approvalThreshold').textContent='Minimum approval: '+amount(threshold,symbol)+'.';
      el('approvalRemaining').textContent=order.status==='Settled'?'Approval threshold met. Payment completed.':order.status==='Refundable'?'Approval is closed. Refunds are now the applicable path.':amount(remaining,symbol)+' more approval needed ('+policyText(policyOf(link.manifest))+').';
      el('approvalWeightHint').textContent='Approval follows money contributed, not headcount. '+dominanceText(policyOf(link.manifest));
      el('supplierPolicyRisk').textContent='Full funding reserves the money but does not guarantee your payment. Declare fulfillment after the group has what it agreed to buy. Buyers must meet the '+policyText(policyOf(link.manifest))+' approval requirement before the approval deadline.';
      el('contributionWeightHint').textContent='Your contribution determines your approval weight. '+dominanceText(policyOf(link.manifest));
      el('protectedMeter').value=percentage(order.funded,order.target);
      el('protectedRaisedLine').textContent=order.status==='Collecting'?
        amount(order.target-order.funded,symbol)+' to go · '+timeLeft(order.funding_deadline):
        order.funded===order.target?'Funding target reached.':'Group goal not yet reached.';
      const [title,copy]=state[order.status];
      const refundedAll=order.status==='Refundable' && order.funded>0n && order.refunded===order.funded;
      el('v2Stage').textContent=refundedAll?'All contributions refunded':title;
      el('protectedPhase').textContent=refundedAll?'Every recorded contribution has been claimed. No further refund is available.':order.status==='Settled'&&link.manifest.version===4?'The immutable '+v4PolicyCopy(link.manifest.policy).toLowerCase()+' was met. Stellar released the funds to the named supplier.':copy;
      renderTerms('viewTerms',terms(order,link.manifest));
      const proof=hex(order.fulfillment_hash);
      el('protectedProof').textContent=proof?'Fulfillment fingerprint on Stellar: '+proof:'No fulfillment declaration recorded.';
      el('verifyFulfillment').hidden=!proof;
      el('protectedFreshness').textContent='Verified against Stellar Testnet in this view.';
      renderSettlement(order,link.manifest);
      el('inspectProtected').href='https://stellar.expert/explorer/testnet/contract/'+link.id;
      const activeWallet=wallet?.publicKey();
      let result;
      if(symbol==='USDC'&&activeWallet&&enabledUsdc)await checkUsdcWallet(activeWallet);
      if(activeWallet)try {result=await participation(link.id,activeWallet);}catch{/* unverified, never zero */}
      if(link!==current||ticket!==loadId||activeWallet!==wallet?.publicKey())return;
      personal=result;renderActions();rememberedReceipt();
    } catch(err) {
      if(link===current&&ticket===loadId) {
        order=personal=undefined;invalidateSummary('Unable to verify a current snapshot.');renderActions();
        el('protectedFreshness').textContent='Unable to verify current Stellar state. Financial actions are disabled.';
        el('viewProtected').hidden=true;
      }
      throw err;
    }
  }
  async function checkUsdcWallet(address){
    if(!enabledUsdc)return;
    const ticket=++trustCheckId;
    trustState=undefined;
    el('protectedUsdcBalance').textContent='Checking the official Testnet USDC trustline…';
    renderActions();
    let result;
    try {result=await readUsdc(address);}
    catch {result={status:'unavailable'};}
    if(ticket!==trustCheckId||address!==wallet?.publicKey())return;
    trustState={...result,address};
    renderActions();
    return result;
  }
  function renderUsdcWallet(){
    if(!enabledUsdc)return;
    const currentWallet=wallet?.publicKey();
    const info=trustState?.address===currentWallet?trustState:undefined;
    el('checkUsdcTrustline').disabled=runBusy||!!pending;
    el('addUsdcTrustline').disabled=runBusy||!!pending||!currentWallet||info?.status!=='missing';
    if(info){
      const messages={
        authorized:()=>amount(info.spendable,'USDC')+' spendable · '+amount(info.receivable,'USDC')+' receive capacity',
        unauthorized:()=>'This trustline is not authorized for transfers. Check issuer status in Stellar Lab.',
        missing:()=>'This wallet has no official USDC trustline. Create it before you receive or send USDC.',
        unavailable:()=>'The USDC trustline could not be verified. Refresh and try again.',
      };
      el('protectedUsdcBalance').textContent=messages[info.status]?.()??messages.unavailable();
    }else if(!currentWallet){
      el('protectedUsdcBalance').textContent='Connect a Testnet wallet to check its USDC trustline.';
      el('usdcTrustReceipt').hidden=true;
    }
  }
  function renderProjectedWeight() {
    const out=el('projectedVotingWeight');
    const input=el('contributeProtected').elements.amount;
    out.textContent='';
    if(!order||!personal||!wallet||el('contributeProtected').hidden||!input.value.trim())return;
    const symbol=current?.manifest?.asset??'XLM';
    try {
      const additional=parseXlm(input.value);
      if(additional<=0n||additional>order.target-order.funded)return;
      const summary=approvalSummary(order.target,order.approval_weight,personal.paid,additional,policyOf(current.manifest));
      out.textContent='After this contribution, your wallet would account for '+summary.percent+' of the target ('+amount(summary.weight,symbol)+'). '+(summary.dominant?'You alone could meet the approval threshold after full funding and the supplier’s declaration.':'You alone would not meet the approval threshold.');
      out.classList.toggle('weight-warning',summary.dominant);
    } catch {/* Invalid amount is handled by the existing form and signing guards. */}
  }
  function renderActions() {
    renderUsdcWallet();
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
      progressCopy(personal.paid,current?.manifest?.share,current?.manifest?.asset??'XLM')+(personal.approved?' · approval is recorded.':'');
    const symbol=current?.manifest?.asset??'XLM';
    const weight=el('personalVotingWeight');
    weight.hidden=!order||!w||supplier||!personal||order.status==='Settled'||order.status==='Refundable';
    weight.textContent='';
    if(!weight.hidden) {
      const summary=approvalSummary(order.target,order.approval_weight,personal.paid,0n,policyOf(current.manifest));
      weight.textContent='Your wallet’s approval weight: '+summary.percent+' of the target ('+amount(summary.weight,symbol)+'). '+(summary.dominant?'Your wallet alone can meet the threshold after full funding and the supplier’s declaration.':'Your wallet alone cannot meet the threshold.');
      weight.classList.toggle('weight-warning',summary.dominant);
    }
    el('supplierRisk').hidden=!order||!supplier||!['AwaitingAcceptance','Collecting','Funded','Fulfilled'].includes(order.status);
    el('refundHelp').hidden=!order||supplier||order.status!=='Refundable';
    const fullyRefunded=order?.status==='Refundable'&&order.funded>0n&&order.refunded===order.funded;
    el('refundHelp').textContent=fullyRefunded?'All recorded contributions have been returned. No further refund claims remain.':!w?'Refunds must be claimed using the same wallet that contributed. Connect or unlock it to check your share.':pending?'A transaction is unresolved. Check its status before trying again.':!personal?'Your refundable amount could not be verified. Refresh Stellar data, or check storage recovery if unavailable.':personal.paid===0n?'There is no remaining refundable contribution for this wallet. It may have already been claimed.':'Use Claim my refund below. Refunds return to this wallet, not the organizer. Test XLM is needed for network fees.';
    if(!refund.hidden)el('protectedRefundAmount').textContent='You can claim '+amount(personal.paid,symbol)+'.';
    renderProjectedWeight();
    renderSettlementNext();
    el('signCreateProtected').disabled=!!pending||runBusy;
  }
  async function busy(fn) {
    if(runBusy)return;
    runBusy=true;renderTemporary();renderActions();
    try{await fn();}catch(err){status(err?.message??'Couldn’t finish this step. Try refreshing.');}
    finally{runBusy=false;renderTemporary();renderActions();}
  }
  function txOptions(action, orderId, manifest, sourceWallet) {
    return {
      enabledUsdc,
      async onPending(hash,expires) {
        const candidate={hash,expires,action,orderId,manifest,sourceWallet,started:Math.floor(Date.now()/1000)};
        await writePending(host,pendingKey,candidate);
        pending=candidate;renderPending();
      },
      async onFinal(result){if(result.status==='FAILED')await clearPending(result.txHash);},
    };
  }
  async function clearPending(hash) {
    await removePending(host,pendingKey,hash,validPending);loadPending();
  }
  async function act(action,payload) {
    return busy(async()=>{
      if(!order||!current||pending||disabled())return;
      assertNoPending(host);
      const link=current;
      const signer=await connectWallet(true);
      if(link!==current)throw Error('The open order changed. Review it before submitting.');
      status('Review this protected '+action.replaceAll('_',' ')+' in your testnet wallet.');
      const perform=()=>submit(signer,link,action,payload,txOptions(action,link.id,link.manifest));
      const expected=localSigner()?{
        action,orderId:link.id,supplier:order.supplier,manifest:link.manifest,asset:termsAsset(link.manifest).symbol,
        amount:typeof payload==='bigint'?payload:undefined,
        digest:action==='accept'?await hashManifest(link.manifest):action==='declare_fulfillment'?await hashProgressNote(payload):undefined,
      }:null;
      const result=expected?await withTemporaryApproval(expected,perform):await perform();
      if(action==='contribute')el('contributeProtected').reset();
      if(action==='approve')el('approvalAck').checked=false;
      if(action==='declare_fulfillment')el('supplierFulfill').reset();
      await finalize(result);
    });
  }
  async function finalize(result) {
    if(!pending||result.status!=='SUCCESS')throw Error('Stellar did not report this submission as successful.');
    const record=pending;matchingReceipt(result,record.hash);
    if(record.action==='usdc_trustline'){
      await clearPending(record.hash);
      el('usdcTrustReceipt').href=receiptUrl(record.hash);
      el('usdcTrustReceipt').hidden=false;
      const refreshed=record.sourceWallet===wallet?.publicKey()?await checkUsdcWallet(record.sourceWallet):undefined;
      status(refreshed?.status==='authorized'?'Official USDC Testnet trustline confirmed.':'Trustline transaction confirmed. Check the wallet’s current trustline authorization before contributing.');
      return;
    }
    const id=record.action==='create'?createdOrderId(result):record.orderId;
    const link={id,manifest:record.manifest};
    if(record.action==='create') {
      const path='/protected'+protectedFragment(link);
      if(!save(link,draft??{}))throw Error('Stellar confirmed the order but this browser could not save it. Check the transaction to recover its link.');
      host.history.pushState(null,'',path);
    }
    rememberReceipt(id,record.action,record.hash);await clearPending(record.hash);
    status('Confirmed on Stellar Testnet. The receipt is available.');
    if(record.action==='create'){await load({preserveStatus:true});}
    else if(current?.id===id) {
      if(record.action==='restore_storage'){
        try {
          await refresh();
          if(order)save(link,order);
          renderSaved();
          status(personal?'Storage-only transaction confirmed. Order and wallet records were rechecked; no payment was made.':
            'Storage-only transaction confirmed. Your wallet record is not yet verified. Refresh before taking any financial action.');
        } catch {
          status('Storage-only transaction confirmed. The order could not yet be verified. Refresh before taking any financial action.');
        }
      } else {
        await refresh();
        if(order)save(link,order);
        renderSaved();
      }
    }
  }
  async function reconcile() {
    if(!pending||disabled())return;
    const record=pending;
    const result=matchingReceipt(await receiptLookup(record.hash),record.hash);
    if(pending?.hash!==record.hash)return;
    if(result.status==='SUCCESS')return finalize(result);
    if(result.status==='FAILED') {await clearPending(record.hash);status('Stellar recorded a failed transaction. Check the order before retrying.');return;}
    if(expiredWithinRetainedHistory(result,record.expires,record.started)) {
      await clearPending(record.hash);status('The transaction expired without appearing in retained Stellar records. Refresh the order before retrying.');return;
    }
    status('Stellar has not confirmed the outcome yet. Wait, then check again.');
  }
}

if(typeof window!=='undefined')mountProtected(document,window);
