import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {Account,Address,Contract,Keypair,Networks,StrKey,TransactionBuilder,nativeToScVal} from '@stellar/stellar-sdk';
import {createProtectedVault,openProtectedVault,parseVaultBackup,listVaults,saveVault,deleteVault,VAULT_STORAGE_KEY} from '../wallet-vault.mjs';
import {mountProtected} from '../protected-ui.mjs';

const pass='correct-lantern gentle-garden walnut';
const other='another-long-unique-bright-sunset';
const options={confirm:async()=>true,funded:async()=>({already:true})};
const hardwareExample=Keypair.random().publicKey();
function memoryStorage(){
 const map=new Map();
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
function assertCiphertextOnly(r) {
 assert.deepEqual(Object.keys(r).sort(),['address','ciphertext','format','iv','network','salt','version']);
 assert.equal(r.ciphertext.length,64);
 assert.equal(r.salt.length,24);assert.equal(r.iv.length,16);
 assert.equal(r.network,'stellar-testnet');
 assert.ok(StrKey.isValidEd25519PublicKey(r.address));
 assert.ok(!JSON.stringify(r).includes(pass));
}

test('fresh vault is encrypted, recoverable from separate storage, and signs only after restoring same public account',async()=>{
 const record=await createProtectedVault(pass);
 const equivalent=await createProtectedVault(pass);
 assertCiphertextOnly(record);assertCiphertextOnly(equivalent);
 assert.notEqual(record.salt,equivalent.salt);assert.notEqual(record.iv,equivalent.iv);
 const initial=memoryStorage();saveVault(initial,record);
 const backup=JSON.stringify(listVaults(initial)[0]);
 const restoredStore=memoryStorage();const parsed=parseVaultBackup(backup);
 const wallet=await openProtectedVault(parsed,pass,options);
 saveVault(restoredStore,parsed);
 assert.equal(wallet.address,record.address);
 assert.equal(listVaults(restoredStore)[0].address,record.address);
 await wallet.confirmFunding();
 const id=StrKey.encodeContract(Buffer.alloc(32,60)),amount=9n;
 const op=new Contract(id).call('contribute',new Address(wallet.address).toScVal(),nativeToScVal(amount,{type:'i128'}));
 const tx=new TransactionBuilder(new Account(wallet.address,'42'),{networkPassphrase:Networks.TESTNET,fee:'10000'}).addOperation(op).setTimeout(90).build();
 wallet.arm({action:'contribute',orderId:id,amount});
 const result=await wallet.provider.signTransaction(tx.toXDR(),{address:wallet.address,networkPassphrase:Networks.TESTNET});
 const actual=TransactionBuilder.fromXDR(result.signedTxXdr,Networks.TESTNET);
 assert.equal(actual.signatures.length,1);
 assert.equal(actual.hash().toString('hex'),tx.hash().toString('hex'));
 wallet.retire();assert.equal((await wallet.provider.isConnected()).isConnected,false);
 deleteVault(initial,record.address);assert.deepEqual(listVaults(initial),[]);
 assert.equal(listVaults(restoredStore)[0].address,record.address);
});

test('wrong passphrase, modified backup, oversized file, and external seed format are refused',async()=>{
 const record=await createProtectedVault(pass);
 await assert.rejects(openProtectedVault(record,other,options),/Could not unlock/);
 await assert.rejects(openProtectedVault({...record,address:hardwareExample},pass,options),/Could not unlock/);
 const different=record.ciphertext[0]==='A'?'B':'A';
 await assert.rejects(openProtectedVault({...record,ciphertext:different+record.ciphertext.slice(1)},pass,options),/Could not unlock/);
 assert.throws(()=>parseVaultBackup(JSON.stringify({...record,network:'stellar-mainnet'})),/not a valid/);
 assert.throws(()=>parseVaultBackup(JSON.stringify({mnemonic:'not a real recovery phrase; this format is unsupported'})),/not a valid/);
 assert.throws(()=>parseVaultBackup(' '.repeat(3000)),/too large/);
 await assert.rejects(createProtectedVault('abc'),/unique passphrase/);
});

test('protected UI explicitly creates, unlocks, switches and locks without persisting plaintext',async t=>{
 const html=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://preview.example/protected'});
 t.after(()=>dom.window.close());
 const w=dom.window,e=id=>w.document.getElementById(id);
 let funds=0;
 await mountProtected(w.document,w,{
  configured:true,
  openVault:(record,passphrase,signerOptions)=>openProtectedVault(record,passphrase,{...signerOptions,funded:async()=>{funds++;return{already:true};}}),
 });
 assert.equal(e('walletVault').hidden,false);
 await e('createVault').onclick();
 assert.match(e('vaultStatus').textContent,/Acknowledge/);
 assert.equal(w.localStorage.getItem(VAULT_STORAGE_KEY),null);
 const create=async password=>{
  e('vaultCreateAck').checked=true;
  e('vaultNewPassword').value=e('vaultRepeatPassword').value=password;
  await e('createVault').onclick();
  assert.match(e('vaultStatus').textContent,/Encrypted wallet saved/);
  assert.equal(e('vaultNewPassword').value,'');
  return e('vaultSaved').value;
 };
 const first=await create(pass), second=await create(other);
 assert.notEqual(first,second);
 const raw=w.localStorage.getItem(VAULT_STORAGE_KEY);
 assert.equal(raw.includes(pass)||raw.includes(other),false);
 JSON.parse(raw).forEach(assertCiphertextOnly);
 const unlock=async (address,password)=>{
  e('vaultSaved').value=address;e('vaultPassword').value=password;
  await e('unlockVault').onclick();
  assert.match(e('vaultStatus').textContent,/wallet unlocked/);
  assert.equal(e('vaultAddress').value,address);
  assert.equal(e('vaultPassword').value,'');
 };
 await unlock(first,pass);assert.equal(funds,0);
 await e('fundVault').onclick();
 assert.equal(funds,1);assert.match(e('vaultFundingState').textContent,/Ready/);
 await unlock(second,other);
 assert.equal(funds,1);assert.match(e('vaultFundingState').textContent,/not checked/);
 w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(e('vaultActive').hidden,true);
 assert.deepEqual(listVaults(w.localStorage).map(v=>v.address),[first,second]);
 assert.equal(e('protectedConnect').disabled,false);
});

test('UI imports authenticated backup and refuses to replace saved wallets without removal',async t=>{
 const html=readFileSync(new URL('../web/protected.html',import.meta.url),'utf8');
 const dom=new JSDOM(html,{url:'https://restore.example/protected'});
 t.after(()=>dom.window.close());const w=dom.window,e=id=>w.document.getElementById(id);
 const record=await createProtectedVault(pass);
 const file=JSON.stringify(record);
 await mountProtected(w.document,w,{configured:true});
 Object.defineProperty(e('vaultBackupFile'),'files',{value:[{size:file.length,text:async()=>file}]});
 const importWith=async p=>{e('vaultImportAck').checked=true;e('vaultBackupPassword').value=p;await e('importVault').onclick();};
 await importWith(other);
 assert.match(e('vaultStatus').textContent,/Could not unlock/);
 assert.equal(w.localStorage.getItem(VAULT_STORAGE_KEY),null);
 await importWith(pass);
 assert.match(e('vaultStatus').textContent,/backup verified and saved/);
 assert.equal(e('vaultActive').hidden,true);
 assert.equal(listVaults(w.localStorage).length,1);
 await importWith(pass);
 assert.match(e('vaultStatus').textContent,/already saved/);
 assert.equal(listVaults(w.localStorage).length,1);
});
