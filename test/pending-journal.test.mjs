import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertNoPending,expiredWithinRetainedHistory,immediatePendingKey as xlm,protectedPendingKey as protectedKey,matchingReceipt,readPending,removePending,writePending} from '../pending-journal.mjs';

const first='a'.repeat(64), second='b'.repeat(64);
function browser() {
  const values=new Map();
  let active=Promise.resolve();
  return {localStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},navigator:{locks:{
    request(_name,_opts,fn){const result=active.then(fn);active=result.catch(()=>{});return result;}
  }}};
}

test('simultaneous immediate XLM and protected (XLM/USDC) intents share one durable broadcast slot',async()=>{
  const host=browser(),broadcasts=[];
  async function attempt(key,hash,asset) {
    await writePending(host,key,{hash,asset});
    broadcasts.push(hash);
  }
  const results=await Promise.allSettled([attempt(xlm,first,'XLM'),attempt(protectedKey,second,'USDC')]);
  assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected']);
  assert.deepEqual(broadcasts,[first]);
  assert.throws(()=>assertNoPending(host),/saved Testnet transaction/);
  assert.equal(await removePending(host,xlm,second,()=>true),false);
  assert.deepEqual(readPending(host,xlm,()=>true),{hash:first,asset:'XLM'});
  assert.equal(await removePending(host,xlm,first,()=>true),true);
  await writePending(host,protectedKey,{hash:second,asset:'USDC'});
  assert.equal(readPending(host,protectedKey,()=>true).hash,second);
});

test('damaged records and failed durable writes cannot lead to broadcast',async()=>{
  const host=browser();
  host.localStorage.setItem(protectedKey,'{bad json');
  assert.throws(()=>readPending(host,protectedKey,()=>true),/Don’t|Do not retry/);
  await assert.rejects(writePending(host,xlm,{hash:first}),/saved Testnet transaction/);
  host.localStorage.removeItem(protectedKey);
  host.localStorage.setItem=()=>{};
  await assert.rejects(writePending(host,xlm,{hash:first}),/Nothing was broadcast/);
});

test('expiry needs retained ledger coverage; a mismatched terminal reply is never confirmation',()=>{
  assert.throws(()=>matchingReceipt({status:'SUCCESS',txHash:second},first),/Nothing was resent/);
  assert.throws(()=>matchingReceipt({status:'FAILED'},first),/Nothing was resent/);
  const response={status:'NOT_FOUND',txHash:first,oldestLedgerCloseTime:'99',latestLedgerCloseTime:'150'};
  assert.equal(expiredWithinRetainedHistory(response,130,100),true);
  assert.equal(expiredWithinRetainedHistory({...response,oldestLedgerCloseTime:''},130,100),false);
  assert.equal(expiredWithinRetainedHistory({...response,oldestLedgerCloseTime:'101'},130,100),false);
  assert.equal(expiredWithinRetainedHistory({...response,latestLedgerCloseTime:'145'},130,100),false);
});
