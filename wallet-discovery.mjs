import {Address, hash, StrKey, TransactionBuilder, scValToNative, xdr} from '@stellar/stellar-sdk';
import {USDC_PUBLIC_ENABLED, USDC_V3_WASM_HASH, USDC_TESTNET_SAC} from './protected-assets.mjs';
import {wasmHash} from './contract-hash.mjs';
import {protectedWasmHash} from './protected-code.mjs';
import {network, server} from './network.mjs';
import {readOrder} from './order-read.mjs';
import {getVerifiedOrderById, getVerifiedParticipation, token as nativeXlmSac} from './protected-network.mjs';
import {V4_WASM_HASH} from './protected-v4-code.mjs';
import {readOrderById as readV4OrderById,validatePolicy} from './sdk/v4.mjs';

export const PAGE_SIZE=30;
export const MAX_DISCOVERY_PAGES=2;
export const MAX_DISCOVERY_CONTRACTS=10;
const horizon='https://horizon-testnet.stellar.org';
const hashes=new Map([[wasmHash,'standard'],[protectedWasmHash,'protected'],[V4_WASM_HASH,'protected-v4'],...(USDC_PUBLIC_ENABLED?[[USDC_V3_WASM_HASH,'protected-usdc']]:[])]);
const methods={
  contribute:'Contribution', refund:'Refund claim',
  accept:'Supplier acceptance', declare_fulfillment:'Fulfillment declaration', approve:'Contributor approval',
};
const lowerHash=/^[0-9a-f]{64}$/;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const isWallet=value=>typeof value==='string'&&StrKey.isValidEd25519PublicKey(value);
const isContract=value=>typeof value==='string'&&StrKey.isValidContract(value);
const orderType=hash=>hashes.get(hash);
const protectedOnly=new Set(['accept','declare_fulfillment','approve']);

export function classifyHorizonRecord(row,address) {
  try {
    // Horizon confirms inclusion and result. Rehash the returned envelope on TESTNET
    // before deriving the contract/method/actor. Never accept user-provided indexers.
    if(row?.successful!==true || !lowerHash.test(row.hash) || !Number.isSafeInteger(row.ledger) || row.ledger<1 ||
        typeof row.created_at!=='string' || row.created_at.length>40 || !Number.isFinite(Date.parse(row.created_at)) ||
        typeof row.envelope_xdr!=='string' || row.envelope_xdr.length>96000) return null;
    const outer=TransactionBuilder.fromXDR(row.envelope_xdr,network);
    if(hex(outer.hash())!==row.hash) return null;
    const tx=outer.innerTransaction??outer;
    if(tx.operations.length!==1) return null;
    const op=tx.operations[0];
    if(op.type!=='invokeHostFunction') return null;
    const kind=op.func.switch().name;
    let id, method, amount, declaredKind;
    if(kind==='hostFunctionTypeInvokeContract'){
      const args=op.func.invokeContract();
      method=args.functionName().toString();
      if(!Object.hasOwn(methods,method) || Address.fromScVal(args.args()[0]).toString()!==address) return null;
      id=Address.fromScAddress(args.contractAddress()).toString();
      if(!isContract(id)) return null;
      if(method==='contribute'){
        const arg=args.args()[1];
        if(arg.switch()!==xdr.ScValType.scvI128())return null;
        const amountParts=arg.i128();
        amount=(BigInt(amountParts.hi().toString())<<64n)+BigInt(amountParts.lo().toString());
        if(amount<=0n)return null;
      }
    } else if(kind==='hostFunctionTypeCreateContractV2') {
      const args=op.func.createContractV2(), preimage=args.contractIdPreimage(), executable=args.executable();
      if(preimage.switch()!==xdr.ContractIdPreimageType.contractIdPreimageFromAddress() ||
          Address.fromScAddress(preimage.fromAddress().address()).toString()!==address ||
          executable.switch()!==xdr.ContractExecutableType.contractExecutableWasm()) return null;
      declaredKind=orderType(hex(executable.wasmHash()));
      if(!declaredKind) return null;
      if(declaredKind==='protected-v4'){
        const fields=args.constructorArgs();
        if(fields.length!==8||Address.fromScVal(fields[0]).toString()!==address||
          Address.fromScVal(fields[2]).toString()!==nativeXlmSac||
          fields[7].switch()!==xdr.ScValType.scvU32())return null;
        validatePolicy(scValToNative(fields[7]));
      }
      const input=xdr.HashIdPreimage.envelopeTypeContractId(new xdr.HashIdPreimageContractId({
        networkId:hash(new TextEncoder().encode(network)),contractIdPreimage:preimage
      }));
      id=StrKey.encodeContract(hash(input.toXDR())); method='create';
    } else return null;
    return {id,method,action:method==='create'?'Order creation':methods[method],amount,declaredKind,
      hash:row.hash,ledger:row.ledger,date:row.created_at};
  } catch { return null; }
}
async function getPage(address,cursor,{fetcher}) {
  const url=new URL('/accounts/'+address+'/transactions',horizon);
  url.searchParams.set('order','desc');
  url.searchParams.set('limit',String(PAGE_SIZE));
  if(cursor)url.searchParams.set('cursor',cursor);
  const response=await fetcher(url.href,{signal:AbortSignal.timeout(8000),redirect:'error',credentials:'omit',cache:'no-store'});
  if(!response.ok) {
    if(response.status===429)throw Error('Stellar’s public history service is rate-limited. Wait a moment and try again.');
    if(response.status===404)throw Error('No public history is available for this Testnet address.');
    throw Error('Stellar’s Testnet history is temporarily unavailable.');
  }
  const data=await response.json(), rows=data?._embedded?.records;
  if(!Array.isArray(rows)||rows.length>PAGE_SIZE)throw Error('Unexpected Stellar transaction history response.');
  return rows;
}
async function pinnedContract(id,rpcServer) {
  const entry=await rpcServer.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());
  const code=entry.val.contractData().val().instance().executable();
  if(code.switch()!==xdr.ContractExecutableType.contractExecutableWasm())return null;
  const kind=orderType(hex(code.wasmHash()));
  if(kind==='protected-usdc'||kind==='protected-v4'){
    const state=entry.val.contractData().val().instance().storage()??[];
    if(kind==='protected-usdc'){
      if(!state.some(row=>scValToNative(row.val())?.token===USDC_TESTNET_SAC))return null;
    }else{
      if(!state.some(row=>{
        const value=scValToNative(row.val());
        if(value?.token!==nativeXlmSac)return false;
        try {validatePolicy(value.policy);return true;}catch{return false;}
      }))return null;
    }
  }
  return kind??null;
}
const issueFor=error=>error?.message?.startsWith('Stellar')||error?.message?.startsWith('No public')?error.message:'Stellar’s public Testnet history request could not be completed. Try again.';
async function workers(input,count,fn) {
  let i=0;
  await Promise.all(Array.from({length:Math.min(input.length,count)},async()=>{
    while(i<input.length){const value=input[i++];await fn(value);}
  }));
}
export async function discoverWalletOrders(address,{fetcher=globalThis.fetch,rpcServer=server,verifyContract=pinnedContract,
  protectedRead=getVerifiedOrderById,v4Read=readV4OrderById,standardRead=readOrder,participantRead=getVerifiedParticipation,includeCurrent=true,includeParticipation=false,supplierAddress}={}) {
  if(!isWallet(address))throw Error('Enter a valid public Stellar address starting with G. Never paste a secret key.');
  if(supplierAddress!==undefined&&!isWallet(supplierAddress))throw Error('Enter the supplier’s valid public Stellar Testnet address.');
  const rows=[], seen=new Set();
  let cursor, hasMore=false, issue=null;
  for(let page=0;page<MAX_DISCOVERY_PAGES;page++){
    let result;
    try {result=await getPage(address,cursor,{fetcher});}
    catch(e){ if(!page) throw Error(issueFor(e)); issue=issueFor(e); hasMore=true; break; }
    for(const row of result)if(lowerHash.test(row?.hash)&&!seen.has(row.hash)){
      seen.add(row.hash);rows.push(row);
    }
    hasMore=result.length===PAGE_SIZE;
    if(!hasMore)break;
    const next=result.at(-1)?.paging_token;
    if(typeof next!=='string'||!/^\d{1,24}$/.test(next)||next===cursor){
      issue='Stellar returned no reliable continuation for this history sample.';break;
    }
    cursor=next;
  }
  const actions=rows.map(row=>classifyHorizonRecord(row,address)).filter(row=>row&&
    (supplierAddress===undefined||row.method==='create'&&row.declaredKind!=='standard'));
  const ids=[...new Set(actions.map(row=>row.id))];
  const orders=new Map();let unavailable=0;
  await workers(ids.slice(0,MAX_DISCOVERY_CONTRACTS),2,async id=>{
    let kind;
    try { kind=await verifyContract(id,rpcServer); }
    catch { unavailable++; return; } // Missing/archived/RPC failure is not a verified balance or identity.
    if(!['standard','protected','protected-usdc','protected-v4'].includes(kind))return;
    const symbol=kind==='protected-usdc'?'USDC':'XLM';
    const protectedKind=kind!=='standard';
    const activity=actions.filter(row=>row.id===id&&(!row.declaredKind||row.declaredKind===kind)&&
      (protectedKind||!protectedOnly.has(row.method)));
    if(!activity.length)return;
    const order={id,kind:protectedKind?'protected':'standard',asset:symbol,...(kind==='protected-v4'?{contractVersion:4}:{}),roles:[...new Set(activity.map(row=>row.method==='create'?'Organizer':
      row.method==='accept'||row.method==='declare_fulfillment'?'Supplier':'Contributor'))],confirmedActions:activity,
      observedInstallments:activity.reduce((sum,row)=>sum+(row.amount??0n),0n)};
    if(supplierAddress===undefined)orders.set(id,order);
    if(!includeCurrent&&supplierAddress===undefined)return;
    try {
      order.current=kind==='protected-v4'?await v4Read(id,{rpcServer,wasmHash:V4_WASM_HASH}):protectedKind?await protectedRead(id,{rpcServer,...(symbol==='USDC'?{discoverUsdc:true}:{})}):await standardRead(id,rpcServer);
      if(supplierAddress!==undefined){
        if(!protectedKind||order.current.organizer!==address||order.current.supplier!==supplierAddress)return;
        order.roles=['Supplier'];
        orders.set(id,order);
        return;
      }
      if(protectedKind&&order.roles.includes('Contributor')&&(includeParticipation||order.current.status==='Refundable')){
        try {
          const participant=await participantRead(id,address,{rpcServer});
          order.personal=participant;
          if(order.current.status==='Refundable')order.claimable=participant.paid;
        } catch {order.personal=null;}
      }
    } catch {order.current=null;if(supplierAddress!==undefined)unavailable++;}
  });
  const inOrder=ids.map(id=>orders.get(id)).filter(Boolean);
  const verifiedActions=new Set(inOrder.flatMap(row=>row.confirmedActions));
  return {orders:inOrder,actions:actions.filter(row=>verifiedActions.has(row)),sampleSize:rows.length,
    hasMore,issue,unavailable,omitted:Math.max(0,ids.length-MAX_DISCOVERY_CONTRACTS)};
}
