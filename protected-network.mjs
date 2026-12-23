import * as v4 from './sdk/v4.mjs';
import {V4_WASM_HASH} from './protected-v4-code.mjs';
import {matchingReceipt} from './pending-journal.mjs';
import {simulationNeedsStorageRestore,transactionNeedsStorageRestore} from './protected-restore.mjs';
import {Account, Address, Asset, Contract, Operation, StrKey, TransactionBuilder, nativeToScVal, scValToNative, xdr} from '@stellar/stellar-sdk';
import {network, server, pause} from './network.mjs';
import {protectedWasmHash} from './protected-code.mjs';
import {UNIT, parseXlm} from './workspace.mjs';
import {termsAsset,USDC_PUBLIC_ENABLED,USDC_ASSET,USDC_TRUST_LIMIT,USDC_TRUST_FEE,readTestnetUsdc,requireTestnetUsdc} from './protected-assets.mjs';

export const token = Asset.native().contractId(network);
export const MAX_FRAGMENT = 6000;
const statuses = new Set(['AwaitingAcceptance','Collecting','Funded','Fulfilled','Settled','Refundable']);
const hex = value => Array.from(value, byte => byte.toString(16).padStart(2,'0')).join('');
const fromHex = value => Uint8Array.from(value.match(/.{2}/g), byte => parseInt(byte,16));
const isWallet = value => typeof value === 'string' && StrKey.isValidEd25519PublicKey(value);
const isContract = value => typeof value === 'string' && StrKey.isValidContract(value);
const validAmount = value => typeof value === 'string' && /^\d{1,7}(?:\.\d{1,7})?$/.test(value) && parseXlm(value)>0n;
const digest = async bytes => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes)));

export function validateManifest(m) {
  if(m?.version===4)return v4.validateManifest(m);
  if (!m || typeof m !== 'object' || ![2,3].includes(m.version) || typeof m.title!=='string' ||
      !m.title.trim() || m.title.length>80 || !Array.isArray(m.items) || m.items.length<1 ||
      m.items.some(item=>typeof item!=='string' || !item.trim()) ||
      m.items.join('\n').length>500 ||
      (m.share!==null && !validAmount(m.share))) throw Error('The shared order details are incomplete.');
  const {symbol}=termsAsset(m);
  return {version:m.version,title:m.title,items:m.items.slice(),share:m.share,...(m.version===3?{asset:symbol}:{})};
}
export const hashManifest = m => {
  if(m?.version===4)return v4.hashManifest(m);
  const {version,title,items,share,asset}=validateManifest(m);
  return digest(JSON.stringify(version===2?[version,title,items,share]:[version,title,items,share,asset]));
};
export function hashProgressNote(note) {
  if (typeof note!=='string' || !note.trim() || note.trim().length>500) throw Error('Enter a fulfillment reference, no more than 500 characters.');
  return digest(note.trim());
}
export const protectedFragment = ({id,manifest}) => '#order='+encodeURIComponent(JSON.stringify({id,manifest:validateManifest(manifest)}));
export function parseProtectedFragment(fragment) {
  if (!fragment.startsWith('#order=') || fragment.length>MAX_FRAGMENT) throw Error('This protected order link is invalid.');
  let share;
  try { share=JSON.parse(decodeURIComponent(fragment.slice(7))); } catch { throw Error('This protected order link is invalid.'); }
  if (!isContract(share?.id)) throw Error('This protected order link is invalid.');
  return {id:share.id,manifest:validateManifest(share.manifest)};
}
export function validateDraft(form, {now=Math.floor(Date.now()/1000), previewId, enabledUsdc=USDC_PUBLIC_ENABLED} = {}) {
  const title=String(form.get('title')??'').trim();
  const items=String(form.get('items')??'').split('\n').map(s=>s.trim()).filter(Boolean);
  const supplier=String(form.get('supplier')??'').trim();
  const target=parseXlm(form.get('target'));
  const shareText=String(form.get('share')??'').trim();
  const selected=form.get('asset')??'XLM';
  if (selected!=='XLM'&&(selected!=='USDC'||!enabledUsdc))throw Error('That protected settlement asset is not enabled.');
  const selectedPolicy=form.get('approvalPolicy')??'';
  if(selectedPolicy!==''&&(selected!=='XLM'||!['0','1','2'].includes(selectedPolicy)))throw Error('Selectable V4 policies are supported only with native test XLM.');
  const manifest=validateManifest(selectedPolicy!==''?{version:4,title,items,share:shareText||null,asset:'XLM',policy:Number(selectedPolicy)}:
    {version:selected==='USDC'?3:2,title,items,share:shareText||null,...(selected==='USDC'?{asset:selected}:{})});
  const fundingMinutes=Number(form.get('fundingMinutes'));
  const fulfillmentMinutes=Number(form.get('fulfillmentMinutes'));
  if (!isWallet(supplier)) throw Error('Enter a valid public Stellar wallet address for the supplier.');
  if (target<=0n || target>1_000_000n*UNIT) throw Error('Enter a positive group target, up to 1,000,000 test '+selected+' and seven decimal places.');
  if (shareText && parseXlm(shareText)>target) throw Error('The suggested share cannot exceed the group target.');
  if (!Number.isSafeInteger(fundingMinutes) || fundingMinutes<2 || fundingMinutes>1440 ||
      !Number.isSafeInteger(fulfillmentMinutes) || fulfillmentMinutes<1 || fulfillmentMinutes>1440)
    throw Error('Choose a funding window of 2–1,440 minutes and another 1–1,440 minutes for fulfillment approval.');
  if (protectedFragment({id:previewId??token,manifest}).length>MAX_FRAGMENT) throw Error('Shorten your order name or item list to make a shareable link.');
  const fundraising=now+fundingMinutes*60;
  return {manifest,supplier,target,fundingDeadline:fundraising,fulfillmentDeadline:fundraising+fulfillmentMinutes*60};
}

export const createAddress = value => new Address(value).toScVal();
export const bytesVal = value => nativeToScVal(value,{type:'bytes'});
const num = (value,type) => nativeToScVal(BigInt(value),{type});
const by = (contractId, method, ...args) => new Contract(contractId).call(method,...args);
const tryHash = typeof protectedWasmHash === 'string' && /^[a-f0-9]{64}$/.test(protectedWasmHash);
export const protectedAvailable = tryHash;
function trusted(hash, id) {
  if (!/^[a-f0-9]{64}$/.test(hash??'')) throw Error('Protected settlement has no verified Testnet deployment configured.');
  if (id && !isContract(id)) throw Error('This protected order link is invalid.');
}
function eq(val, wanted) { return val?.length===wanted.length && wanted.every((value,i)=>val[i]===value); }
const contractId = result => Address.fromScVal(result.returnValue).toString();
export async function getVerifiedOrder(link, options={}) {
  if(link?.manifest?.version===4)return v4.readOrder(link,{...options,wasmHash:V4_WASM_HASH});
  const {asset:expectedAsset, version}=validateManifest(link.manifest);
  if(version===3&&!(options.enabledUsdc??USDC_PUBLIC_ENABLED))throw Error('USDC protected orders are not enabled in this release.');
  return getVerifiedOrderById(link.id,{...options,expectedAsset:expectedAsset??'XLM',expectedHash:await hashManifest(link.manifest)});
}
// Read-only look-up. Writes still require the original manifest and commitment match.
export async function getVerifiedOrderById(id, {rpcServer=server,wasmHash=protectedWasmHash,expectedHash,expectedAsset,discoverUsdc=false,enabledUsdc=USDC_PUBLIC_ENABLED}={}) {
  if(expectedAsset!==undefined&&!['XLM','USDC'].includes(expectedAsset))throw Error('Unrecognized protected Testnet asset.');
  if(expectedAsset==='USDC'&&!enabledUsdc)throw Error('USDC protected orders are not enabled in this release.');
  const usdc=termsAsset({version:3,asset:'USDC'});
  trusted(expectedAsset==='USDC'?usdc.wasmHash:wasmHash,id);
  const entry=await rpcServer.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
  const executable=entry.val.contractData().val().instance().executable();
  if(executable.switch()!==xdr.ContractExecutableType.contractExecutableWasm())
    throw Error('This link does not point to the configured Sako Protected contract.');
  const actual=hex(executable.wasmHash());
  const asset=actual===usdc.wasmHash&&enabledUsdc&&(expectedAsset==='USDC'||(!expectedAsset&&discoverUsdc))?usdc:
    actual!==usdc.wasmHash&&actual===wasmHash&&expectedAsset!=='USDC'?termsAsset({version:2}):null;
  if(!asset)throw Error('This link does not point to the configured Sako Protected contract.');
  const rpcAccount = await rpcServer.getAccount(findOrganizer(entry));
  const read = async (method,...args) => {
    const tx = new TransactionBuilder(new Account(rpcAccount.accountId(),rpcAccount.sequenceNumber()),{fee:'10000',networkPassphrase:network})
      .addOperation(by(id,method,...args)).setTimeout(30).build();
    return readSimulated(rpcServer,tx);
  };
  const order=await read('order');
  const status=await read('status');
  verifyOrderFields(order,status,expectedHash,asset.token);
  return {...order,asset:asset.symbol,contractVersion:asset.symbol==='USDC'?3:2,status:status[0], updatedLedger:entry.lastModifiedLedgerSeq};
}
function findOrganizer(entry) {
  // The organizer's public address is used only as the source of unsigned reads.
  const items=entry.val.contractData().val().instance().storage()??[];
  for (const item of items) {
    const {organizer}=scValToNative(item.val())??{};
    if (isWallet(organizer)) return organizer;
  }
  throw Error('Protected terms are not available on Stellar Testnet.');
}
async function readSimulated(rpcServer, tx) {
  const result=await rpcServer.simulateTransaction(tx);
  if (simulationNeedsStorageRestore(result) || result.error || !result.result?.retval)
    throw Error('Stellar could not verify this record. It may be archived or temporarily unavailable.');
  return scValToNative(result.result.retval);
}
function verifyOrderFields(order,status,expectedHash,expectedToken) {
  if (!order || order.token!==expectedToken || !isWallet(order.supplier) || !isWallet(order.organizer) ||
      typeof order.target!=='bigint' || order.target<=0n || order.target>1_000_000n*UNIT ||
      typeof order.funded!=='bigint' || order.funded<0n || order.funded>order.target ||
      typeof order.approval_weight!=='bigint' || order.approval_weight<0n || order.approval_weight>order.target ||
      typeof order.refunded!=='bigint' || order.refunded<0n || order.refunded>order.funded ||
      typeof order.funding_deadline!=='bigint' || typeof order.fulfillment_deadline!=='bigint' ||
      order.fulfillment_deadline<=order.funding_deadline || order.fulfillment_deadline>BigInt(Number.MAX_SAFE_INTEGER) ||
      !Array.isArray(status) || status.length!==1 || !statuses.has(status[0]))
    throw Error('Unexpected Stellar order state. No transaction can be signed from this screen.');
  if (order.terms_hash?.length!==32 || (expectedHash && !eq(order.terms_hash,expectedHash))) throw Error('The item list or agreed share in this link does not match Stellar. Do not use this link.');
  // Status and terms use separate unsigned calls. Reject conflicting snapshots
  // rather than applying actions from a read that straddled a ledger close.
  const consistent = {
    AwaitingAcceptance: !order.accepted && !order.settled && order.funded===0n,
    Collecting: order.accepted && !order.settled && order.funded<order.target,
    Funded: order.accepted && !order.settled && order.funded===order.target && !order.fulfillment_hash,
    Fulfilled: order.accepted && !order.settled && order.funded===order.target && order.fulfillment_hash?.length===32,
    Settled: order.accepted && order.settled && order.funded===order.target && order.approval_weight>order.target/2n,
    Refundable: !order.settled,
  };
  if (!consistent[status[0]]) throw Error('Stellar changed this order during the read. Refresh and check the updated terms before acting.');
}
export async function getVerifiedParticipation(id,publicKey,{rpcServer=server}={}) {
  if (!isContract(id) || !isWallet(publicKey)) throw Error('Invalid testnet order or wallet.');
  const addr=createAddress(publicKey);
  const read=async method => {
    const account=await rpcServer.getAccount(publicKey);
    const tx=new TransactionBuilder(account,{fee:'10000',networkPassphrase:network}).addOperation(by(id,method,addr)).setTimeout(30).build();
    return readSimulated(rpcServer,tx);
  };
  const [paid,approved]=await Promise.all([read('contribution'),read('approved')]);
  if (typeof paid!=='bigint' || paid<0n || typeof approved!=='boolean') throw Error('Could not verify this wallet’s contribution.');
  return {paid,approved};
}
export async function runProtectedOperation(signer, op, {rpcServer=server,...options}={}) {
  const acct=await rpcServer.getAccount(signer.publicKey());
  const draft=new TransactionBuilder(acct,{fee:'10000',networkPassphrase:network}).addOperation(op).setTimeout(90).build();
  const tx=await rpcServer.prepareTransaction(draft);
  if(transactionNeedsStorageRestore(tx)) throw Error('The order needs storage recovery. Review it separately before signing any payment.');
  return finishProtectedOperation(signer,tx,{rpcServer,...options});
}
async function finishProtectedOperation(signer,tx,{rpcServer,onPending,onFinal,sleep=pause}) {
  const signed=await signer.sign(tx);
  if (!signed?.hash || signed.hash().toString('hex')!==tx.hash().toString('hex') || !signed.signatures?.length)
    throw Error('The wallet did not sign the transaction reviewed by Sako.');
  const hash=signed.hash().toString('hex');
  if (onPending) await onPending(hash,Number(tx.timeBounds.maxTime));
  let result;
  try {
    const submitted=await rpcServer.sendTransaction(signed);
    if (submitted.hash!==hash) throw Error('Receipt hash could not be verified.');
    for(let i=0;i<18;i++) {
      const check=matchingReceipt(await rpcServer.getTransaction(hash),hash);
      if (check.status==='SUCCESS'||check.status==='FAILED') {result=check;break;}
      if (submitted.status==='ERROR' || submitted.status==='TRY_AGAIN_LATER') break;
      await sleep(1100);
    }
  } catch {/* a transport failure can leave a broadcast outcome unknown */}
  if (!result) throw Error('The submission outcome is not confirmed. Use Check transaction before retrying.');
  if (onFinal) await onFinal(result);
  if (result.status!=='SUCCESS') throw Error('The transaction was recorded as failed. No successful change was reported.');
  return result;
}
// Classic change-trust is not a Soroban action. Keep the construction narrow and
// do not expose the classic-signing pathway as a general-purpose wrapper.
export async function addOfficialUsdcTrustline(signer,{rpcServer=server,enabledUsdc=USDC_PUBLIC_ENABLED,onPending,onFinal,sleep=pause}={}) {
  if(!enabledUsdc)throw Error('USDC protected orders are not enabled in this release.');
  if(typeof onPending!=='function')throw Error('A durable pending receipt is required before sending.');
  const address=signer.publicKey();
  const old=await readTestnetUsdc(address,{rpcServer});
  if(old.status!=='missing')throw Error('This wallet already has an official USDC trustline. Sako will not change it.');
  const acct=await rpcServer.getAccount(address);
  if(acct.accountId()!==address)throw Error('Stellar returned a different wallet.');
  const tx=new TransactionBuilder(acct,{fee:USDC_TRUST_FEE,networkPassphrase:network})
    .addOperation(Operation.changeTrust({asset:USDC_ASSET,limit:USDC_TRUST_LIMIT})).setTimeout(75).build();
  return finishProtectedOperation(signer,tx,{rpcServer,onPending,onFinal,sleep});
}
export const receiptUrl = hash => 'https://stellar.expert/explorer/testnet/tx/'+hash;
export async function readProtectedReceipt(hash,{rpcServer=server}={}) {
  if (!/^[a-f0-9]{64}$/.test(hash??'')) throw Error('Invalid Stellar transaction hash.');
  return rpcServer.getTransaction(hash);
}
export const createdOrderId = result => contractId(result);
export function createProtected(signer,draft,options={}) {
  if(draft?.manifest?.version===4)return v4.createOrder(signer,draft,{...options,wasmHash:V4_WASM_HASH});
  const asset=termsAsset(draft.manifest);
  if(asset.wasmHash&&!(options.enabledUsdc??USDC_PUBLIC_ENABLED))throw Error('USDC protected orders are not enabled in this release.');
  const hash=asset.wasmHash??options.wasmHash??protectedWasmHash;
  trusted(hash);
  return hashManifest(draft.manifest).then(digest=>runProtectedOperation(signer,Operation.createCustomContract({
    address:new Address(signer.publicKey()),wasmHash:fromHex(hash),constructorArgs:[
     createAddress(signer.publicKey()),createAddress(draft.supplier),createAddress(asset.token),
     num(draft.target,'i128'),num(draft.fundingDeadline,'u64'),num(draft.fulfillmentDeadline,'u64'),bytesVal(digest),
    ],
  }),options));
}
export function submitProtectedAction(signer,link,action,payload,options={}) {
  if(link?.manifest?.version===4)return v4.submitOrderAction(signer,link,action,payload,{...options,wasmHash:V4_WASM_HASH});
  return protectedAction(signer,link,action,payload,options);
}
async function protectedAction(signer,link,action,payload,{lookup=getVerifiedOrder, participation=getVerifiedParticipation,...opts}) {
  const asset=termsAsset(link.manifest);
  if(asset.wasmHash&&!(opts.enabledUsdc??USDC_PUBLIC_ENABLED))throw Error('USDC protected orders are not enabled in this release.');
  const current=await lookup(link,opts);
  const verifyTrustline=opts.verifyTrustline??requireTestnetUsdc;
  const trustline=(address,limits)=>asset.symbol==='USDC'?verifyTrustline(address,{rpcServer:opts.rpcServer??server,...limits}):undefined;
  const wallet=signer.publicKey();
  const addr=createAddress(wallet);
  let args;
  switch(action) {
    case 'accept':
      if (current.status!=='AwaitingAcceptance'||wallet!==current.supplier) throw Error('Only the named supplier can accept this open quote.');
      await trustline(wallet,{receive:current.target});
      args=[addr,bytesVal(await hashManifest(link.manifest))];break;
    case 'contribute':
      if (current.status!=='Collecting'||wallet===current.supplier) throw Error('Only group members can contribute after supplier acceptance.');
      if (typeof payload!=='bigint'||payload<=0n||payload>current.target-current.funded)
        throw Error('Enter a contribution within the amount the group still needs.');
      await trustline(wallet,{spend:payload});
      args=[addr,num(payload,'i128')];break;
    case 'declare_fulfillment':
      if (current.status!=='Funded'||wallet!==current.supplier) throw Error('Only the named supplier can declare fulfillment after full funding.');
      args=[addr,bytesVal(await hashProgressNote(payload))];break;
    case 'approve': {
      if (current.status!=='Fulfilled'||wallet===current.supplier) throw Error('Order not open for contributor approval.');
      const personal=await participation(link.id,wallet,opts);
      if (personal.paid===0n||personal.approved) throw Error('This wallet cannot approve again, or has no contribution.');
      if(current.approval_weight+personal.paid>current.target/2n)await trustline(current.supplier,{receive:current.target});
      args=[addr];break;
    }
    case 'refund': {
      if (current.status!=='Refundable') throw Error('This protected order is not refundable.');
      const personal=await participation(link.id,wallet,opts);
      if (personal.paid===0n || payload!==personal.paid) throw Error('The refundable amount changed. Check it again before signing.');
      await trustline(wallet,{receive:personal.paid});
      args=[addr];break;
    }
    default: throw Error('Unknown protected action.');
  }
  return runProtectedOperation(signer,by(link.id,action,...args),opts);
}
