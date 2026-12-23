/**
 * Isolated V4 XLM policy SDK prototype. This module is not used by the public
 * application. The caller must explicitly supply the exact independently
 * reproduced V4 WASM SHA-256; never derive trust from a shared link or RPC response.
 */
import {Account,Address,Contract,Keypair,Networks,Operation,StrKey,TransactionBuilder,nativeToScVal,scValToNative,xdr} from '@stellar/stellar-sdk';
import {network,server} from '../network.mjs';
import {token,createAddress,bytesVal,hashProgressNote,runProtectedOperation,getVerifiedParticipation} from '../protected-network.mjs';
import {simulationNeedsStorageRestore,prepareProtectedRestore,submitProtectedRestore} from '../protected-restore.mjs';
import {protectedWasmHash} from '../protected-code.mjs';
import {USDC_V3_WASM_HASH} from '../protected-assets.mjs';
import {wasmHash as immediateWasmHash} from '../contract-hash.mjs';
import {UNIT,parseXlm} from '../workspace.mjs';
export {createdOrderId,receiptUrl,readProtectedReceipt,token} from '../protected-network.mjs';
export const POLICY = Object.freeze({MAJORITY:0,SUPERMAJORITY:1,UNANIMITY:2});
export const POLICY_LABELS=Object.freeze(['Strict contribution-weighted majority','Contribution-weighted two-thirds or more','Unanimous contributed value']);
const wallet = v => typeof v==='string' && StrKey.isValidEd25519PublicKey(v);
const contract = v => typeof v==='string' && StrKey.isValidContract(v);
const hex = bytes => Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
const fromHex = value => Uint8Array.from(value.match(/.{2}/g),part=>parseInt(part,16));
const same = (a,b) => a?.length===b?.length && a!=null && [...a].every((v,i)=>v===b[i]);
const statuses=new Set(['AwaitingAcceptance','Collecting','Funded','Fulfilled','Settled','Refundable']);
const validTarget=t=>typeof t==='bigint' && t>0n && t<=1_000_000n*UNIT;
export function validatePolicy(policy) {
  if(!Number.isInteger(policy)||policy<0||policy>2) throw Error('Unknown immutable approval policy.');
  return policy;
}
export function minimumApproval(target,policy) {
  if(!validTarget(target))throw Error('Invalid V4 target.');
  switch(validatePolicy(policy)){
    case 0:return target/2n+1n;
    case 1:return target-target/3n;
    case 2:return target;
  }
}
export function validateManifest(m) {
  if(!m||m.version!==4||m.asset!=='XLM'||typeof m.title!=='string'||!m.title.trim()||m.title.length>80||
    !Array.isArray(m.items)||!m.items.length||m.items.some(item=>typeof item!=='string'||!item.trim())||
    m.items.join('\n').length>500||m.share!==null&&(typeof m.share!=='string'||!/^\d{1,7}(?:\.\d{1,7})?$/.test(m.share)||parseXlm(m.share)<=0n))
    throw Error('The V4 shared order details are incomplete.');
  return {version:4,title:m.title,items:m.items.slice(),share:m.share,asset:'XLM',policy:validatePolicy(m.policy)};
}
export function hashManifest(m) {
  const {title,items,share,asset,policy}=validateManifest(m);
  const bytes=new TextEncoder().encode(JSON.stringify([4,title,items,share,asset,policy]));
  return globalThis.crypto.subtle.digest('SHA-256',bytes).then(x=>new Uint8Array(x));
}
export function protectedFragment({id,manifest}){
  if(!contract(id))throw Error('Invalid V4 order.');
  const result='#order='+encodeURIComponent(JSON.stringify({id,manifest:validateManifest(manifest)}));
  if(result.length>6000)throw Error('V4 shared order link is too long.');
  return result;
}
export function parseProtectedFragment(fragment){
  if(typeof fragment!=='string'||!fragment.startsWith('#order=')||fragment.length>6000)throw Error('Invalid V4 order link.');
  let parsed;
  try{parsed=JSON.parse(decodeURIComponent(fragment.slice(7)));}catch{throw Error('Invalid V4 order link.');}
  if(!contract(parsed?.id))throw Error('Invalid V4 order link.');
  return {id:parsed.id,manifest:validateManifest(parsed.manifest)};
}
function pin(hash){
  if(!/^[a-f0-9]{64}$/.test(hash??'')||[protectedWasmHash,USDC_V3_WASM_HASH,immediateWasmHash].includes(hash))
    throw Error('An independently verified V4 Testnet WASM hash is required.');
  return hash;
}
async function testnet(rpcServer){
  if((await rpcServer.getNetwork()).passphrase!==Networks.TESTNET)throw Error('V4 is Stellar Testnet only.');
}
function validateDraft(d,organizer){
  const manifest=validateManifest(d?.manifest);
  if(!wallet(organizer)||!wallet(d.supplier)||organizer===d.supplier||!validTarget(d.target)||
    !Number.isSafeInteger(d.fundingDeadline)||!Number.isSafeInteger(d.fulfillmentDeadline)||
    d.fundingDeadline<=0||d.fulfillmentDeadline<=d.fundingDeadline||
    (manifest.share!==null&&parseXlm(manifest.share)>d.target))throw Error('Invalid V4 immutable order terms.');
  return {...d,manifest};
}
const num=(v,type)=>nativeToScVal(BigInt(v),{type});
const by=(id,method,...args)=>new Contract(id).call(method,...args);
function findOrganizer(entry){
  for(const item of entry.val.contractData().val().instance().storage()??[]){
    const {organizer}=scValToNative(item.val())??{};
    if(wallet(organizer))return organizer;
  }
  throw Error('V4 record is unavailable.');
}
function verifyFields(order,state,expectedHash,expectedPolicy){
  if(!order||!wallet(order.organizer)||!wallet(order.supplier)||order.organizer===order.supplier||order.token!==token||!validTarget(order.target)||
    typeof order.funded!=='bigint'||order.funded<0n||order.funded>order.target||
    typeof order.approval_weight!=='bigint'||order.approval_weight<0n||order.approval_weight>order.funded||
    typeof order.refunded!=='bigint'||order.refunded<0n||order.refunded>order.funded||
    typeof order.accepted!=='boolean'||typeof order.settled!=='boolean'||
    typeof order.funding_deadline!=='bigint'||typeof order.fulfillment_deadline!=='bigint'||
    order.funding_deadline<=0n||order.fulfillment_deadline<=order.funding_deadline||order.fulfillment_deadline>BigInt(Number.MAX_SAFE_INTEGER)||
    !Array.isArray(state)||state.length!==1||!statuses.has(state[0])||order.terms_hash?.length!==32||
    order.fulfillment_hash!=null&&order.fulfillment_hash.length!==32)throw Error('Unexpected V4 order state.');
  validatePolicy(order.policy);
  if(expectedPolicy!==undefined&&order.policy!==expectedPolicy)throw Error('V4 approval policy on Stellar does not match the shared terms.');
  if(expectedHash!==undefined&&!same(order.terms_hash,expectedHash))throw Error('V4 terms do not match Stellar.');
  const threshold=minimumApproval(order.target,order.policy);
  const funded=order.funded===order.target,fulfilled=order.fulfillment_hash?.length===32;
  const noApproval=order.approval_weight===0n, noRefund=order.refunded===0n;
  const enough=order.approval_weight>=threshold;
  const consistent={
    AwaitingAcceptance:!order.accepted&&!order.settled&&order.funded===0n&&noApproval&&noRefund&&!fulfilled,
    Collecting:order.accepted&&!order.settled&&!funded&&noApproval&&noRefund&&!fulfilled,
    Funded:order.accepted&&!order.settled&&funded&&noApproval&&noRefund&&!fulfilled,
    Fulfilled:order.accepted&&!order.settled&&funded&&!enough&&noRefund&&fulfilled,
    Settled:order.accepted&&order.settled&&funded&&enough&&noRefund&&fulfilled,
    Refundable:!order.settled&&!enough&&(order.funded===0n||order.accepted)&&(!fulfilled||funded),
  };
  if(!consistent[state[0]])throw Error('V4 order changed during verification. Refresh before signing.');
  return threshold;
}
export async function readOrderById(id,{rpcServer=server,wasmHash,expectedHash,expectedPolicy}={}){
  pin(wasmHash);
  if(!contract(id))throw Error('Invalid V4 order.');
  await testnet(rpcServer);
  const entry=await rpcServer.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
  const executable=entry.val.contractData().val().instance().executable();
  if(executable.switch()!==xdr.ContractExecutableType.contractExecutableWasm()||hex(executable.wasmHash())!==wasmHash)
    throw Error('Not the pinned V4 protected contract.');
  const organizer=findOrganizer(entry),acct=await rpcServer.getAccount(organizer);
  if(acct.accountId()!==organizer)throw Error('Unexpected V4 reader account.');
  const read=async method=>{
    const tx=new TransactionBuilder(new Account(organizer,acct.sequenceNumber()),{fee:'10000',networkPassphrase:network}).addOperation(by(id,method)).setTimeout(30).build();
    const result=await rpcServer.simulateTransaction(tx);
    if(simulationNeedsStorageRestore(result)||result.error||!result.result?.retval)throw Error('V4 record may be unavailable or archived. Review storage recovery separately.');
    return scValToNative(result.result.retval);
  };
  const order=await read('order'),state=await read('status');
  if(order?.organizer!==organizer)throw Error('V4 organizer mismatch.');
  const threshold=verifyFields(order,state,expectedHash,expectedPolicy);
  return {...order,asset:'XLM',contractVersion:4,status:state[0],minimumApproval:threshold,remainingApproval:order.approval_weight>=threshold?0n:threshold-order.approval_weight,updatedLedger:entry.lastModifiedLedgerSeq};
}
export async function readOrder(link,opts={}){
  const id=link?.id,manifest=validateManifest(link?.manifest);
  return readOrderById(id,{...opts,expectedPolicy:manifest.policy,expectedHash:await hashManifest(manifest)});
}
export const verifyQuote=readOrder;
export async function readParticipation(link,publicKey,opts={}){
  await readOrder(link,opts);
  return getVerifiedParticipation(link.id,publicKey,{rpcServer:opts.rpcServer??server});
}
function persisted(opts){
  if(typeof opts?.onPending!=='function')throw Error('Durable onPending receipt storage is required before signing.');
  return opts;
}
/** Check prepared intent and the selected wallet signature in addition to the shared send/reconciliation path. */
async function signedOperation(signer,expectedWallet,op,opts){
  const rpcServer=opts.rpcServer??server;
  const expected=op.body().invokeHostFunctionOp().hostFunction().toXDR('base64');
  const check=()=>{if(signer.publicKey()!==expectedWallet)throw Error('Connected wallet changed. Nothing was sent.');};
  check();
  const guarded={
    publicKey:()=>{check();return expectedWallet;},
    async sign(tx){
      check();
      const ops=tx.toEnvelope().v1().tx().operations();
      if(tx.networkPassphrase!==Networks.TESTNET||tx.source!==expectedWallet||BigInt(tx.fee)<=0n||BigInt(tx.fee)>100_000_000n||ops.length!==1||ops[0].sourceAccount()!=null||
         ops[0].body().switch().name!=='invokeHostFunction'||
         ops[0].body().invokeHostFunctionOp().hostFunction().toXDR('base64')!==expected)
        throw Error('Prepared V4 transaction changed the reviewed invocation.');
      const reviewedHash=Uint8Array.from(tx.hash());
      const result=await signer.sign(tx);
      check();
      if(!result?.hash||!same(result.hash(),reviewedHash)||!same(tx.hash(),reviewedHash)||
         !result.signatures?.some(s=>Keypair.fromPublicKey(expectedWallet).verify(result.hash(),s.signature())))
        throw Error('The selected wallet did not authorize the reviewed V4 transaction.');
      return result;
    }
  };
  return runProtectedOperation(guarded,op,{...opts,rpcServer,onPending:async(hash,expires)=>{
    check();await opts.onPending(hash,expires);check();
  }});
}
export async function createOrder(signer,draft,options){
  const opts=persisted(options),hash=pin(opts.wasmHash),rpcServer=opts.rpcServer??server;
  const organizer=signer.publicKey(),d=validateDraft(draft,organizer),digest=await hashManifest(d.manifest);
  await testnet(rpcServer);
  const op=Operation.createCustomContract({address:new Address(organizer),wasmHash:fromHex(hash),constructorArgs:[
    createAddress(organizer),createAddress(d.supplier),createAddress(token),num(d.target,'i128'),
    num(d.fundingDeadline,'u64'),num(d.fulfillmentDeadline,'u64'),bytesVal(digest),nativeToScVal(d.manifest.policy,{type:'u32'})
  ]});
  return signedOperation(signer,organizer,op,opts);
}
export async function submitOrderAction(signer,link,action,payload,options){
  const opts=persisted(options),walletId=signer.publicKey();
  link={id:link?.id,manifest:validateManifest(link?.manifest)};
  if(!wallet(walletId))throw Error('Invalid V4 signer.');
  const current=await readOrder(link,opts),addr=createAddress(walletId);
  let args;
  switch(action){
    case 'accept':
      if(current.status!=='AwaitingAcceptance'||walletId!==current.supplier)throw Error('Only the named supplier can accept this open quote.');
      args=[addr,bytesVal(await hashManifest(link.manifest))];break;
    case 'contribute':
      if(current.status!=='Collecting'||walletId===current.supplier)throw Error('Only group members can contribute after supplier acceptance.');
      if(typeof payload!=='bigint'||payload<=0n||payload>current.target-current.funded)throw Error('Contribution exceeds the remaining target.');
      args=[addr,num(payload,'i128')];break;
    case 'declare_fulfillment':
      if(current.status!=='Funded'||walletId!==current.supplier)throw Error('Only the named supplier may declare fulfillment after full funding.');
      args=[addr,bytesVal(await hashProgressNote(payload))];break;
    case 'approve':{
      if(current.status!=='Fulfilled'||walletId===current.supplier)throw Error('Order not open for contributor approval.');
      const p=await getVerifiedParticipation(link.id,walletId,{rpcServer:opts.rpcServer??server});
      if(p.paid<=0n||p.approved)throw Error('This wallet cannot approve again, or has no contribution.');
      args=[addr];break;
    }
    case 'refund':{
      if(current.status!=='Refundable')throw Error('Order not refundable.');
      const p=await getVerifiedParticipation(link.id,walletId,{rpcServer:opts.rpcServer??server});
      if(p.paid<=0n||payload!==p.paid)throw Error('The refundable amount changed. Check before signing.');
      args=[addr];break;
    }
    default:throw Error('Unknown V4 protected action.');
  }
  return signedOperation(signer,walletId,by(link.id,action,...args),opts);
}
export async function quoteStorageRecovery({orderId,source,participant},{wasmHash,rpcServer=server}={}){
  return prepareProtectedRestore({orderId,source,participant,version:4,v4WasmHash:pin(wasmHash)},{rpcServer});
}
export async function restoreStorage(plan,options){
  if(plan?.version!==4)throw Error('V4 storage recovery requires a V4 quote.');
  return submitProtectedRestore(plan,persisted(options));
}
