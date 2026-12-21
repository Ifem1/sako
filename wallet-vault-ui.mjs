import {createProtectedVault,openProtectedVault,parseVaultBackup,listVaults,saveVault,deleteVault,VAULT_FILE_LIMIT,VAULT_STORAGE_KEY} from './wallet-vault.mjs';

const IDLE_MS=5*60*1000;
export function mountWalletVault(doc,host,{enabled,run,review,confirmSignature,ready,changed,canUse,busy,openVault=openProtectedVault}) {
 const el=id=>doc.getElementById(id);
 const status=message=>{el('vaultStatus').textContent=message;};
 let session,idleUntil,timer,epoch=0,available=enabled&&host.isSecureContext!==false;
 const storage=()=>host.localStorage;
 let records=[];
 function render() {
  el('walletVault').hidden=!enabled;
  el('vaultControls').hidden=!available;
  el('vaultUnavailable').hidden=available;
  if(!available)return;
  el('vaultActive').hidden=!session;
  el('vaultAddress').value=session?.address??'';
  if(session){
   el('vaultFundingState').textContent=session.funded?'Verified Testnet account. Ready for approved protected actions.':'Testnet funding not checked. Use Check or fund below.';
  }
  el('fundVault').disabled=busy()||!session||session.funded;
  el('createVault').disabled=el('unlockVault').disabled=el('importVault').disabled=el('removeVault').disabled=busy();
 }
 function populate(selected=el('vaultSaved').value) {
  records=listVaults(storage());
  const dropdown=el('vaultSaved');
  dropdown.replaceChildren(...[null,...records].map(record=>{
    const option=doc.createElement('option');
    option.value=record?.address??'';
    option.textContent=record?record.address.slice(0,8)+'…'+record.address.slice(-6):'Choose a saved Testnet wallet';
    return option;
  }));
  if(records.some(record=>record.address===selected))dropdown.value=selected;
 }
 function selected() {
  const address=el('vaultSaved').value;
  const result=listVaults(storage()).find(record=>record.address===address);
  if(!result)throw Error('Choose a saved encrypted Testnet wallet first.');
  return result;
 }
 function password(id) {
  const field=el(id),value=field.value;
  field.value='';
  return value;
 }
 function lock({announce=true}={}) {
  if(!session)return;
  session.retire();session=undefined;
  host.clearTimeout(timer);idleUntil=0;
  changed(false);render();
  if(announce) status('Encrypted wallet locked. Public orders remain viewable.');
 }
 function touch() {
   idleUntil=Date.now()+IDLE_MS;host.clearTimeout(timer);
   timer=host.setTimeout(()=>lock(),IDLE_MS);
 }
 function current() {
   if(session&&Date.now()>=idleUntil)lock();
   return session;
 }
 function activate(candidate) {
   lock({announce:false});
   session=candidate;touch();
   changed(true);render();
 }
 const wrappedConfirm=async details=>{
   if(!current())return false;
   const allowed=await confirmSignature(details);
   if(!current())return false;
   if(allowed)touch();
   return allowed;
 };
 const open=(record,passphrase)=>openVault(record,passphrase,{confirm:wrappedConfirm});
 const guard=()=>{
  if(!available||!canUse())throw Error('Discard your temporary wallet or finish checking a pending transaction first.');
 };
 function scrubInputs(){
   for(const id of ['vaultNewPassword','vaultRepeatPassword','vaultPassword','vaultBackupPassword','vaultBackupFile'])el(id).value='';
 }
 function on(id,action) {el(id).onclick=()=>run(async()=>{
  try{await action();}catch(error){status(error?.message??'Could not complete that encrypted-wallet action.');}
  finally{scrubInputs();render();}
 });}
 if(available)try{populate();}catch{available=false;status('Encrypted wallet storage is unavailable. Use a temporary wallet or open your backup in a different browser.');}
 on('createVault',async()=>{
   guard();
   if(!el('vaultCreateAck').checked)throw Error('Acknowledge the backup and Testnet limits first.');
   const first=password('vaultNewPassword'),second=password('vaultRepeatPassword');
   if(first!==second)throw Error('Those passphrases don’t match.');
   status('Encrypting the new Testnet wallet on this device…');
   const record=await createProtectedVault(first);
   saveVault(storage(),record);populate(record.address);
   el('vaultCreateAck').checked=false;
   status('Encrypted wallet saved. Unlock it with your passphrase, then export an encrypted backup.');
 });
 on('unlockVault',async()=>{
   guard();
   const attempt=epoch,record=selected(),passphrase=password('vaultPassword');
   status('Unlocking locally…');
   const candidate=await open(record,passphrase);
   if(epoch!==attempt||!canUse()){candidate.retire();throw Error('The wallet state changed. Try unlocking again.');}
   activate(candidate);
   status('Encrypted Testnet wallet unlocked. Check its funding before signing. No transaction was sent.');
 });
 on('importVault',async()=>{
   guard();
   if(!el('vaultImportAck').checked)throw Error('Acknowledge that this is an encrypted Sako Testnet backup first.');
   const file=el('vaultBackupFile').files?.[0];
   const passphrase=password('vaultBackupPassword');
   if(!file||file.size>VAULT_FILE_LIMIT)throw Error('Choose a small encrypted Sako .json backup.');
   const record=parseVaultBackup(await file.text());
   const candidate=await open(record,passphrase);
   // Authenticate the backup before persisting it. Import never makes it the signer.
   candidate.retire();
   saveVault(storage(),record);populate(record.address);
   el('vaultImportAck').checked=false;
   status('Encrypted backup verified and saved. Unlock it when ready.');
 });
 on('downloadVault',async()=>{
   if(!el('vaultExportAck').checked)throw Error('Acknowledge you need both your backup and passphrase.');
   const record=selected();
   if(!host.URL?.createObjectURL)throw Error('File download isn’t available in this browser.');
   const url=host.URL.createObjectURL(new host.Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
   const a=doc.createElement('a');a.href=url;a.download='sako-testnet-'+record.address.slice(0,8)+'.json';
   doc.body.append(a);a.click();a.remove();
   host.setTimeout(()=>host.URL.revokeObjectURL(url),500);
   el('vaultExportAck').checked=false;
   status('Requested download of the encrypted backup. Keep it and the passphrase somewhere safe.');
 });
 on('removeVault',async()=>{
   guard();
   const record=selected();
   if(!await review('Remove encrypted wallet from this browser?', 'Only remove this wallet if you have a separate encrypted backup and its passphrase. Sako cannot restore a deleted wallet.',[['Public wallet',record.address]],'Remove from this browser'))return;
   if(session?.address===record.address)lock({announce:false});
   deleteVault(storage(),record.address);populate();
   status('Encrypted wallet removed from this browser.');
 });
 on('fundVault',async()=>{
   guard();
   const active=current();
   if(!active)throw Error('Unlock your Testnet wallet first.');
   status('Checking the public address with Stellar Testnet…');
   await active.confirmFunding();
   if(current()!==active)throw Error('The wallet locked while checking funding. Unlock and check again.');
   await ready();
   touch();
   status('Testnet funding verified. No transaction was signed by your wallet.');
 });
 on('lockVault',async()=>{lock();});
 on('copyVaultAddress',async()=>{
   if(!current())return;
   try{await host.navigator.clipboard.writeText(session.address);status('Public address copied.');}
   catch{el('vaultAddress').focus();el('vaultAddress').select();status('Copy the selected public Testnet address.');}
 });
 host.addEventListener('pagehide',()=>{epoch++;scrubInputs();lock({announce:false});});
 host.addEventListener('storage',event=>{
   if(event.key===null||event.key===VAULT_STORAGE_KEY){
     try{populate();if(session&&!records.some(r=>r.address===session.address))lock();}
     catch{lock();status('Saved wallet storage couldn’t be read.');}
   }
 });
 render();
 return {current,render,lock,scrubInputs};
}
