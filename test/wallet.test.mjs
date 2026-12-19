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
