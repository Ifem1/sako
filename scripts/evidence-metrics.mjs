// Summarize recorded test cases. This is not a performance benchmark for Stellar.
import {readFileSync} from 'node:fs';
const row=JSON.parse(readFileSync(new URL('../evidence/protected-testnet.json', import.meta.url),'utf8'));
if(row.network!=='Stellar Testnet') throw Error('Expected Stellar Testnet evidence');
const XLM=10_000_000n;
const asXlm=x=>`${x/XLM}.${(x%XLM).toString().padStart(7,'0')}`;
for(const scenario of ['settlement','fulfillment-timeout']){
 const calls = row.calls.filter(c=>c.label.startsWith(scenario+'/'));
 const [first,last]=[calls.at(0),calls.at(-1)];
 const fee=calls.reduce((sum,c)=>sum+BigInt(c.feeCharged),0n);
 console.log(`${scenario}: ${calls.length} confirmed transactions, ${asXlm(fee)} test XLM fees, ${Number(last.createdAt)-Number(first.createdAt)} seconds of ledger close time`);
}
const upload=row.calls.find(c=>c.label==='upload');
console.log('One-time code upload (excluded from both cases):',asXlm(BigInt(upload.feeCharged)),'test XLM');
