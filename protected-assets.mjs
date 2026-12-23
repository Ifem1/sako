import {Asset,Keypair,Networks,StrKey,xdr} from '@stellar/stellar-sdk';

export const USDC_TESTNET_ISSUER='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const USDC_TESTNET_SAC='CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
export const USDC_V3_WASM_HASH='e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4';
// Verified on official Stellar Testnet before this release: payout 13e7d29951f3fd125a0182d6ab2bfb70ce098991daa5a3d0b51ca5f4e2b751bf;
// separate timeout refund claims 5bf4dfaee0d59ba37612551e74d572c2c3dc6cbb50ae277eea928c7e153910c8 and 0bfce6c54ecd577ea4dd8b91e00e8b9a2a2fa7c8e74b13238db0bcc68d1695e6.
// Correlated to the pinned V3 WASM and exact balances in evidence/official-usdc-testnet.json.
export const USDC_PUBLIC_ENABLED=true;
export const USDC_TRUST_LIMIT='1000000';
export const USDC_TRUST_LIMIT_XDR='1000000.0000000';
export const USDC_TRUST_FEE='10000';
export const XLM_TESTNET_SAC=Asset.native().contractId(Networks.TESTNET);
export const USDC_ASSET=new Asset('USDC',USDC_TESTNET_ISSUER);
if(USDC_ASSET.contractId(Networks.TESTNET)!==USDC_TESTNET_SAC) throw Error('Unrecognized official Testnet USDC asset identity.');

export function termsAsset(manifest) {
  if(manifest?.version===2 && !Object.hasOwn(manifest,'asset'))return {symbol:'XLM',token:XLM_TESTNET_SAC};
  if(manifest?.version===3 && manifest.asset==='USDC')return {symbol:'USDC',token:USDC_TESTNET_SAC,wasmHash:USDC_V3_WASM_HASH};
  if(manifest?.version===4 && manifest.asset==='XLM' && [0,1,2].includes(manifest.policy))return {symbol:'XLM',token:XLM_TESTNET_SAC};
  throw Error('This protected order uses an unsupported Testnet asset or manifest version.');
}
const exactInt=(value,name)=>{
  const digits=typeof value==='bigint'?String(value):value?.toString();
  if(!/^\d+$/.test(digits??''))throw Error('Unexpected '+name+' in the Stellar trustline.');
  return BigInt(digits);
};

const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);

export async function readTestnetUsdc(address,{rpcServer}={}) {
  if(!StrKey.isValidEd25519PublicKey(address??'')||address===USDC_TESTNET_ISSUER)throw Error('Enter a non-issuer public Testnet account.');
  if(!rpcServer)throw Error('Testnet RPC is required.');
  const expected=USDC_ASSET.toTrustLineXDRObject();
  const account=Keypair.fromPublicKey(address).xdrAccountId();
  const key=xdr.LedgerKey.trustline(new xdr.LedgerKeyTrustLine({accountId:account,asset:expected}));
  const response=await rpcServer.getLedgerEntries(key);
  if(!Array.isArray(response?.entries)||!Number.isSafeInteger(response.latestLedger)||response.latestLedger<1)throw Error('Stellar did not return a valid trustline result.');
  if(response.entries.length===0)return {status:'missing',ledger:response.latestLedger};
  if(response.entries.length!==1||response.entries[0].val.switch().name!=='trustline')throw Error('Stellar returned an unexpected trustline record.');
  const line=response.entries[0].val.trustLine();
  if(!same(line.asset().toXDR(),expected.toXDR())||!same(line.accountId().toXDR(),account.toXDR()))
    throw Error('Stellar returned a trustline for a different account or asset.');
  const authorized=(line.flags()&1)!==0;
  const balance=exactInt(line.balance(),'balance'),limit=exactInt(line.limit(),'limit');
  const extension=line.ext();
  const liabilities=extension.switch()===1?extension.v1().liabilities():null;
  const buying=liabilities?exactInt(liabilities.buying(),'buying liabilities'):0n;
  const selling=liabilities?exactInt(liabilities.selling(),'selling liabilities'):0n;
  if(balance>limit||buying>limit-balance||selling>balance)throw Error('Stellar returned inconsistent trustline balances.');
  return {status:authorized?'authorized':'unauthorized',ledger:response.latestLedger,balance,
    spendable:authorized?balance-selling:0n,receivable:authorized?limit-balance-buying:0n};
}

export async function requireTestnetUsdc(address,{rpcServer,spend=0n,receive=0n}={}) {
  const trust=await readTestnetUsdc(address,{rpcServer});
  if(trust.status!=='authorized')throw Error('This wallet needs an active official Circle USDC Testnet trustline. Test XLM is still required for fees and reserves.');
  if(trust.spendable<spend)throw Error('The wallet does not have enough spendable Testnet USDC.');
  if(trust.receivable<receive)throw Error('The wallet has insufficient capacity on its Testnet USDC trustline.');
  return trust;
}
