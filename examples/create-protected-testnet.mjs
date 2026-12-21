// One new protected quote, not a payment or a supplier acceptance. Explicit opt-in.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {Keypair} from '@stellar/stellar-sdk';
import {createOrder,createdOrderId,readOrder,receiptUrl,protectedFragment} from '../sdk/index.mjs';
import {server} from '../network.mjs';
if(process.env.SAKO_TESTNET_WRITE!=='1') throw Error('Set SAKO_TESTNET_WRITE=1 to explicitly create a Testnet-only quote.');
const pendingPath=process.argv[2];
if(!pendingPath)throw Error('Supply a new local path for the pending reference. Never retry against the same path.');
const sample=JSON.parse(readFileSync(new URL('../evidence/protected-testnet.json',import.meta.url)));
const key=Keypair.random();
const response=await fetch('https://friendbot.stellar.org/?addr='+key.publicKey(),{signal:AbortSignal.timeout(30000)});
assert.ok(response.ok,'Official Testnet faucet could not confirm funding.');
await server.getAccount(key.publicKey());
const timestamp=Number((await server.getLatestLedger()).closeTime);
assert.ok(Number.isSafeInteger(timestamp)&&timestamp>0);
const draft={manifest:{version:2,title:'SDK integration check',items:['One Testnet-only quote'],share:null},
 supplier:sample.actors.supplier,target:10_000_000n,fundingDeadline:timestamp+900,fulfillmentDeadline:timestamp+1800};
const signer={publicKey:()=>key.publicKey(),async sign(tx){tx.sign(key);return tx;}};
const receipt=await createOrder(signer,draft,{onPending:async(hash,expiresAt)=>writeFile(pendingPath,JSON.stringify({hash,expiresAt,network:'Stellar Testnet'},null,2),{flag:'wx',mode:0o600})});
const link={id:createdOrderId(receipt),manifest:draft.manifest};
const order=await readOrder(link);
assert.equal(order.status,'AwaitingAcceptance');
assert.equal(order.funded,0n);
console.log(JSON.stringify({network:'Stellar Testnet',status:order.status,contract:link.id,receipt:receiptUrl(receipt.txHash),path:'/protected'+protectedFragment(link)}));
