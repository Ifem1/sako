import {Keypair, StrKey, xdr} from '@stellar/stellar-sdk';
import {discoverWalletOrders} from './wallet-discovery.mjs';
import {server} from './network.mjs';
import {USDC_PUBLIC_ENABLED, readTestnetUsdc} from './protected-assets.mjs';
import {formatXlm} from './order-read.mjs';

import {getVerifiedOrder as legacyRead, getVerifiedParticipation, parseProtectedFragment as legacyParse, protectedFragment as legacyFragment, receiptUrl} from './protected-network.mjs';
import {V4_WASM_HASH} from './protected-v4-code.mjs';
import {readOrder as v4Read,parseProtectedFragment as v4Parse,protectedFragment as v4Fragment,POLICY_LABELS} from './sdk/v4.mjs';

function parseProtectedFragment(fragment){
  // Inspect version only to dispatch; the selected decoder validates the entire
  // link. Never accept an invalid V4 manifest through the older decoder.
  let version;
  if(typeof fragment==='string'&&fragment.startsWith('#order=')&&fragment.length<=6000){
    try{version=JSON.parse(decodeURIComponent(fragment.slice(7)))?.manifest?.version;}catch{}
  }
  return version===4?v4Parse(fragment):legacyParse(fragment);
}
const protectedFragment=row=>row?.manifest?.version===4?v4Fragment(row):legacyFragment(row);
const getVerifiedOrder=row=>row?.manifest?.version===4?v4Read(row,{wasmHash:V4_WASM_HASH}):legacyRead(row);
const versionLabel=order=>order?.contractVersion===4?'Protected V4':'Protected';
const policyDetail=order=>order?.contractVersion===4&&Number.isInteger(order.policy)&&POLICY_LABELS[order.policy]&&typeof order.minimumApproval==='bigint'
  ?' · '+POLICY_LABELS[order.policy]+' · minimum '+amountLabel(order.minimumApproval,'XLM')+' approved': '';


const amountLabel=(value,asset)=>formatXlm(value)+' test '+(asset==='USDC'?'USDC':'XLM');

const books = {
  links: 'sako.testnet.protected.saved',
  receipts: 'sako.testnet.protected.receipts',
  inspectedAddress: 'sako.workspace.publicAddress',
  remember: 'sako.workspace.rememberPublicAddress',
};
const txHash = /^[a-fA-F0-9]{64}$/;
const liveOrigin = 'https://sako-group-orders.vercel.app';
const isPublicKey = value => typeof value === 'string' && StrKey.isValidEd25519PublicKey(value);
const get = (host,key) => { try { return host.localStorage.getItem(key); } catch { return null; } };
const set = (host,key,value) => { try { host.localStorage.setItem(key,value); return true; } catch { return false; } };
const remove = (host,key) => { try { host.localStorage.removeItem(key); return true; } catch { return false; } };
const read = (host,key) => { try { return JSON.parse(get(host,key)); } catch { return null; } };
const prefsRemember = host => get(host,books.remember)==='1';
const savedAddress = host => { const value=get(host,books.inspectedAddress); return prefsRemember(host)&&isPublicKey(value)?value:''; };
const hrefFor = (row, supplier=false) => (supplier?'/supplier':'/protected')+protectedFragment(row);
const familiarActions = {
  create:'Order created', accept:'Supplier accepted', contribute:'Contribution recorded',
  fulfill:'Fulfillment declared', approve:'Approval or payout', refund:'Refund recorded',
};
const states = {
  AwaitingAcceptance:'Waiting for supplier acceptance', Collecting:'Collecting',
  Funded:'Fully funded · funds held', Fulfilled:'Awaiting group approval',
  Settled:'Paid to supplier', Refundable:'Refund window open',
};
const hasFinishedRefunds=order=>order.status==='Refundable'&&order.funded>0n&&order.refunded===order.funded;
const protectedPhase=order=>hasFinishedRefunds(order)?'All contributions refunded':states[order.status]??'Current state unavailable';


export function protectedLinks(host) {
  const entries=read(host,books.links);
  if (!Array.isArray(entries)) return [];
  const seen=new Set();
  return entries.slice(0,30).flatMap(entry=>{
    try {
      const parsed=parseProtectedFragment(entry.fragment);
      if (parsed.id!==entry.id || seen.has(parsed.id)) return [];
      seen.add(parsed.id);
      return [parsed];
    } catch { return []; }
  });
}
export function savedReceipts(host) {
  const entries=read(host,books.receipts);
  if (!entries || typeof entries!=='object' || Array.isArray(entries)) return [];
  return Object.entries(entries).slice(-30).reverse().flatMap(([id,entry])=>{
    if (!StrKey.isValidContract(id) || !txHash.test(entry?.hash??'')) return [];
    return [{id, hash:entry.hash.toLowerCase(), label:familiarActions[entry.action]??'Confirmed transaction'}];
  });
}
export function decodeInvite(value,origin) {
  let url;
  try { url=new URL(value); } catch { throw Error('Paste the full Sako order link.'); }
  if (url.username || url.password || (url.origin!==origin && url.origin!==liveOrigin)) throw Error('This is not a Sako invite link.');
  const path=url.pathname.replace(/\/$/,'');
  if (path==='/protected'||path==='/supplier') return {kind:'protected',row:parseProtectedFragment(url.hash)};
  if (path==='/order' && url.hash.startsWith('#order=') && url.hash.length<=6000) {
    return {kind:'immediate',href:'/order'+url.hash};
  }
  throw Error('This link doesn’t contain a shared Sako order.');
}
export async function lookupPublicAccount(address,rpcServer=server) {
  if (!isPublicKey(address)) throw Error('Enter a valid public Stellar address starting with G. Never paste a secret key.');
  const ledgerKey=xdr.LedgerKey.account(new xdr.LedgerKeyAccount({accountId:Keypair.fromPublicKey(address).xdrPublicKey()}));
  let result;
  try { result=await rpcServer.getLedgerEntries(ledgerKey); }
  catch { throw Error('Could not reach Stellar Testnet. Try again.'); }
  if (!Number.isSafeInteger(result?.latestLedger)||result.latestLedger<1||!Array.isArray(result.entries)||result.entries.length>1)
    throw Error('Stellar returned an unexpected account response.');
  if (!result.entries.length) return {exists:false};
  try {
    const account=result.entries[0].val.account();
    const balance=BigInt(account.balance().toString());
    if (StrKey.encodeEd25519PublicKey(account.accountId().ed25519())!==address || balance<0n) throw Error();
    return {exists:true,balance:formatXlm(balance),explorer:'https://stellar.expert/explorer/testnet/account/'+address};
  } catch { throw Error('Could not verify the public test XLM balance.'); }
}
function nodes(doc) {
  const make=(tag,text,attrs={})=>{
    const item=doc.createElement(tag);
    if(text) item.textContent=text;
    for (const [k,v] of Object.entries(attrs)) item.setAttribute(k,v);
    return item;
  };
  const a=(label,href,external=false)=>make('a',label,{href,...(external?{target:'_blank',rel:'noopener noreferrer'}:{})});
  const p=(text,cls)=>make('p',text,cls?{class:cls}:{});
  const button=(label,cls='secondary')=>make('button',label,{type:'button',class:cls});
  const card=(title,...contents)=>{
    const el=make('article','',{class:'route-card'});
    el.append(make('h2',title),...contents);return el;
  };
  const group=(...contents)=>{
    const el=make('div','',{class:'routes-grid'});el.append(...contents);return el;
  };
  return {make,a,p,button,card,group};
}
export function mountProtectedDashboard(doc,host,{orderLookup=getVerifiedOrder}={}) {
  const list=doc.getElementById('protectedDashList');
  if (!list) return;
  const {make,a,p}=nodes(doc);
  const verify=doc.getElementById('protectedDashRefresh');
  const note=doc.getElementById('protectedDashHint');
  let epoch=0, pending=false;
  function renderSaved() {
    epoch++;
    const rows=protectedLinks(host);
    list.replaceChildren(...rows.map(row=>{
      const item=make('li','',{'data-order':row.id});
      item.append(a(row.manifest.title,hrefFor(row)),p('Saved link · open to verify the current Stellar status.','route-meta'));
      return item;
    }));
    note.textContent=rows.length?
      'Protected invites saved on this device. Open one to check its terms, or refresh the six most recent statuses without a wallet.':
      'No protected links saved on this device yet. Open an invite to verify its terms and save it for later.';
    if(verify) verify.hidden=!rows.length;
  }
  if(verify) verify.onclick=async ()=>{
    if(pending) return;
    const rows=protectedLinks(host).slice(0,6);
    if(!rows.length)return;
    pending=true; verify.disabled=true; note.setAttribute('aria-busy','true');
    note.textContent='Checking saved protected orders on Stellar Testnet…';
    const generation=epoch;
    let verified=0;
    try {
      for(let i=0;i<rows.length&&generation===epoch;i+=2) {
        await Promise.all(rows.slice(i,i+2).map(async row=>{
          let order;
          try { order=await orderLookup(row); } catch { /* No unverified state shown. */ }
          if(generation!==epoch)return;
          const target=list.querySelector('[data-order="'+row.id+'"] .route-meta');
          if(!target)return;
          if(order&&typeof order.funded==='bigint'&&typeof order.target==='bigint'&&Object.hasOwn(states,order.status)) {
            target.textContent=protectedPhase(order)+' · '+formatXlm(order.funded)+' / '+amountLabel(order.target,order.asset)+' funded'+policyDetail(order);
            verified++;
          } else target.textContent='Status unavailable · open the order for details.';
        }));
      }
      if(generation===epoch) note.textContent='Verified '+verified+' of '+rows.length+' recent protected orders on Stellar Testnet.';
    } finally { pending=false;verify.disabled=false;note.setAttribute('aria-busy','false'); }
  };
  renderSaved();
  host.addEventListener('pageshow',renderSaved);
  host.addEventListener('storage',event=>{if(event.key===books.links||event.key===null)renderSaved();});
}
const titles={
  '/get-started':['Start with a shared goal','Start an order, join your group, or review an invite as a supplier. No wallet is needed to inspect a shared link.'],
  '/refunds':['Refunds','Check a protected order and see whether your address has a refundable contribution. No connection or signature is needed to check.'],
  '/history':['Transaction history','Find recent confirmed Sako actions by public Stellar Testnet address, or inspect receipts saved on this device.'],
  '/my-wallet':['Look up a testnet wallet','Inspect a public Stellar Testnet address. This doesn’t connect a wallet, establish ownership, or authorize any action.'],
  '/settings':['Settings','Control whether this browser remembers an address for read-only checks. No private keys, wallet connections, or funds are stored here.'],
  '/help':['Sako help','The rules behind Sako’s protected orders, from supplier acceptance to refunds and testnet receipts.'],
};
export function mountWorkspace(doc,host,{accountLookup=lookupPublicAccount,orderLookup=getVerifiedOrder,participantLookup=getVerifiedParticipation,discoveryLookup=discoverWalletOrders}={}) {
  const panel=doc.getElementById('utilityPanel');
  if(!panel)return;
  const path=host.location.pathname.replace(/\/$/,'');
  const page=Object.hasOwn(titles,path)?path:'/get-started';
  const [heading,intro]=titles[page];
  doc.title=heading+' · Sako';
  doc.getElementById('utilityHeading').textContent=heading;
  doc.getElementById('utilityIntro').textContent=intro;
  for(const link of doc.querySelectorAll('.utility-nav a')) if(link.getAttribute('href')===page) link.setAttribute('aria-current','page');
  const {make,a,p,button,card,group}=nodes(doc);
  const source=p('','route-meta wallet-result');
  source.setAttribute('role','status');
  const add=(...contents)=>panel.append(...contents);
  function checkForm(label,inputPlaceholder,action,type='text') {
    const form=make('form');
    const prompt=make('label',label);
    const input=make('input','',{type,placeholder:inputPlaceholder,required:'',spellcheck:'false',autocomplete:'off'});
    const run=make('button',action,{type:'submit'});
    prompt.append(input); form.append(prompt,run);
    return {form,input,run};
  }
  function maybeRemember(address) {
    if(prefsRemember(host)) set(host,books.inspectedAddress,address);
  }
  function useHint() {
    return p('Use a public address beginning with G. Never share a private key or seed phrase.','route-meta');
  }
  function discoveryPanel(mode) {
    const account=checkForm('Public Testnet wallet address','G…','Find verified activity');
    const status=p('','route-meta');
    status.setAttribute('role','status');
    const output=make('ul','',{class:'utility-list'});
    account.input.value=savedAddress(host);
    let generation=0;
    account.input.oninput=()=>{
      generation++;
      status.textContent='Enter the address and run a new lookup.';
      output.replaceChildren();
      account.run.disabled=false;
      status.setAttribute('aria-busy','false');
    };
    account.form.onsubmit=async event=>{
      event.preventDefault();
      const key=account.input.value.trim(), current=++generation;
      output.replaceChildren();
      if(!isPublicKey(key)){status.textContent='Enter a valid public Stellar address starting with G.';return;}
      account.run.disabled=true;status.setAttribute('aria-busy','true');status.textContent='Checking recent transactions and Sako contract identities on Stellar Testnet…';
      try{
        const result=await discoveryLookup(key,{includeCurrent:mode!=='history',includeParticipation:mode==='orders'});
        if(current!==generation)return;
        maybeRemember(key);
        const titles=new Map(protectedLinks(host).map(row=>[row.id,row]));
        const contracts=new Map(result.orders.map(row=>[row.id,row]));
        const entries=mode==='history'?result.actions:result.orders.filter(row=>mode!=='refunds'||row.roles.includes('Contributor'));
        for(const row of entries){
          const item=make('li');
          const order=mode==='history'?contracts.get(row.id):row;
          const saved=titles.get(row.id);
          const name=(order.kind==='protected'?versionLabel(order):'Standard')+' order '+row.id.slice(0,8)+'…';
          const asset=order.asset??'XLM';
          if(mode==='history'){
            item.append(make('strong',row.action),p(name+' · Stellar ledger '+row.ledger+
              (row.amount!==undefined?' · '+amountLabel(row.amount,asset):''),'route-meta'),
              a('Verify confirmed receipt ↗',receiptUrl(row.hash),true));
          } else {
            let detail=name+' · '+row.roles.join(', ');
            if(row.kind==='protected'&&row.current?.status&&Object.hasOwn(states,row.current.status))
              detail+=' · '+protectedPhase(row.current)+' · '+formatXlm(row.current.funded)+' / '+amountLabel(row.current.target,asset)+' funded'+policyDetail(row.current);
            else if(row.current?.paid===true)detail+=' · Paid to supplier';
            else if(!row.current)detail+=' · Current order state unavailable';
            item.append(make('strong',saved?.manifest.title??name),p(detail,'route-meta'));
            if(mode==='orders'&&row.kind==='protected'&&row.current?.status!=='Refundable'&&row.personal?.paid!==undefined){
              item.append(p(amountLabel(row.personal.paid,asset)+' personally contributed, verified on Stellar.'+
                (row.personal.approved?' Fulfillment approval recorded.':''),'route-meta'));
            }else if(row.observedInstallments>0n)item.append(p(amountLabel(row.observedInstallments,asset)+' contributed in this history sample.','route-meta'));
            if(mode==='refunds'){
              if(typeof row.claimable==='bigint')item.append(p(amountLabel(row.claimable,asset)+' currently claimable for this address.','route-meta'));
              else if(row.kind==='standard')item.append(p('Use the original Standard invite to check the current claim.','route-meta'));
              else if(row.current?.status==='Refundable')item.append(p('Refund amount unavailable. Check again through the original invite.','route-meta'));
            }
            item.append(saved?a('Open saved invite ↗',hrefFor(saved)):a('Inspect contract ↗','https://stellar.expert/explorer/testnet/contract/'+row.id,true));
          }
          output.append(item);
        }
        const count=entries.length;
        status.textContent=(count?'Found '+count+' verified '+(mode==='history'?'actions':'orders')+'.':'No matching Sako records found in this scan.')+
           ' Checked '+result.sampleSize+' recent account transactions.'+
           (result.hasMore||result.omitted?' Some older or additional activity was outside this scan.':'')+
           (result.unavailable?' Some contract identities were unavailable; those records are not shown.':'')+
           (result.issue?' '+result.issue:'');
      }catch(error){if(current===generation)status.textContent=error.message;}
      finally{if(current===generation){account.run.disabled=false;status.setAttribute('aria-busy','false');}}
    };
    return card(mode==='history'?'Confirmed actions by address':(mode==='refunds'?'Find past contributions':'Find orders on another device'),
      p('Read-only. The public address is sent to Stellar Testnet’s public services only when you search. No sign-in or signature is needed.','route-meta'),
      account.form,status,output,
      p('Scans up to 60 recent transactions and checks up to 10 candidate contracts. Testnet history can expire or reset. A quote you haven’t acted on may not appear. The original invite is still needed to verify the item list from the invite or take action.','route-meta'),
      a('Open an original invite ↗','/get-started#invite'));
  }
  if(page==='/get-started') {
    const invite=checkForm('Order invite','Paste the full order link','Open order','url');
    invite.form.onsubmit=event=>{
      event.preventDefault();
      try {
        const parsed=decodeInvite(invite.input.value.trim(),host.location.origin);
        host.location.href=parsed.kind==='protected'?hrefFor(parsed.row):parsed.href;
      } catch (error) { source.textContent=error.message; }
    };
    const join=card('Got an invite?',invite.form,source,p('A shared order shows agreed terms and the current verified stage. Sign only the actions you choose.','route-meta'));
    join.id='invite';
    add(group(card('Organize',p('Name the supplier, item list, funding target and two deadlines. Review and sign the terms once, then share the invite.'),a('Start a protected order ↗','/protected')),
      join,
      card('Supply',p('Open the invitation in the supplier view. Use the named supplier wallet to accept the agreed terms or declare fulfillment when it’s ready.'),a('Open supplier view ↗','/supplier')),
      card('Just exploring?',p('Try the simulated trip first, or browse real Stellar Testnet proof without connecting a wallet.'),a('Try the trip demo ↗','/orders#demo'),p(''),a('Verify the protected flow ↗','/judge'))));
    if(host.location.hash==='#invite') invite.input.focus();
  } else if(page==='/my-wallet') {
    const account=checkForm('Public testnet address','G…','Look up address');
    account.input.value=savedAddress(host);
    account.form.onsubmit=async event=>{
      event.preventDefault();
      const address=account.input.value.trim();
      if(!isPublicKey(address)){source.textContent='Enter a valid public Stellar address starting with G.';return;}
      account.run.disabled=true;source.setAttribute('aria-busy','true');source.textContent='Checking Stellar Testnet…';
      try {
        const result=await accountLookup(address);
        let usdcDisplay='';
        if(result.exists&&USDC_PUBLIC_ENABLED){
          try{const credit=await readTestnetUsdc(address,{rpcServer:server});
            usdcDisplay=credit.status==='authorized'?' Official '+amountLabel(credit.balance,'USDC')+'; '+amountLabel(credit.spendable,'USDC')+' spendable. ':
              credit.status==='missing'?' No official Circle Testnet USDC trustline. ':' The official Testnet USDC trustline is not authorized. ';
          }catch{usdcDisplay=' Official Testnet USDC balance unavailable. ';}
        }
        maybeRemember(address);
        source.replaceChildren(doc.createTextNode(result.exists?'Public Testnet balance: '+result.balance+' test XLM. '+usdcDisplay:'No funded Testnet account was found for this address.'));
        if(result.exists)source.append(a('Verify on Stellar Explorer ↗', result.explorer,true));
      } catch (error) { source.textContent=error.message; }
      finally { account.run.disabled=false;source.setAttribute('aria-busy','false'); }
    };
    add(card('Inspect an address',useHint(),account.form,source,p('Looking up an address doesn’t let you sign or operate that wallet.','route-meta'),a('Check refunds for a specific order ↗','/refunds')),discoveryPanel('orders'));
  } else if(page==='/refunds') {
    const invite=checkForm('Protected order link','Paste a protected invite link','Check refund');
    const addressLabel=make('label','Contributor’s public testnet address');
    const address=make('input','',{type:'text',placeholder:'G…',required:'',spellcheck:'false',autocomplete:'off'});
    address.value=savedAddress(host);addressLabel.append(address);invite.form.insertBefore(addressLabel,invite.run);
    const saved=make('select','',{'aria-label':'Choose a protected order saved on this device'});
    const rows=protectedLinks(host);
    saved.append(make('option','Choose a saved protected order',{value:''}),...rows.map((row,i)=>make('option',row.manifest.title,{value:String(i)})));
    saved.onchange=()=>{const row=rows[Number(saved.value)]; if(saved.value!==''&&row) invite.input.value=host.location.origin+hrefFor(row);};
    invite.form.onsubmit=async event=>{
      event.preventDefault();
      const key=address.value.trim();
      let order;
      try {
        order=decodeInvite(invite.input.value.trim(),host.location.origin);
        if (order.kind!=='protected') throw Error('For immediate settlement, open the original order and use My Refund.');
        if (!isPublicKey(key)) throw Error('Enter a valid public Stellar address starting with G.');
      } catch (error) {source.textContent=error.message;return;}
      invite.run.disabled=true;source.setAttribute('aria-busy','true');source.textContent='Checking verified order status…';
      try {
        const verified=await orderLookup(order.row);
        let message=states[verified.status]??'Current state could not be verified.';
        if(verified.status==='Refundable') {
          const participation=await participantLookup(order.row.id,key);
          message=participation.paid>0n?
            amountLabel(participation.paid,verified.asset)+' available to claim for this address.':
            'There is no refundable contribution for this address. It may have already been claimed.';
        } else message+=' · No refund available in this state.';
        maybeRemember(key);
        source.replaceChildren(doc.createTextNode(message+' '),a('Open protected order ↗',hrefFor(order.row)));
      } catch { source.textContent='Could not verify this refund on Stellar Testnet. Check the link or try again later. No amount is shown.'; }
      finally { invite.run.disabled=false;source.setAttribute('aria-busy','false'); }
    };
    const contents=[p('Refunds are not automatic. Open the original protected invite, unlock or connect the wallet that actually paid, and choose Claim my refund. This read-only page checks eligibility; it does not sign or move funds. Keep your encrypted backup and passphrase. Sako cannot recover a lost signing key.','route-meta')];
    if(rows.length) contents.push(saved);
    contents.push(invite.form,source,a('Find immediate-settlement orders in My Orders ↗','/orders'));
    add(card('Check a protected refund',...contents),discoveryPanel('refunds'));
  } else if(page==='/history') {
    const rows=savedReceipts(host);
    const linkTitles=new Map(protectedLinks(host).map(row=>[row.id,row.manifest.title]));
    const list=make('ul','',{class:'utility-list'});
    for(const row of rows) {
      const item=make('li');
      item.append(make('strong',row.label),p(linkTitles.get(row.id)??'Protected order '+row.id.slice(0,7)+'…','route-meta'),a('View testnet receipt ↗',receiptUrl(row.hash),true));
      list.append(item);
    }
    add(discoveryPanel('history'),card('Protected-order receipts saved here',rows.length?list:p('No receipts recorded on this device yet. As you take part in protected orders, Sako stores the last confirmed receipt for each order here.'),
      a('Browse independently verifiable sample receipts ↗','/judge')));
  } else if(page==='/settings') {
    const check=make('input','',{type:'checkbox'});
    check.checked=prefsRemember(host);
    const label=make('label','',{class:'check-label'});
    label.append(check,doc.createTextNode('Remember the last public address on this device'));
    const clear=button('Forget saved address');
    check.onchange=()=>{
      const ok=set(host,books.remember,check.checked?'1':'0');
      if(!check.checked) remove(host,books.inspectedAddress);
      if(!ok) check.checked=prefsRemember(host);
      source.textContent=ok?(check.checked?'Future address checks will remember the public address here.':'Address remembering is off.'):'Browser storage is unavailable.';
    };
    clear.onclick=()=>{
      source.textContent=remove(host,books.inspectedAddress)?'Saved public address cleared. No orders or receipts were deleted.':'Could not clear the address from browser storage.';
    };
    add(card('Read-only address preference',label,clear,source,a('Go to wallet lookup ↗','/my-wallet')),
      card('Saved orders and receipts',p('Saved links and recent receipts are kept in this browser. You can still open an invite without saving it.'),a('Manage immediate-settlement links ↗','/orders'),p(''),a('Manage protected links ↗','/protected')));
  } else {
    const questions=[
      ['What happens when a protected order is fully funded?','Nothing is paid yet. The supplier declares fulfillment. Legacy protected orders use strict majority by contributed amount; configurable V4 XLM orders use their immutable selected threshold (strict majority, at least two-thirds, or all contributed value). Approval is weighted by money, not headcount. Higher thresholds can make payment harder if contributors withhold approval.'],
      ['What happens if a deadline is missed?','If the order is not fully funded by the funding deadline, or settlement is not approved by the final deadline, each contributor can claim the remaining amount in the original Testnet asset. The refund is not sent automatically.'],
      ['Do I need to install a wallet?','Not to read, follow an invite, use the simulation, or inspect receipts. To sign a live testnet action, use a supported testnet wallet or the temporary option on the protected order page.'],
      ['Does Sako verify physical delivery?','No. Contributors verify fulfillment before they approve. A supplier reference can confirm that it matches what was recorded, not whether delivery actually happened.'],
      ['What if Stellar Testnet was reset or archived?','An old receipt or record may be unavailable. Retry in the order view; if storage recovery is offered, review it separately. Don’t send real money to this testnet.'],
    ];
    add(card('Frequently asked questions',...questions.map(([q,answer])=>{
      const row=make('details');row.append(make('summary',q),p(answer));return row;
    })),card('Walk through both outcomes',p('Try a successful payout or a missed-deadline refund with simulated credits. Compare the protected testnet proof separately.'),a('Open interactive demo ↗','/#order'),p(''),a('See receipts and build notes ↗','/judge')));
  }
}
if(typeof document!=='undefined') {
  mountProtectedDashboard(document,window);
  mountWorkspace(document,window);
}

const supplierActions={
  AwaitingAcceptance:'Review the original terms and accept if you agree.',
  Collecting:'Waiting for contributions from the group.',
  Funded:'Ready for you to declare fulfillment. Funds remain held.',
  Fulfilled:'Waiting for contributor approval. Funds remain held.',
  Settled:'Payment completed.',
  Refundable:'Deadline missed. Eligible contributors can claim their refunds.',
};

// Known-organizer discovery never searches automatically or uploads invite terms.
export function mountSupplierDiscovery(doc,host,{discoveryLookup=discoverWalletOrders}={}){
  const root=doc.getElementById('supplierDiscovery');
  if(!root||host.location.pathname.replace(/\/$/,'')!=='/supplier')return;
  root.hidden=false;
  const form=root.querySelector('form'), status=root.querySelector('[role=status]'), output=root.querySelector('ul');
  const organizer=form.elements.organizer,supplier=form.elements.supplier,button=form.querySelector('button');
  const {make,a,p}=nodes(doc);
  let generation=0;
  form.oninput=()=>{
    generation++;
    output.replaceChildren();
    status.textContent='';
    status.setAttribute('aria-busy','false');
    button.disabled=false;
  };
  form.onsubmit=async event=>{
    event.preventDefault();
    const from=organizer.value.trim(),to=supplier.value.trim(),current=++generation;
    output.replaceChildren();
    if(!isPublicKey(from)||!isPublicKey(to)){
      status.textContent='Enter both public Stellar Testnet wallet addresses beginning with G.';
      return;
    }
    if(from===to){
      status.textContent='The organizer and supplier must use different wallets.';
      return;
    }
    button.disabled=true;
    status.setAttribute('aria-busy','true');
    status.textContent='Checking recent order creations and their supplier on Stellar Testnet…';
    try {
      const result=await discoveryLookup(from,{supplierAddress:to});
      if(current!==generation)return;
      for(const row of result.orders){
        const item=make('li'), snapshot=row.current, saved=protectedLinks(host).find(link=>link.id===row.id);
        const refundedAll=hasFinishedRefunds(snapshot);
        item.append(make('strong',saved?.manifest.title??versionLabel(row)+' order '+row.id.slice(0,8)+'…'),
          p(protectedPhase(snapshot)+' · '+formatXlm(snapshot.funded)+' / '+amountLabel(snapshot.target,row.asset)+' funded'+policyDetail(snapshot),'route-meta'),
          p(refundedAll?'No further claims remain.':(supplierActions[snapshot.status]??''),'route-meta'),
          ...(saved?[a('Open saved supplier invite ↗',hrefFor(saved,true))]:[]),
          a('Inspect contract ↗','https://stellar.expert/explorer/testnet/contract/'+row.id,true));
        output.append(item);
      }
      const count=result.orders.length;
      status.textContent=(count?'Found '+count+' matching protected '+(count===1?'order.':'orders.'):'No matching protected orders found in this scan.')+
        ' Checked '+result.sampleSize+' recent organizer transactions.'+
        (result.hasMore||result.omitted?' Older or additional orders may be outside this scan.':'')+
        (result.unavailable?' Some candidate contracts or states were unavailable.':'')+
        (result.issue?' '+result.issue:'');
    } catch(error) {
      if(current===generation)status.textContent=error.message;
    } finally {
      if(current===generation){button.disabled=false;status.setAttribute('aria-busy','false');}
    }
  };
}
