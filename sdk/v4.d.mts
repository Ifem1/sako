import type {rpc} from '@stellar/stellar-sdk';
import type {ProtectedDescription,ProtectedOrder,ProtectedParticipation,ProtectedSigner,ProtectedSubmitOptions} from '../protected-network.mjs';
export {createdOrderId,receiptUrl,readProtectedReceipt,token} from '../protected-network.mjs';
export type ApprovalPolicy=0|1|2;
export const POLICY:Readonly<{MAJORITY:0;SUPERMAJORITY:1;UNANIMITY:2}>;
export const POLICY_LABELS:readonly [string,string,string];
export type Manifest=ProtectedDescription & {version:4; asset:'XLM';policy:ApprovalPolicy};
export interface Link {id:string;manifest:Manifest}
export type Order=Omit<ProtectedOrder,'contractVersion'|'asset'> & {
  contractVersion:4;asset:'XLM';policy:ApprovalPolicy;minimumApproval:bigint;remainingApproval:bigint
};
export interface Draft {
 manifest:Manifest;supplier:string;target:bigint;fundingDeadline:number;fulfillmentDeadline:number;
}
/** Obtain this WASM hash independently from the reviewed source build; never from an order link or an RPC result. */
export interface ReadOptions {wasmHash:string;rpcServer?:rpc.Server}
export type SubmitOptions=ReadOptions & ProtectedSubmitOptions & {onPending:(hash:string,expiresAt:number)=>void|Promise<void>};
export function validatePolicy(policy:unknown):ApprovalPolicy;
export function minimumApproval(target:bigint,policy:ApprovalPolicy):bigint;
export function validateManifest(manifest:unknown):Manifest;
export function hashManifest(manifest:Manifest):Promise<Uint8Array>;
export function protectedFragment(link:Link):string;
export function parseProtectedFragment(fragment:string):Link;
export function readOrderById(orderId:string,opts:ReadOptions):Promise<Order>;
export function readOrder(link:Link,opts:ReadOptions):Promise<Order>;
export const verifyQuote:typeof readOrder;
export function readParticipation(link:Link,publicKey:string,opts:ReadOptions):Promise<ProtectedParticipation>;
export function createOrder(signer:ProtectedSigner,draft:Draft,opts:SubmitOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:Link,action:'accept'|'approve',payload:undefined,opts:SubmitOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:Link,action:'contribute'|'refund',payload:bigint,opts:SubmitOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitOrderAction(signer:ProtectedSigner,link:Link,action:'declare_fulfillment',payload:string,opts:SubmitOptions):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export interface RestorePlan {
 readonly kind:'archive-restore';readonly network:'Stellar Testnet';readonly orderId:string;readonly version:4;
 readonly source:string;readonly entries:readonly string[];readonly feeStroops:string;readonly expiresAt:number;readonly hash:string;
}
export type RecoveryCheck=RestorePlan|{kind:'readable'|'not-recorded'|'unavailable';reason?:string};
export function quoteStorageRecovery(scope:{orderId:string;source:string;participant?:string},opts:ReadOptions):Promise<RecoveryCheck>;
export function restoreStorage(plan:RestorePlan,opts:{
 signer:ProtectedSigner;authorize:(plan:RestorePlan)=>boolean|Promise<boolean>;
 onPending:(hash:string,expiresAt:number)=>void|Promise<void>;
 onFinal?:(receipt:rpc.Api.GetTransactionResponse)=>void|Promise<void>;rpcServer?:rpc.Server;
}):Promise<rpc.Api.GetSuccessfulTransactionResponse>;
