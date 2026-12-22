// Read-only Stellar Testnet archive recheck. No transaction is signed or submitted.
import {Address,Networks,nativeToScVal,scValToNative,xdr} from '@stellar/stellar-sdk';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {server} from '../network.mjs';
import {prepareProtectedRestore} from '../protected-restore.mjs';
import {protectedWasmHash} from '../protected-code.mjs';
import {USDC_V3_WASM_HASH} from '../protected-assets.mjs';

const read = path => JSON.parse(readFileSync(fileURLToPath(new URL(path,import.meta.url))));
const knownV2 = read('../evidence/encrypted-backup-testnet.json');
const fixtures = [
 {version:2,order:knownV2.contract,source:knownV2.wallet,people:[knownV2.wallet],scope:'disposable',code:protectedWasmHash},
 {version:3,order:'CAWDTT5NNUPMZUQSSQASJVAHZ7FM72S2OVU5DQQTTPUK6MEFYCFW3VXG',source:'GBH43UPBLAXW7D3YC5SUOYCJ5TKBLZLJRVQPD334HE3ZLAREKAWGYPHO',people:['GBH43UPBLAXW7D3YC5SUOYCJ5TKBLZLJRVQPD334HE3ZLAREKAWGYPHO'],scope:'disposable',code:USDC_V3_WASM_HASH},
];
for (const [version,file] of [[2,'../evidence/protected-testnet.json'],[3,'../evidence/official-usdc-testnet.json']]) {
 const e=read(file);
 for(const c of e.calls.filter(c=>c.label.endsWith('/create'))) fixtures.push({version,order:c.id,people:[e.actors.first,e.actors.second],scope:'historical, read only',code:e.wasmSha256});
}
if ((await server.getNetwork()).passphrase!==Networks.TESTNET) throw Error('Not Testnet');
for(const f of fixtures) {
 const contract=Address.fromString(f.order).toScAddress(),durability=xdr.ContractDataDurability.persistent();
 const data=key=>xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({contract,key,durability}));
 const keys=[['instance',data(xdr.ScVal.scvLedgerKeyContractInstance())],['code',xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash:Buffer.from(f.code,'hex')}))],...f.people.map(p=>[p,data(nativeToScVal(['Participant',Address.fromString(p)],{type:['symbol','address']}))])];
 try{
  const resp=await server.getLedgerEntries(...keys.map(k=>k[1]));
  const entries=keys.map(([name,key])=>{
   const entry=resp.entries.find(e=>e.key.toXDR('hex')===key.toXDR('hex'));
   if(!entry)return {name,key:key.toXDR('base64'),status:'missing; not archival proof'};
   const rec={name,key:key.toXDR('base64'),status:'live',lastModifiedLedger:entry.lastModifiedLedgerSeq,liveUntilLedger:entry.liveUntilLedgerSeq,remainingLedger:entry.liveUntilLedgerSeq-resp.latestLedger};
   if(name==='code'){
    const wasm=entry.val.contractCode().code();
    rec.wasmBytes=wasm.length;rec.wasmSha256=createHash('sha256').update(wasm).digest('hex');
    if(rec.wasmSha256!==f.code)throw Error('Pinned WASM mismatch');
   }
   if(name!=='instance'&&name!=='code')rec.participant=scValToNative(entry.val.contractData().val());
   return rec;
  });
  const probes=[];
  if(f.scope==='disposable'){
   for(const participant of [undefined,f.source]){
    const r=await prepareProtectedRestore({orderId:f.order,source:f.source,participant,version:f.version},{rpcServer:server});
    // Never store a signing payload or return value; classification only.
    probes.push({participant:participant??null,kind:r.kind,reason:r.reason??null});
   }
  }
  console.log(JSON.stringify({version:f.version,order:f.order,scope:f.scope,observedLedger:resp.latestLedger,entries,probes},(_,v)=>typeof v==='bigint'?v.toString():v));
 }catch(e){console.log(JSON.stringify({version:f.version,order:f.order,status:'unavailable',reason:e.message}));process.exitCode=1;}
}
