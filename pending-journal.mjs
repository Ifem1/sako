// One browser-origin journal across immediate and protected Testnet operations.
// Only metadata is saved. No envelope, signature, password or signing key.
export const immediatePendingKey='sako.testnet.v1.pending';
export const protectedPendingKey='sako.testnet.protected.pending';
const keys=[immediatePendingKey,protectedPendingKey];
const lockName='sako.testnet.pending-write';
export const validHash=hash=>typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash);

export function readPending(host,key,validate) {
  try {
    const raw=host.localStorage.getItem(key);
    if(raw===null||raw==='null')return null; // historical protected clear marker
    const record=JSON.parse(raw);
    if(!record||!validHash(record.hash)||!validate(record))throw Error();
    return record;
  } catch {throw Error('Can’t verify the saved transaction record. Do not retry a payment in this browser.');}
}
export function assertNoPending(host) {
  if(keys.some(key=>{const raw=host.localStorage.getItem(key);return raw!==null&&raw!=='null';}))
    throw Error('Check the saved Testnet transaction on its order page before signing another action.');
}
function exclusive(host,fn) {
  return host.navigator?.locks?.request ? host.navigator.locks.request(lockName,{mode:'exclusive'},fn) : fn();
}
export async function writePending(host,key,record) {
  if(!keys.includes(key)||!validHash(record?.hash))throw Error('No valid transaction reference. Nothing was broadcast.');
  return exclusive(host,()=>{
    assertNoPending(host);
    try {
      const value=JSON.stringify(record);
      host.localStorage.setItem(key,value);
      if(host.localStorage.getItem(key)!==value)throw Error();
    } catch {throw Error('The browser could not save a pending transaction reference. Nothing was broadcast.');}
  });
}
export async function removePending(host,key,hash,validate) {
  return exclusive(host,()=>{
    if(readPending(host,key,validate)?.hash!==hash)return false;
    host.localStorage.removeItem(key);
    return true;
  });
}
export function matchingReceipt(result,hash) {
  if(result?.txHash!==hash)throw Error('Could not verify the returned transaction hash. Nothing was resent.');
  return result;
}
export function expiredWithinRetainedHistory(result,expires,started) {
  const newest=Number(result?.latestLedgerCloseTime), oldest=Number(result?.oldestLedgerCloseTime);
  return result?.status==='NOT_FOUND'&&Number.isSafeInteger(oldest)&&oldest>0&&
    Number.isSafeInteger(newest)&&Number.isSafeInteger(expires)&&Number.isSafeInteger(started)&&
    newest>expires+15&&oldest<=started;
}
