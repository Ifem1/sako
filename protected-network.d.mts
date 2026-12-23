import type { Operation, Transaction, rpc } from '@stellar/stellar-sdk';

/** Stellar XLM and classic USDC quantities use exact bigint seven-decimal units. */
export type ApprovalPolicy = 0 | 1 | 2;
/** V4 approval policies are native XLM only. V2/V3 retain their exact existing manifest hashes. */
export type ProtectedManifest = ({version: 2; asset?: never; policy?: never} | {version: 3; asset: 'USDC'; policy?: never} | {version: 4; asset: 'XLM'; policy: ApprovalPolicy}) & ProtectedDescription;
export interface ProtectedDescription {
  title: string;
  items: string[];
  /** Optional exact decimal string, not a floating-point value. */
  share: string | null;
}
export interface ProtectedLink { id: string; manifest: ProtectedManifest }
export type ProtectedStatus = 'AwaitingAcceptance'|'Collecting'|'Funded'|'Fulfilled'|'Settled'|'Refundable';
export interface ProtectedOrder {
  organizer: string;
  supplier: string;
  token: string;
  asset: 'XLM'|'USDC';
  contractVersion: 2|3|4;
  /** Immutable on-chain policy and computed thresholds, exposed for V4 only. */
  policy?: ApprovalPolicy;
  minimumApproval?: bigint;
  remainingApproval?: bigint;
  target: bigint;
  funding_deadline: bigint;
  fulfillment_deadline: bigint;
  terms_hash: Uint8Array;
  funded: bigint;
  approval_weight: bigint;
  fulfillment_hash: Uint8Array|null;
  accepted: boolean;
  settled: boolean;
  refunded: bigint;
  status: ProtectedStatus;
  updatedLedger: number;
}
export interface ProtectedDraft {
  manifest: ProtectedManifest;
  supplier: string;
  target: bigint;
  fundingDeadline: number;
  fulfillmentDeadline: number;
}
export type ProtectedAction = 'accept'|'contribute'|'declare_fulfillment'|'approve'|'refund';
export interface ProtectedSigner {
  publicKey(): string;
  /** Must return the same Testnet transaction with a wallet signature attached. */
  sign(transaction: Transaction): Promise<Transaction>;
}
export interface ProtectedReadOptions { rpcServer?: rpc.Server; wasmHash?: string; enabledUsdc?: boolean }
export interface ProtectedParticipation { paid: bigint; approved: boolean }
export interface ProtectedSubmitOptions extends ProtectedReadOptions {
  /** Persist hash and maxTime before the transaction is broadcast. Mandatory for V4 writes. */
  onPending?(hash: string, expires: number): void | Promise<void>;
  onFinal?(result: rpc.Api.GetTransactionResponse): void | Promise<void>;
}
export const token: string;
export const MAX_FRAGMENT: number;
export const protectedAvailable: boolean;
export function validateManifest(manifest: unknown): ProtectedManifest;
export function hashManifest(manifest: ProtectedManifest): Promise<Uint8Array>;
export function hashProgressNote(note: string): Promise<Uint8Array>;
export function protectedFragment(link: ProtectedLink): string;
export function parseProtectedFragment(fragment: string): ProtectedLink;
export function validateDraft(form: { get(key:string): unknown }, options?: { now?:number; previewId?:string; enabledUsdc?:boolean }): ProtectedDraft;
export function createAddress(address: string): ReturnType<import('@stellar/stellar-sdk').Address['toScVal']>;
export function bytesVal(value: Uint8Array): ReturnType<typeof import('@stellar/stellar-sdk').nativeToScVal>;
export function getVerifiedOrder(link: ProtectedLink, options?: ProtectedReadOptions): Promise<ProtectedOrder>;
/** Legacy by-ID lookup. For V4 by-ID use sdk/v4.readOrderById with an independently pinned WASM hash. */
export function getVerifiedOrderById(id: string, options?: ProtectedReadOptions & {discoverUsdc?:boolean}): Promise<ProtectedOrder>;
export function getVerifiedParticipation(id: string, publicKey: string, options?: ProtectedReadOptions): Promise<ProtectedParticipation>;
export function receiptUrl(hash: string): string;
export function readProtectedReceipt(hash: string, options?: ProtectedReadOptions): Promise<rpc.Api.GetTransactionResponse>;
export function createdOrderId(result: rpc.Api.GetSuccessfulTransactionResponse): string;
export function createProtected(signer: ProtectedSigner, draft: ProtectedDraft, options?: ProtectedSubmitOptions): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function runProtectedOperation(signer: ProtectedSigner, operation: ReturnType<typeof Operation.invokeHostFunction>, options?: ProtectedSubmitOptions): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitProtectedAction(signer: ProtectedSigner, link: ProtectedLink, action:'accept'|'approve', payload: undefined, options?: ProtectedSubmitOptions): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitProtectedAction(signer: ProtectedSigner, link: ProtectedLink, action:'contribute'|'refund', payload: bigint, options?: ProtectedSubmitOptions): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
export function submitProtectedAction(signer: ProtectedSigner, link: ProtectedLink, action:'declare_fulfillment', payload: string, options?: ProtectedSubmitOptions): Promise<rpc.Api.GetSuccessfulTransactionResponse>;
