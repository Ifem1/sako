/** Public-only independent verification. Does not sign, submit, or fund. 
 * From Sako checkout with dependencies installed: 
 *   node scripts/verify-hosted-usdc.mjs evidence/hosted-usdc-browser-2026-12-22.json
 */
import {readFile} from 'node:fs/promises';
import {Account,Address,Asset,Contract,Networks,rpc,TransactionBuilder,scValToNative,xdr} from '@stellar/stellar-sdk';
const e=JSON.parse(await readFile(process.argv[2],'utf8'));
const issuer='GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const sac='CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA';
const wasm='e7dfa19cf59d8e3cbce74e11c26bbbace523e325581c5ed79a961a511ef625c4';
const assert=(ok,msg)=>{if(!ok)throw Error(msg);console.log('PASS',msg)};
assert(e.network==='Stellar Testnet'&&e.issuer===issuer&&e.sac===sac&&new Asset('USDC',issuer).contractId(Networks.TESTNET)===sac,'pinned canonical asset and network');
const server=new rpc.Server('https://soroban-testnet.stellar.org');
server.httpClient.post=async(url,payload)=>{const result=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});if(!result.ok)throw Error('RPC HTTP '+result.status);return {data:await result.json()}};
const entries=[...e.calls,...e.funding];for(let i=0;i<entries.length;i+=4)await Promise.all(entries.slice(i,i+4).map(async entry=>{const r=await server.getTransaction(entry.hash);assert(r.status==='SUCCESS',(entry.label??entry.role+' acquisition')+' '+entry.hash)}));
const source=e.actors.buyerA;
async function read(contract,method,args=[]){const account=await server.getAccount(source);const tx=new TransactionBuilder(new Account(account.accountId(),account.sequenceNumber()),{fee:'10000',networkPassphrase:Networks.TESTNET}).addOperation(new Contract(contract).call(method,...args)).setTimeout(30).build();const sim=await server.simulateTransaction(tx);if(sim.error||!sim.result?.retval)throw Error('Read failed '+method);return scValToNative(sim.result.retval)}
for(const [name,o] of Object.entries(e.orders)){
 const info=await server.getContractData(o.id,xdr.ScVal.scvLedgerKeyContractInstance());
 const actual=Buffer.from(info.val.contractData().val().instance().executable().wasmHash()).toString('hex');
 assert(actual===wasm,name+' exact V3 WASM');
 const [status,order,escrow]=await Promise.all([read(o.id,'status'),read(o.id,'order'),read(sac,'balance',[new Address(o.id).toScVal()])]);
 if(name==='Hosted-USDC-payout'){assert(status[0]==='Settled'&&order.settled&&order.funded===10_000_000n&&order.approval_weight===10_000_000n&&escrow===0n,name+' settled with exact zero escrow')}
 else if(name==='Hosted-USDC-refund'){assert(status[0]==='Refundable'&&!order.settled&&order.funded===5_000_000n&&order.refunded===5_000_000n&&escrow===0n,name+' all 0.5 USDC refunded with exact zero escrow');for(const actor of [e.actors.buyerA,e.actors.buyerB])assert(await read(o.id,'contribution',[new Address(actor).toScVal()])===0n,'no remaining refundable contribution '+actor)}
}
const held=e.states.find(x=>x.label==='minority-approval-held');if(held)assert(held.escrow==='10000000'&&held.order.approval_weight==='4000000'&&held.balance.supplier.USDC==='0.0000000','recorded intermediate minority approval never released escrow (historical snapshot, not a live replay)');
console.log('Historical balances were measured at each phase; current account balances may change independently. Stellar Testnet history and state can be reset.');
