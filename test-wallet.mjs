import {Address, Asset, Keypair, Networks, TransactionBuilder, scValToNative} from '@stellar/stellar-sdk';
import {V4_WASM_HASH} from './protected-v4-code.mjs';
import {protectedWasmHash} from './protected-code.mjs';
import {USDC_TESTNET_SAC,USDC_V3_WASM_HASH,USDC_PUBLIC_ENABLED,USDC_ASSET,USDC_TRUST_LIMIT_XDR,USDC_TRUST_FEE} from './protected-assets.mjs';
import {server} from './network.mjs';

const TESTNET = Networks.TESTNET;
const WORDS = {
  create:'Create a protected order', restore_storage:'Restore protected order storage', usdc_trustline:'Create official USDC Testnet trustline', accept:'Accept the supplier quote', contribute:'Contribute test funds',
  declare_fulfillment:'Declare fulfillment', approve:'Approve payout', refund:'Claim your refund',
};
const HEX = /^[a-f0-9]{64}$/;
const FEE_LIMIT = 200_000_000n;
const hex = value => Uint8Array.from(value ?? []).reduce((s,n)=>s+n.toString(16).padStart(2,'0'),'');
const sameBytes=(a,b)=>a?.length===32&&b?.length===32&&hex(a)===hex(b);
const token = Asset.native().contractId(TESTNET);
const faucet = 'https://friendbot.stellar.org/?addr=';

function checkTransaction(tx, owner, expected, wasmHash, enabledUsdc) {
  const expiry=Number(tx.timeBounds?.maxTime), now=Math.floor(Date.now()/1000);
  if(tx.source!==owner || !Array.isArray(tx.operations)||tx.operations.length!==1||tx.signatures.length!==0||
     !/^\d+$/.test(tx.fee)||BigInt(tx.fee)>FEE_LIMIT||!Number.isSafeInteger(expiry)||expiry<=now||expiry>now+180)
    throw Error('The temporary wallet refused an unexpected testnet transaction.');
  const op=tx.operations[0];
  if(expected.asset!==undefined&&expected.asset!=='XLM'&&(expected.asset!=='USDC'||!enabledUsdc))
    throw Error('That protected Testnet settlement asset is not enabled.');
  if(expected.action==='restore_storage'){
    if(op.type!=='restoreFootprint'||op.source||!HEX.test(expected.hash??'')||
       hex(tx.hash())!==expected.hash||BigInt(tx.fee)>100_000_000n)
      throw Error('This is not the exact storage-only transaction you reviewed.');
    return;
  }
  if(expected.action==='usdc_trustline'){
    if(!enabledUsdc||expected.asset!=='USDC'||op.type!=='changeTrust'||(op.source&&op.source!==owner)||
       !op.line?.equals?.(USDC_ASSET)||op.limit!==USDC_TRUST_LIMIT_XDR||BigInt(tx.fee)>BigInt(USDC_TRUST_FEE))
      throw Error('This is not the reviewed official USDC Testnet trustline.');
    return;
  }
  if(op.type!=='invokeHostFunction'||(op.source&&op.source!==owner))
    throw Error('The temporary wallet only signs the protected action you asked for.');
  const call=op.func;
  const kind=call.switch().name;
  if(expected.action==='create'){
    const isUsdc=expected.asset==='USDC';
    const isV4=expected.manifest?.version===4;
    if(isV4&&(isUsdc||expected.manifest.asset!=='XLM'||![0,1,2].includes(expected.manifest.policy)))throw Error('Invalid reviewed V4 policy.');
    const expectedWasm=isV4?V4_WASM_HASH:isUsdc?USDC_V3_WASM_HASH:wasmHash;
    const expectedToken=isUsdc?USDC_TESTNET_SAC:token;
    if(kind!=='hostFunctionTypeCreateContractV2'||!HEX.test(expectedWasm??''))throw Error('Not a configured protected deployment.');
    const contract=call.createContractV2(),code=contract.executable(),args=contract.constructorArgs().map(scValToNative);
    if(code.switch().name!=='contractExecutableWasm'||hex(code.wasmHash())!==expectedWasm||
       args.length!==(isV4?8:7)||(isV4&&(args[7]!==expected.manifest.policy||contract.constructorArgs()[7].switch().name!=='scvU32'))||args[0]!==owner||args[1]!==expected.supplier||args[2]!==expectedToken||
       args[3]!==expected.target||args[4]!==BigInt(expected.fundingDeadline)||args[5]!==BigInt(expected.fulfillmentDeadline)||
       !sameBytes(args[6],expected.digest))
      throw Error('The deployment did not match the protected terms you reviewed.');
    return;
  }
  if(kind!=='hostFunctionTypeInvokeContract')throw Error('Not a registered protected action.');
  const invoked=call.invokeContract();
  const args=invoked.args().map(scValToNative);
  if(Address.fromScAddress(invoked.contractAddress()).toString()!==expected.orderId||
     String(invoked.functionName())!==expected.action||args[0]!==owner||
     (['accept','declare_fulfillment'].includes(expected.action)?args.length!==2||!sameBytes(args[1],expected.digest):
       expected.action==='contribute'?args.length!==2||args[1]!==expected.amount:args.length!==1))
    throw Error('The transaction did not match the protected action you reviewed.');
}

export async function fundFromOfficialFriendbot(address,{lookup=key=>server.getAccount(key),fetcher=globalThis.fetch}={}) {
  // Resolve an earlier attempt before calling Friendbot again. Never send any
  // private material to a faucet, or retry automatically after an uncertain outcome.
  try { await lookup(address); return {already:true}; }
  catch (e) {
    if (!/account not found|not found|no account/i.test(String(e?.message??''))) {
      throw Error('Stellar could not check this test account. Wait and check again before funding.');
    }
  }
  try {
    const result=await fetcher(faucet+encodeURIComponent(address),{method:'GET',signal:AbortSignal.timeout(22000),redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!result.ok)throw Error('Faucet HTTP '+result.status);
    await lookup(address);
    return {already:false};
  } catch {
    throw Error('Funding is not confirmed. Keep this tab open and check again, or fund this public address in Stellar Lab.');
  }
}

/**
 * This wallet exists only in this JavaScript context. It never reads an input
 * seed, persists a key, connects an external wallet, or offers recovery.
 */
export function newTemporaryTestnetWallet(options={}) {
  return newScopedTestnetWallet(Keypair.random(),options);
}

// Internally reused by the encrypted Sako vault after authenticated decryption.
// There is no raw-key import UI; all signing stays Testnet-only and intent-scoped.
export function newScopedTestnetWallet(key,{confirm, funded=fundFromOfficialFriendbot, wasmHash=protectedWasmHash, enabledUsdc=USDC_PUBLIC_ENABLED,USDC_ASSET,USDC_TRUST_LIMIT_XDR,USDC_TRUST_FEE}={}) {
  if(typeof confirm!=='function')throw Error('Local wallet requires a transaction review step.');
  const address=key.publicKey();
  let armed, funding=false, isFunded=false;
  return {
    address,
    get funded(){return isFunded;},
    retire(){armed=undefined;isFunded=false;key=undefined;},
    disarm(){armed=undefined;},
    arm(expected){
      if(!key||!isFunded)throw Error('Fund this temporary testnet wallet before signing.');
      if(!Object.hasOwn(WORDS,expected?.action))throw Error('Not a supported protected action.');
      if(armed)throw Error('Another temporary-wallet review is still in progress.');
      armed={...expected};
    },
    async confirmFunding() {
      if(!key||funding)throw Error('Temporary wallet funding is not available right now.');
      funding=true;
      try{
        const result=await funded(address);
        if(!key)throw Error('The temporary wallet was discarded.');
        isFunded=true;
        return result;
      } finally {funding=false;}
    },
    provider:{
      isConnected:async()=>({isConnected:!!key}),
      getNetworkDetails:async()=>({networkPassphrase:TESTNET}),
      requestAccess:async()=>key?{address}:{error:{message:'Temporary wallet no longer exists.'}},
      async signTransaction(transactionXdr,{networkPassphrase,address:requestedAddress}={}) {
        const expected=armed;
        armed=undefined;
        if(!expected||!key||!isFunded||networkPassphrase!==TESTNET||requestedAddress!==address)
          return {error:{message:'No matching confirmed Testnet wallet action.'}};
        try {
          const tx=TransactionBuilder.fromXDR(transactionXdr,TESTNET);
          checkTransaction(tx,address,expected,wasmHash,enabledUsdc);
          const approved=await confirm({
            action:expected.action,label:expected.action==='contribute'?`Contribute test ${expected.asset??'XLM'}`:WORDS[expected.action],owner:address,
            supplier:expected.supplier,orderId:expected.orderId,
            amount:expected.amount,policy:expected.manifest?.version===4?expected.manifest.policy:undefined,fee:BigInt(tx.fee),asset:expected.asset??'XLM',entries:expected.entries,
          });
          if(!approved||!key||Number(tx.timeBounds.maxTime)<=Math.floor(Date.now()/1000))
            return {error:{message:'Testnet signature declined or expired.'}};
          tx.sign(key);
          return {signedTxXdr:tx.toXDR()};
        } catch (e) {return {error:{message:e?.message??'Temporary wallet refused this transaction.'}};}
      },
    },
  };
}
