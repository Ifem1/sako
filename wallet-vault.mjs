import {Keypair, StrKey} from '@stellar/stellar-sdk';
import {newScopedTestnetWallet} from './test-wallet.mjs';

export const VAULT_STORAGE_KEY='sako.testnet.vault.v1';
export const VAULT_LIMIT=5;
export const VAULT_FILE_LIMIT=2048;
const FORMAT='sako-testnet-wallet';
const VERSION=1;
const NETWORK='stellar-testnet';
const ITERATIONS=600_000;
const enc=new TextEncoder();
const cryptoApi=()=> {
  const value=globalThis.crypto;
  if(!value?.subtle||!value.getRandomValues)throw Error('Use a secure HTTPS browser to open the encrypted wallet.');
  return value;
};
const encode=bytes=>btoa(String.fromCharCode(...bytes));
function decode(text,length) {
  if(typeof text!=='string'||text.length!==4*Math.ceil(length/3)||!(/^[A-Za-z0-9+/]+={0,2}$/).test(text))throw Error('Invalid Sako encrypted wallet backup.');
  const decoded=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
  if(decoded.length!==length||encode(decoded)!==text)throw Error('Invalid Sako encrypted wallet backup.');
  return decoded;
}
const binding=record=>enc.encode(JSON.stringify([FORMAT,VERSION,NETWORK,record.address,'PBKDF2-SHA-256',ITERATIONS,'AES-GCM-256',record.salt,record.iv]));

function checkPassphrase(value) {
  if(typeof value!=='string'||value.trim().length<16||value.length>256||new Set(value.trim()).size<4)
    throw Error('Use a unique passphrase of 16–256 characters. A few random words work well.');
}
function validate(record) {
  if(!record||Array.isArray(record)||record.format!==FORMAT||record.version!==VERSION||
    record.network!==NETWORK||typeof record.address!=='string'||!StrKey.isValidEd25519PublicKey(record.address)||
    Object.keys(record).length!==7) throw Error('Select an encrypted Sako Testnet wallet backup, not a recovery phrase or another wallet file.');
  return {format:FORMAT,version:VERSION,network:NETWORK,address:record.address,
    salt:encode(decode(record.salt,16)),iv:encode(decode(record.iv,12)),ciphertext:encode(decode(record.ciphertext,48))};
}
export function parseVaultBackup(text) {
  if(typeof text!=='string'||text.length>VAULT_FILE_LIMIT)throw Error('This Sako backup file is too large.');
  try {return validate(JSON.parse(text));}
  catch {throw Error('This is not a valid encrypted Sako Testnet wallet backup.');}
}
async function derive(passphrase,salt,usage) {
  checkPassphrase(passphrase);
  const raw=enc.encode(passphrase);
  try {
    const {subtle}=cryptoApi();
    const material=await subtle.importKey('raw',raw,'PBKDF2',false,['deriveKey']);
    return await subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},
      material,{name:'AES-GCM',length:256},false,[usage]);
  } finally {raw.fill(0);}
}
export async function createProtectedVault(passphrase) {
  checkPassphrase(passphrase);
  const crypto=cryptoApi(),key=Keypair.random();
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const record={format:FORMAT,version:VERSION,network:NETWORK,address:key.publicKey(),salt:encode(salt),iv:encode(iv)};
  const aes=await derive(passphrase,salt,'encrypt');
  const seed=key.rawSecretKey();
  try {
    const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:binding(record),tagLength:128},aes,seed);
    return validate({...record,ciphertext:encode(new Uint8Array(ciphertext))});
  } finally {seed.fill(0);}
}
export async function openProtectedVault(raw,passphrase,signerOptions) {
  const record=validate(raw),aes=await derive(passphrase,decode(record.salt,16),'decrypt');
  let seed;
  try {
    const clear=await cryptoApi().subtle.decrypt({name:'AES-GCM',iv:decode(record.iv,12),
      additionalData:binding(record),tagLength:128},aes,decode(record.ciphertext,48));
    seed=new Uint8Array(clear);
    // Give the scoped signer its own seed copy before clearing the temporary
    // decryption buffer. The scoped signer never exposes its key.
    const sessionKey=Keypair.fromRawEd25519Seed(Uint8Array.from(seed));
    if(sessionKey.publicKey()!==record.address)throw Error();
    return newScopedTestnetWallet(sessionKey,signerOptions);
  } catch {throw Error('Could not unlock this encrypted Testnet wallet. Check the passphrase or backup.');}
  finally {seed?.fill(0);}
}
export function listVaults(storage) {
  const raw=storage?.getItem(VAULT_STORAGE_KEY);
  if(!raw)return [];
  if(raw.length>VAULT_LIMIT*VAULT_FILE_LIMIT)throw Error('The saved Testnet vault data is too large. Use your encrypted backup in a different browser.');
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>VAULT_LIMIT)throw Error('The saved Testnet vault data is invalid.');
  return records.map(validate);
}
export function saveVault(storage,record) {
  const valid=validate(record);
  const records=listVaults(storage);
  if(records.some(item=>item.address===valid.address))throw Error('That encrypted wallet is already saved. Unlock the existing wallet instead.');
  if(records.length>=VAULT_LIMIT)throw Error('This browser already has five saved wallets. Export a backup before removing one.');
  const output=JSON.stringify([...records,valid]);
  storage.setItem(VAULT_STORAGE_KEY,output);
  if(storage.getItem(VAULT_STORAGE_KEY)!==output)throw Error('This browser did not save the encrypted wallet.');
  return valid;
}
export function deleteVault(storage,address) {
  const remaining=listVaults(storage).filter(record=>record.address!==address);
  const output=JSON.stringify(remaining);
  storage.setItem(VAULT_STORAGE_KEY,output);
  if(storage.getItem(VAULT_STORAGE_KEY)!==output)throw Error('This browser did not confirm removal of the wallet.');
}
