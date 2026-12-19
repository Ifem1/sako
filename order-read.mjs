import {Address, Asset, scValToNative, xdr} from '@stellar/stellar-sdk';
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


export function formatXlm(stroops) {
  const units = 10_000_000n;
  const whole = (stroops / units).toLocaleString('en');
  const fraction = (stroops % units).toString().padStart(7, '0').replace(/0+$/, '');
  return fraction ? whole + '.' + fraction : whole;
}

export async function readContribution(orderId, address, rpcServer = server) {
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(orderId).toScAddress(),
    key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('Contribution'), new Address(address).toScVal()]),
    durability: xdr.ContractDataDurability.persistent(),
  }));
  const response = await rpcServer.getLedgerEntries(key);
  if (response.entries.length === 0) return 0n;
  const entry = response.entries[0];
  const amount = scValToNative(entry.val.contractData().val());
  if (typeof amount !== 'bigint' || amount < 0n) throw new Error('Could not verify the contribution on Stellar Testnet.');
  return amount;
}
