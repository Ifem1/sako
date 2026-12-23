// Read-only verification of the isolated hosted-browser V4 lifecycle.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Account,Address,Asset,Contract,Networks,StrKey,TransactionBuilder,scValToNative,xdr} from '@stellar/stellar-sdk';
import {server} from '../network.mjs';
const id='CCBYJHUJIHTJVLKZRVBR2Q4LHQVP4NWNAZQEONKGF5DXSMIHLOYBBLV5';
const buyer='GAN5KAQ72JGJX2QX627ZRZ33HGCFWM5Q7WIOT7YDR6S6CUATFUJRRLCK',supplier='GDEJEQPPVS2M5MSBTT63ESBF7MSXAQ7HRPBOB5J4RA27BX4G4A6YIJNE';
const pin='07606ff0fec2f1afaa8b1c9716af35693fc879c044d74b03b398382d0de647a6',token=Asset.native().contractId(Networks.TESTNET),hex=x=>Buffer.from(x).toString('hex');
const terms=createHash('sha256').update(JSON.stringify([4,'Isolated hosted V4 policy check',['Testnet verification only'],null,'XLM',1])).digest('hex');
const receipts=[
['create','327ae19326352e0ed012685af77574ff44dd1bf78bb871996437fbcecdcb3589',buyer,[]],
['accept','60b6e52a4228e792307b3b14c7e3f07b3c9c917cf674e9f29ba8a848f197c869',supplier,[]],
['contribute','1b9c13481ecaeaabbcee431bee3fb55b2549fe47984c5f74ac2bbfa0fda87997',buyer,[[buyer,id,10000000n]]],
['declare_fulfillment','e2dedd97e26ff84bc6720da95b6162366de36712db6a7a418a8d219d39899853',supplier,[]],
['approve','25be230e491259b92486e7ea46087735506d0e700b5de21b6892dd7e9572b943',buyer,[[id,supplier,10000000n]]]];
let fees=0n,lastLedger=0;
for(const [method,hash,signer,expected] of receipts){
 const r=await server.getTransaction(hash);assert.equal(r.status,'SUCCESS');assert.equal(r.txHash,hash);assert.ok(r.ledger>=lastLedger);lastLedger=r.ledger;
 const tx=TransactionBuilder.fromXDR(r.envelopeXdr.toXDR('base64'),Networks.TESTNET);assert.equal(hex(tx.hash()),hash);assert.equal(tx.source,signer);assert.equal(tx.operations.length,1);
 const fn=tx.operations[0].func;
 if(method==='create'){const c=fn.createContractV2();assert.equal(hex(c.executable().wasmHash()),pin);assert.equal(Address.fromScVal(r.returnValue).toString(),id);const [a,b,t,amount,,,digest,policy]=c.constructorArgs().map(scValToNative);assert.deepEqual([a,b,t,amount,hex(digest),Number(policy)],[buyer,supplier,token,10000000n,terms,1]);}
 else{const i=fn.invokeContract();assert.equal(Address.fromScAddress(i.contractAddress()).toString(),id);assert.equal(Buffer.from(i.functionName()).toString(),method);const args=i.args().map(scValToNative);assert.equal(args[0],signer);if(method==='accept')assert.equal(hex(args[1]),terms);}
 const actual=[];for(const e of (r.events?.contractEventsXdr??[]).flat(Infinity)){if(!e.contractId()||hex(e.contractId())!==hex(StrKey.decodeContract(token)))continue;const body=e.body().v0(),[name,from,to]=body.topics().map(scValToNative);if(name==='transfer'&&(from===id||to===id))actual.push([from,to,scValToNative(body.data())]);}
 assert.deepEqual(actual,expected);const fee=BigInt(r.resultXdr.feeCharged().toString());fees+=fee;console.log('PASS',method,hash,'ledger',r.ledger,'fee stroops',String(fee));
}
const entry=await server.getContractData(id,xdr.ScVal.scvLedgerKeyContractInstance());assert.equal(hex(entry.val.contractData().val().instance().executable().wasmHash()),pin);
async function read(c,m,...args){const acct=await server.getAccount(buyer);const tx=new TransactionBuilder(new Account(buyer,acct.sequenceNumber()),{networkPassphrase:Networks.TESTNET,fee:'10000'}).addOperation(new Contract(c).call(m,...args)).setTimeout(30).build();const r=await server.simulateTransaction(tx);assert.ok(r.result?.retval);return scValToNative(r.result.retval);}
const o=await read(id,'order');assert.equal(o.settled,true);assert.equal(o.target,10000000n);assert.equal(o.funded,10000000n);assert.equal(o.refunded,0n);assert.equal(Number(o.policy),1);assert.equal(hex(o.terms_hash),terms);assert.equal(await read(token,'balance',new Address(id).toScVal()),0n);
console.log('PASS five signed hosted browser receipts, exact token transfers, immutable policy, settled and zero escrow; total fees',String(fees),'stroops');
