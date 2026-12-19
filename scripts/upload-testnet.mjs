// Uploads only contract bytecode to Stellar Testnet. Fresh faucet account; no secrets saved.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Keypair,Operation} from '@stellar/stellar-sdk';
import {send} from '../network.mjs';
if (!process.argv[2]) throw new Error('Provide the built contract wasm file.');
const wasm=readFileSync(process.argv[2]);
const uploader=Keypair.random();
const fund=await fetch('https://friendbot.stellar.org/?addr='+uploader.publicKey(),{signal:AbortSignal.timeout(20000)});
if (!fund.ok) throw new Error('Stellar testnet faucet returned '+fund.status);
const result=await send(uploader,Operation.uploadContractWasm({wasm}));
console.log(JSON.stringify({wasmHash:createHash('sha256').update(wasm).digest('hex'),transaction:result.txHash}));
