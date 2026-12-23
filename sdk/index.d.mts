export {
  createdOrderId, getVerifiedOrder as verifyQuote,
  getVerifiedOrder as readOrder, getVerifiedParticipation as readParticipation,
  hashManifest, protectedFragment, parseProtectedFragment, receiptUrl,
  token,
} from '../protected-network.mjs';
export type {ApprovalPolicy,ProtectedAction,ProtectedDraft,ProtectedLink,ProtectedManifest,ProtectedOrder,ProtectedSigner,ProtectedSubmitOptions} from '../protected-network.mjs';
import type {rpc} from '@stellar/stellar-sdk';
import type {ProtectedSigner,ProtectedDraft,ProtectedLink,ProtectedSubmitOptions} from '../protected-network.mjs';
export type PersistedOptions=ProtectedSubmitOptions & {onPending:(hash:string,expiresAt:number)=>void|Promise<void>};
export function createOrder(signer:ProtectedSigner,draft:ProtectedDraft,options:PersistedOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:ProtectedLink,action:'accept'|'approve',payload:undefined,options:PersistedOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:ProtectedLink,action:'contribute'|'refund',payload:bigint,options:PersistedOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:ProtectedLink,action:'declare_fulfillment',payload:string,options:PersistedOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export type UsdcTrustline =
 | {status:'missing';ledger:number}
 | {status:'authorized'|'unauthorized';ledger:number;balance:bigint;spendable:bigint;receivable:bigint};
export function readOfficialUsdcTrustline(address:string):Promise<UsdcTrustline>;
export function createOfficialUsdcTrustline(signer:ProtectedSigner,options:PersistedOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export const release:Readonly<{network:'Stellar Testnet';networkPassphrase:string;asset:'XLM';decimals:7;immediateWasmHash:string;protectedWasmHash:string;protectedAssets:readonly ('XLM'|'USDC')[];officialUsdc?:Readonly<{issuer:string;sac:string;wasmHash:string}>;experimentalV4:Readonly<{asset:'XLM';wasmHash:string;policies:readonly (0|1|2)[]}>}>;
export interface RestorePlan {
 readonly kind:'archive-restore';
 readonly network:'Stellar Testnet';
 readonly orderId:string;
 readonly version:2|3|4;
 readonly source:string;
 readonly entries:readonly string[];
 readonly feeStroops:string;
 readonly expiresAt:number;
 readonly hash:string;
}
export type RecoveryCheck=RestorePlan|{kind:'readable'|'not-recorded'|'unavailable';reason?:string};
export function quoteStorageRecovery(scope:{orderId:string;source:string;participant?:string;version?:2|3|4}, options?:{rpcServer?:rpc.Server}):Promise<RecoveryCheck>;
export function restoreStorage(plan:RestorePlan, options:{
 signer:ProtectedSigner; authorize:(plan:RestorePlan)=>boolean|Promise<boolean>;
 onPending:(hash:string,expiresAt:number)=>void|Promise<void>;
 onFinal?:(receipt:rpc.Api.GetTransactionResponse)=>void|Promise<void>;
 rpcServer?:rpc.Server;
}):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export type InvocationVerification={verified:false;status:string}|{verified:true;status:'SUCCESS';ledger:number;createdAt:number;args:unknown[];feeStroops:bigint};
export function verifyInvocation(input:{hash:string;contractId:string;method:string},options?:{request?:(hash:string)=>Promise<rpc.Api.GetTransactionResponse>}):Promise<InvocationVerification>;
