/** Sako versioned Testnet SDK. No wallet is created or funded by importing it. */
import {Address, Networks, TransactionBuilder, scValToNative} from '@stellar/stellar-sdk';
import {readProtectedReceipt,createProtected,submitProtectedAction,addOfficialUsdcTrustline} from '../protected-network.mjs';
import {prepareProtectedRestore,submitProtectedRestore} from '../protected-restore.mjs';
import {V4_WASM_HASH} from '../protected-v4-code.mjs';
import {protectedWasmHash} from '../protected-code.mjs';
import { USDC_PUBLIC_ENABLED, USDC_V3_WASM_HASH, USDC_TESTNET_ISSUER, USDC_TESTNET_SAC, readTestnetUsdc } from '../protected-assets.mjs';
import {server} from '../network.mjs';
import {wasmHash as immediateWasmHash} from '../contract-hash.mjs';
export {
  createdOrderId, getVerifiedOrder as verifyQuote,
  getVerifiedOrder as readOrder, getVerifiedParticipation as readParticipation,
  hashManifest, protectedFragment, parseProtectedFragment, receiptUrl,
  token,
} from '../protected-network.mjs';
export function quoteStorageRecovery(scope,options){return prepareProtectedRestore(scope?.version===4?{...scope,v4WasmHash:V4_WASM_HASH}:scope,options);}

function persisted(options) {
  if(typeof options?.onPending !== 'function') throw Error('Provide durable onPending storage before any signed action.');
  return options;
}
export async function createOrder(signer,draft,options) {return createProtected(signer,draft,persisted(options));}
export async function submitOrderAction(signer,link,action,payload,options) {return submitProtectedAction(signer,link,action,payload,persisted(options));}
export async function readOfficialUsdcTrustline(address) {return readTestnetUsdc(address,{rpcServer:server});}
export async function createOfficialUsdcTrustline(signer,options) {return addOfficialUsdcTrustline(signer,persisted(options));}
export async function restoreStorage(plan,options) {return submitProtectedRestore(plan,persisted(options));}

export const release = Object.freeze({
  network:'Stellar Testnet', networkPassphrase:Networks.TESTNET,
  asset:'XLM', decimals:7, immediateWasmHash, protectedWasmHash,
  protectedAssets:Object.freeze(USDC_PUBLIC_ENABLED?['XLM','USDC']:['XLM']),
  experimentalV4:Object.freeze({asset:'XLM',wasmHash:V4_WASM_HASH,policies:Object.freeze([0,1,2])}),
  ...(USDC_PUBLIC_ENABLED?{officialUsdc:Object.freeze({issuer:USDC_TESTNET_ISSUER,sac:USDC_TESTNET_SAC,wasmHash:USDC_V3_WASM_HASH})}:{}),
});
const binaryHex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');

/** Authenticate the expected invocation on the public ledger, not delivery or a payment amount. */
export async function verifyInvocation({hash, contractId, method}, options={}) {
  const {request=readProtectedReceipt}=options;
  if(!/^[a-f0-9]{64}$/.test(hash??'') || typeof contractId!=='string' || !/^[a-z_]{1,32}$/.test(method??''))
    throw Error('Provide the exact Testnet transaction hash, contract and method.');
  const expected=Address.fromString(contractId).toString();
  const receipt=await request(hash);
  if(receipt.status!=='SUCCESS') return {verified:false,status:receipt.status};
  try {
    const tx=TransactionBuilder.fromXDR(receipt.envelopeXdr.toXDR('base64'), Networks.TESTNET);
    if(binaryHex(tx.hash())!==hash||tx.operations.length!==1)return {verified:false,status:'MISMATCH'};
    const op=tx.operations[0];
    if(op.type!=='invokeHostFunction'||op.func.switch().name!=='hostFunctionTypeInvokeContract')
      return {verified:false,status:'MISMATCH'};
    const call=op.func.invokeContract();
    if(Address.fromScAddress(call.contractAddress()).toString()!==expected||
       new TextDecoder().decode(typeof call.functionName()==='string'?new TextEncoder().encode(call.functionName()):call.functionName())!==method)
      return {verified:false,status:'MISMATCH'};
    return {verified:true,status:'SUCCESS',ledger:receipt.ledger,createdAt:Number(receipt.createdAt),
      args:call.args().map(scValToNative),feeStroops:receipt.resultXdr.feeCharged().toBigInt()};
  } catch { return {verified:false,status:'MISMATCH'}; }
}
