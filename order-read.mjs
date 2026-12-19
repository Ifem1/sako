import {Asset, scValToNative, xdr} from '@stellar/stellar-sdk';
import {network, server} from './network.mjs';
import {wasmHash} from './contract-hash.mjs';
export const SAMPLE = {
  id:'CC7ADRNSL5NB3FP7BX5HDRRDX25CX6JTWVSXSBKSN4NM3M33APVSXC32',
  manifest:{title:'Classroom supplies',items:['Exercise books','Pencils']},
};
export const EXAMPLE_PAYOUT = '8886ce8460d10173c18f9051025693414e8c0f25a7212e001a5d1c42e256466a';
export function orderFragment(order) {
  return '#order=' + encodeURIComponent(JSON.stringify(order));
}

export async function readOrder(id, rpcServer = server) {
  const entry = await rpcServer.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance());
  const instance = entry.val.contractData().val().instance();
  const executable = instance.executable();
  if (executable.switch() !== xdr.ContractExecutableType.contractExecutableWasm() ||
      Array.from(executable.wasmHash(), b => b.toString(16).padStart(2,'0')).join('') !== wasmHash) {
    throw new Error('This link does not point to a Sako order.');
  }
  const row = instance.storage()?.find(item => {
    const key = scValToNative(item.key());
    return Array.isArray(key) && key.length === 1 && key[0] === 'Order';
  });
  if (!row) throw new Error('No order was found on this contract.');
  const order = scValToNative(row.val());
  if (order.asset !== Asset.native().contractId(network)) throw new Error('This order does not use test XLM.');
  return {...order, updatedLedger: entry.lastModifiedLedgerSeq};
}
