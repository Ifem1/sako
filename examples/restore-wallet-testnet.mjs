// Sako vault recovery acceptance example. Testnet only; never touches an existing wallet.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {createProtectedVault,openProtectedVault,parseVaultBackup} from '../wallet-vault.mjs';
import {connectTestnetWallet} from '../wallet.mjs';
import {createOrder,createdOrderId,hashManifest,readOrder,receiptUrl} from '../sdk/index.mjs';
import {server} from '../network.mjs';

if(process.env.SAKO_TESTNET_WRITE!=='1') throw Error('Opt in to one fee-only Testnet quote with SAKO_TESTNET_WRITE=1.');
const journal=process.argv[2];
if(!journal) throw Error('Supply a new journal path; never rerun an unresolved write.');
await writeFile(journal,JSON.stringify({network:'Stellar Testnet',state:'started'}),{flag:'wx',mode:0o600});
const phrase=randomBytes(24).toString('hex');
const original=await createProtectedVault(phrase);
const exported=JSON.stringify(original);
const restored=structuredClone(parseVaultBackup(exported));
assert.equal(restored.address,original.address);
await assert.rejects(openProtectedVault(restored,randomBytes(24).toString('hex'),{confirm:async()=>false}),/Could not unlock/);
let reviews=0;
const vault=await openProtectedVault(restored,phrase,{confirm:async expected=>{
  reviews++;
  assert.equal(expected.action,'create');
  return true; // The explicit CLI opt-in applies only to this one scoped Testnet quote.
}});
try {
  assert.equal(vault.address,original.address);
  await vault.confirmFunding();
  const signer=await connectTestnetWallet(vault.provider);
  const time=Number((await server.getLatestLedger()).closeTime);
  assert.ok(Number.isSafeInteger(time)&&time>0);
  const sample=JSON.parse(readFileSync(new URL('../evidence/protected-testnet.json',import.meta.url)));
  const draft={manifest:{version:2,title:'Encrypted backup restoration check',items:['Testnet-only proof'],share:null},
   supplier:sample.actors.supplier,target:10_000_000n,fundingDeadline:time+900,fulfillmentDeadline:time+1800};
  vault.arm({action:'create',supplier:draft.supplier,target:draft.target,fundingDeadline:draft.fundingDeadline,
    fulfillmentDeadline:draft.fulfillmentDeadline,digest:await hashManifest(draft.manifest)});
  const receipt=await createOrder(signer,draft,{onPending:async(hash,expiresAt)=>{
    const pending={network:'Stellar Testnet',state:'pending',hash,expiresAt,address:vault.address};
    await writeFile(journal,JSON.stringify(pending,null,2),{mode:0o600});
  }});
  const contract=createdOrderId(receipt);
  const order=await readOrder({id:contract,manifest:draft.manifest});
  assert.equal(order.status,'AwaitingAcceptance');
  assert.equal(order.funded,0n);
  assert.equal(reviews,1);
  const output={network:'Stellar Testnet',kind:'encrypted-backup-restore-and-signed-zero-deposit-quote',
    wallet:vault.address,contract,hash:receipt.txHash,receipt:receiptUrl(receipt.txHash),ledger:receipt.ledger,
    feeStroops:String(receipt.resultXdr.feeCharged().toBigInt()),status:order.status,asset:'XLM',funded:'0'};
  await writeFile(journal,JSON.stringify(output,null,2),{mode:0o600});
  console.log(JSON.stringify(output,null,2));
} finally {
  vault.retire();
}
