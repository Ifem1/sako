import test from 'node:test';
import assert from 'node:assert/strict';
import {Account, Address, Keypair, Operation, StrKey, TransactionBuilder, nativeToScVal} from '@stellar/stellar-sdk';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
import {classifyHorizonRecord, discoverWalletOrders, PAGE_SIZE, MAX_DISCOVERY_CONTRACTS} from '../wallet-discovery.mjs';
import {mountWorkspace} from '../workspace-shell.mjs';
import {network} from '../network.mjs';
import {protectedWasmHash} from '../protected-code.mjs';

const actor=Keypair.random().publicKey();
const other=Keypair.random().publicKey();
const id=StrKey.encodeContract(Buffer.alloc(32,44));
let sequence=0;
function record(operation,fields={}){
  const seq=++sequence;
  const tx=new TransactionBuilder(new Account(actor,String(seq)),{fee:'100',networkPassphrase:network})
    .addOperation(operation).setTimeout(40).build();
  return {hash:tx.hash().toString('hex'),successful:true,ledger:200+seq,created_at:'2026-12-21T20:00:00Z',
    envelope_xdr:tx.toXDR(),paging_token:String(seq),...fields};
}
const call=(method,address=actor,contract=id,args=[])=>record(Operation.invokeContractFunction({
  contract,function:method,args:[new Address(address).toScVal(),...args]
}));
const pay=(amount,address=actor,contract=id)=>call('contribute',address,contract,[nativeToScVal(amount,{type:'i128'})]);
const ok=records=>({ok:true,json:async()=>({_embedded:{records}})});
const target=7_000_000n;
const protectedRead=async()=>({status:'Refundable',funded:target,target});
const html=readFileSync(new URL('../web/workspace.html',import.meta.url),'utf8');

test('account activity identifies verified envelope hash, explicit actor and contribution exactly',()=>{
  const data=pay(1_234_567n);
  const row=classifyHorizonRecord(data,actor);
  assert.equal(row.id,id);
  assert.equal(row.amount,1_234_567n);
  assert.equal(row.action,'Contribution');
  for(const bad of [{...data,hash:'0'.repeat(64)},{...data,successful:false},pay(1n,other),pay(-1n),call('maintain')])
    assert.equal(classifyHorizonRecord(bad,actor),null);
});

test('order creation derives its Testnet contract ID only from permitted WASM and creator',()=>{
  const salt=Buffer.alloc(32,2);
  const create=(wasm, owner=actor)=>record(Operation.createCustomContract({address:new Address(owner),wasmHash:Buffer.from(wasm,'hex'),salt}));
  const quote=classifyHorizonRecord(create(protectedWasmHash),actor);
  assert.ok(StrKey.isValidContract(quote.id));
  assert.equal(quote.declaredKind,'protected');
  assert.equal(quote.action,'Order creation');
  assert.equal(classifyHorizonRecord(create('0'.repeat(64)),actor),null);
  assert.equal(classifyHorizonRecord(create(protectedWasmHash,other),actor),null);
});

test('discovery scans public fixed-origin pages, rejects impersonation and shows multiple confirmed actions per order',async()=>{
  const legitimate=[call('refund'),pay(1_000_000n),pay(2_500_001n)];
  const foreign=StrKey.encodeContract(Buffer.alloc(32,34));
  const unknown=StrKey.encodeContract(Buffer.alloc(32,35));
  const scanned=[];
  const verified=[];
  const r=await discoverWalletOrders(actor,{
    fetcher:async (input,opts)=>{
      const url=new URL(input);
      assert.equal(url.origin,'https://horizon-testnet.stellar.org');
      assert.equal(url.pathname,'/accounts/'+actor+'/transactions');
      assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');
      scanned.push(input);
      return ok([...legitimate,...legitimate,pay(1n,actor,foreign),pay(1n,actor,unknown),pay(9n,other)]);
    },
    verifyContract:async idToVerify=>{
      verified.push(idToVerify); if(idToVerify===unknown)throw Error('Archived'); return idToVerify===id?'protected':null;
    },
    protectedRead, participantRead:async()=>({paid:0n}),
  });
  assert.equal(scanned.length,1);
  assert.equal(verified.length,3);
  assert.equal(r.actions.length,3);
  assert.equal(r.orders[0].observedInstallments,3_500_001n);
  assert.equal(r.orders[0].claimable,0n);
  assert.equal(r.unavailable,1);
  assert.equal(r.hasMore,false);
});

test('discovery bounds pagination and contract fan-out; reports truncated or unavailable histories',async()=>{
  const pages=Array.from({length:2},(_,p)=>Array.from({length:PAGE_SIZE},(_,i)=>{
    const address=StrKey.encodeContract(Buffer.alloc(32,1+p*PAGE_SIZE+i));
    return pay(BigInt(i+1),actor,address);
  }));
  const cursor=[];
  let verifies=0;
  const r=await discoverWalletOrders(actor,{
    fetcher:async u=>{cursor.push(new URL(u).searchParams.get('cursor'));return ok(pages[cursor.length-1]);},
    verifyContract:async()=>{verifies++;return 'protected';},includeCurrent:false,
  });
  assert.deepEqual(cursor,[null,pages[0].at(-1).paging_token]);
  assert.equal(verifies,MAX_DISCOVERY_CONTRACTS);
  assert.equal(r.omitted,60-MAX_DISCOVERY_CONTRACTS);
  assert.equal(r.hasMore,true);
  await assert.rejects(()=>discoverWalletOrders(actor,{fetcher:async()=>({ok:false,status:429})}),/rate-limited/);
});

test('fresh browser history performs no automatic lookup and ignores stale lookup after address change',async()=>{
  const dom=new JSDOM(html,{url:'https://sako-group-orders.vercel.app/history'});
  const win=dom.window;
  let hits=0, done;
  mountWorkspace(win.document,win,{discoveryLookup:async()=>{hits++;return new Promise(r=>done=r);}});
  const form=win.document.querySelector('form'),input=form.querySelector('input');
  assert.equal(hits,0);
  input.value=actor;const first=form.onsubmit({preventDefault(){}});
  assert.equal(hits,1);
  input.value=other;input.dispatchEvent(new win.Event('input'));
  done({orders:[],actions:[],sampleSize:12});
  await first;
  assert.doesNotMatch(win.document.body.textContent,/Checked 12 recent/);
  assert.equal(win.localStorage.length,0);
  win.close();
});

test('verified mixed-asset actions display each original asset without summing USDC as XLM',async()=>{
  const otherId=StrKey.encodeContract(Buffer.alloc(32,89));
  const result=await discoverWalletOrders(actor,{
    fetcher:async()=>ok([pay(2_000_000n,actor,id),pay(3_000_000n,actor,otherId)]),
    verifyContract:async candidate=>candidate===id?'protected':'protected-usdc',
    includeCurrent:false,
  });
  assert.deepEqual(result.orders.map(row=>row.asset),['XLM','USDC']);
  const dom=new JSDOM(html,{url:'https://sako-group-orders.vercel.app/history'});
  try {
    mountWorkspace(dom.window.document,dom.window,{discoveryLookup:async()=>result});
    const form=dom.window.document.querySelector('form');
    form.querySelector('input').value=actor;
    await form.onsubmit({preventDefault(){}});
    const body=dom.window.document.body.textContent;
    assert.match(body,/0\.2 test XLM/);
    assert.match(body,/0\.3 test USDC/);
    assert.doesNotMatch(body,/0\.3 test XLM|0\.5 test XLM/);
  } finally {dom.window.close();}
});
