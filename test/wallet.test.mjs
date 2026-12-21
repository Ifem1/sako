import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Keypair,Networks} from '@stellar/stellar-sdk';
import {connectTestnetWallet} from '../wallet.mjs';

test('missing extension gives a clear message without asking to sign', async()=>{
 let asked=false;
 await assert.rejects(connectTestnetWallet({
   isConnected: async()=>({isConnected:false}),
   requestAccess: async()=>{asked=true;},
 }), /Install the Varial/);
 assert.equal(asked,false);
});

test('a nonresponding extension stops waiting', async()=>{
 await assert.rejects(connectTestnetWallet({isConnected:()=>new Promise(()=>{})},{probeMs:15}),/Install the Varial/);
});

test('wrong network is rejected before requesting access', async()=>{
 let asked=false;
 await assert.rejects(connectTestnetWallet({
   isConnected: async()=>({isConnected:true}),
   getNetworkDetails: async()=>({networkPassphrase:Networks.PUBLIC}),
   requestAccess: async()=>{asked=true;},
 }),/Stellar Testnet/);
 assert.equal(asked,false);
});

test('normal testnet access returns the wallet public address', async()=>{
 const address=Keypair.random().publicKey();
 const result=await connectTestnetWallet({
   isConnected: async()=>({isConnected:true}),
   getNetworkDetails: async()=>({networkPassphrase:Networks.TESTNET}),
   requestAccess: async()=>({address}),
 });
 assert.equal(result.publicKey(), address);
});

test('a wallet changed while the provider is open cannot return a usable signed envelope',async()=>{
 const {Account,TransactionBuilder,Asset,Operation}=await import('@stellar/stellar-sdk');
 const key=Keypair.random(),address=key.publicKey(),other=Keypair.random().publicKey();
 const tx=new TransactionBuilder(new Account(address,'1'),{fee:'100',networkPassphrase:Networks.TESTNET})
  .addOperation(Operation.payment({destination:other,asset:Asset.native(),amount:'1'})).setTimeout(30).build();
 let selected=address,popup=0;
 const provider={
   isConnected:async()=>({isConnected:true}),getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
   requestAccess:async()=>({address}),getAddress:async()=>({address:selected}),
   signTransaction:async xdr=>{popup++;const signed=TransactionBuilder.fromXDR(xdr,Networks.TESTNET);signed.sign(key);selected=other;return {signerAddress:address,signedTxXdr:signed.toXDR()};}
 };
 const wallet=await connectTestnetWallet(provider);
 await assert.rejects(wallet.sign(tx),/selected wallet changed/);
 assert.equal(popup,1);
 await assert.rejects(wallet.sign(tx),/selected wallet changed/);
 assert.equal(popup,1,'do not request another signature from a different account');
});

test('declined signature is not treated as a signed transaction',async()=>{
 const {Account,TransactionBuilder,Asset,Operation}=await import('@stellar/stellar-sdk');
 const address=Keypair.random().publicKey(),other=Keypair.random().publicKey();
 const tx=new TransactionBuilder(new Account(address,'1'),{fee:'100',networkPassphrase:Networks.TESTNET})
  .addOperation(Operation.payment({destination:other,asset:Asset.native(),amount:'1'})).setTimeout(30).build();
 const wallet=await connectTestnetWallet({
   isConnected:async()=>({isConnected:true}),getNetworkDetails:async()=>({networkPassphrase:Networks.TESTNET}),
   requestAccess:async()=>({address}),getAddress:async()=>({address}),
   signTransaction:async()=>({error:{message:'User rejected'}})
 });
 await assert.rejects(wallet.sign(tx),/signature was declined/);
});
