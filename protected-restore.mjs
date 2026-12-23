import {
  Account, Address, Contract, Keypair, Networks, Operation, SorobanDataBuilder, StrKey,
  TransactionBuilder, nativeToScVal, scValToNative, xdr,
} from '@stellar/stellar-sdk';
import {pause, server} from './network.mjs';
import {protectedWasmHash} from './protected-code.mjs';
import {USDC_V3_WASM_HASH} from './protected-assets.mjs';
import {wasmHash as immediateWasmHash} from './contract-hash.mjs';

const MAX_FEE = 100_000_000n; // 10 test XLM maximum charged for a voluntary restore
const BASE_FEE = 10_000n; // fee bid: 0.001 test XLM
const MAX_PREVIEW_AGE_SECONDS = 90;
const knownPlans = new WeakMap();
const keyId = key => key.toXDR('base64');
const fingerprint = tx => tx.hash().toString('hex');
const wallet = value => typeof value === 'string' && StrKey.isValidEd25519PublicKey(value);
const ledger = scope => {
  const version = scope?.version === undefined ? 2 : scope.version;
  const candidate=scope?.v4WasmHash;
  const hash = version===2 ? protectedWasmHash : version===3 ? USDC_V3_WASM_HASH :
    version===4 && ![immediateWasmHash,protectedWasmHash,USDC_V3_WASM_HASH].includes(candidate) ? candidate : null;
  if (!scope || !StrKey.isValidContract(scope.orderId ?? '') ||
      (scope.participant != null && !wallet(scope.participant)) ||
      !/^[a-f0-9]{64}$/.test(hash ?? '')) {
    throw new Error('A supported protected order version and valid Stellar Testnet address are required.');
  }
  const contract = new Address(scope.orderId).toScAddress();
  const persistence = xdr.ContractDataDurability.persistent();
  const makeData = key => xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract, key, durability:persistence,
  }));
  const instance = makeData(xdr.ScVal.scvLedgerKeyContractInstance());
  const code = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({
    hash: Uint8Array.from(hash.match(/.{2}/g), byte=>parseInt(byte,16)),
  }));
  const person = scope.participant == null ? null : makeData(nativeToScVal([
    'Participant', Address.fromString(scope.participant),
  ], {type:['symbol','address']}));
  return {instance,code,person,allowed:new Map([
    [keyId(instance),'order state'],[keyId(code),'protected contract code'],
    ...(person ? [[keyId(person),'your contribution record']] : []),
  ])};
};
const txData = data => {
  if (data == null) throw new Error('Stellar did not include storage details.');
  return typeof data.build === 'function' ? data.build() : new SorobanDataBuilder(data).build();
};
const keySet = (keys, allowed) => {
  const ids = keys.map(keyId);
  if (keys.length === 0 || new Set(ids).size !== ids.length || ids.some(id => !allowed.has(id)))
    throw new Error('The proposed restore includes storage outside this protected order.');
  return ids;
};
const archiveList = data => {
  const ext = data.ext();
  if (ext.switch() === 0) return [];
  if (ext.switch() !== 1) throw new Error('Unknown Stellar storage format.');
  const indices = ext.resourceExt().archivedSorobanEntries();
  const rw = data.resources().footprint().readWrite();
  if (new Set(indices).size !== indices.length || indices.some(i => !Number.isSafeInteger(i) || i < 0 || i >= rw.length)) {
    throw new Error('Invalid Stellar archive indices.');
  }
  return indices.map(i => rw[i]);
};
const sameSet = (x,y) => x.length === y.length && x.every(key => y.includes(key));

/** Guard ordinary reads/writes against implicitly added fee-bearing restorations. */
export function simulationNeedsStorageRestore(sim) {
  if (sim?.restorePreamble) return true;
  return sim?.transactionData != null && archiveList(txData(sim.transactionData)).length > 0;
}

export function transactionNeedsStorageRestore(tx) {
  const ext=tx.toEnvelope().v1().tx().ext();
  return ext.switch()===1 && archiveList(ext.sorobanData()).length > 0;
}


function inspect(sim, scope) {
  const {allowed,instance,code} = ledger(scope);
  const unknown = reason => ({kind:'unavailable',reason});
  if (!sim || typeof sim !== 'object' || sim.error) {
    return unknown('Stellar could not verify storage. A missing lookup does not identify archived or absent data.');
  }
  try {
    const invocation = txData(sim.transactionData);
    const uses = invocation.resources().footprint();
    const used = [...uses.readOnly(),...uses.readWrite()];
    // A read simulation travels through the exact order and the pinned WASM.
    // A legacy preamble alone, without that evidence, is not enough to spend a fee.
    if (![instance,code].every(expected => used.some(key => keyId(key) === keyId(expected)))) {
      return unknown('This lookup could not verify both the protected order and its known contract code.');
    }
    const storages = archiveList(invocation);
    let keys = storages;
    if (sim.restorePreamble) {
      const restoreData = txData(sim.restorePreamble.transactionData);
      if (restoreData.resources().footprint().readOnly().length !== 0)
        return unknown('Stellar proposed a restore with an unexpected read-only footprint.');
      const manual = restoreData.resources().footprint().readWrite();
      if (storages.length && !sameSet(storages.map(keyId),manual.map(keyId)))
        return unknown('Stellar returned inconsistent archive scopes. Check the order again.');
      keys = manual;
    }
    if (keys.length || sim.restorePreamble) {
      const ids = keySet(keys,allowed);
      return {kind:'archived',keys,labels:ids.map(id=>allowed.get(id))};
    }
    if (!sim.result?.retval) return unknown('Stellar did not return an authoritative storage value.');
    const value = scValToNative(sim.result.retval);
    if (scope.participant != null) {
      // Rust Option::None is the only affirmative proof there is no member record.
      if (sim.result.retval.switch().name === 'scvVoid') return {kind:'not-recorded'};
      if (!value || typeof value.deposited!=='bigint' || value.deposited<=0n ||
          typeof value.refunded!=='boolean' || typeof value.approved!=='boolean') {
        return unknown('Stellar returned an unexpected participant record.');
      }
    }
    return {kind:'readable',value};
  } catch {
    return unknown('Stellar returned invalid, unexpected, or unrelated storage details.');
  }
}

/** Classify only a simulation of the known order() or participant(wallet) reader. */
export function inspectStorageSimulation(sim, scope) {
  const result = inspect(sim,scope);
  if (result.kind !== 'archived') return result;
  return {kind:'archived',entries:[...result.labels]};
}

async function testnet(rpcServer) {
  if ((await rpcServer.getNetwork()).passphrase !== Networks.TESTNET)
    throw new Error('Storage recovery only works on Stellar Testnet.');
}
const build = (account, operation, data) => {
  const builder = new TransactionBuilder(new Account(account.accountId(),account.sequenceNumber()), {
    networkPassphrase:Networks.TESTNET,fee:BASE_FEE.toString(),
  }).setTimeout(MAX_PREVIEW_AGE_SECONDS).addOperation(operation);
  return (data ? builder.setSorobanData(data) : builder).build();
};

/**
 * Probe using an unsigned immutable read, then quote an explicit RestoreFootprint.
 * This method never signs or sends and only inspects the payer's own member record.
 */
export async function prepareProtectedRestore({orderId,source,participant,version=2,v4WasmHash}, {rpcServer=server}={}) {
  if (!wallet(source) || (participant != null && (participant!==source || !wallet(participant))))
    throw new Error('Use your own connected Stellar Testnet wallet to check a recovery.');
  const scope = {orderId,participant,version,v4WasmHash};
  const {allowed} = ledger(scope);
  await testnet(rpcServer);
  const account = await rpcServer.getAccount(source);
  if (account.accountId()!==source) throw new Error('Stellar did not return the selected wallet.');
  const contract = new Contract(orderId);
  const probe = build(account, participant == null ? contract.call('order')
    : contract.call('participant', Address.fromString(participant).toScVal()));
  const inspected = inspect(await rpcServer.simulateTransaction(probe),scope);
  if (inspected.kind==='unavailable') return inspected;
  if (inspected.kind!=='archived') return {kind:inspected.kind};
  const requested = keySet(inspected.keys,allowed);
  const template = build(account,Operation.restoreFootprint({}),
    new SorobanDataBuilder().setFootprint([],inspected.keys).build());
  const quote = await rpcServer.simulateTransaction(template);
  if (!quote || quote.error || quote.restorePreamble)
    throw new Error('Stellar could not give a current storage recovery quote. Check again later.');
  const data = txData(quote.transactionData);
  const footprint = data.resources().footprint();
  if (footprint.readOnly().length || !sameSet(requested,keySet(footprint.readWrite(),allowed)) || archiveList(data).length)
    throw new Error('Stellar changed the storage scope or archive format. No transaction was sent.');
  const resource = data.resourceFee().toBigInt();
  if (!/^[0-9]{1,10}$/.test(quote.minResourceFee ?? '') ||
      resource !== BigInt(quote.minResourceFee) || resource <= 0n ||
      resource + BASE_FEE > MAX_FEE) {
    throw new Error('Storage recovery fee is unverified or exceeds the 10 test XLM limit. No transaction was sent.');
  }
  const tx = build(account,Operation.restoreFootprint({}),data);
  const expectedFee = resource + BASE_FEE;
  if (tx.operations.length!==1 || tx.operations[0].type!=='restoreFootprint' ||
      tx.source!==source || BigInt(tx.fee)!==expectedFee)
    throw new Error('The recovery quote did not produce the expected Stellar Testnet transaction.');
  const plan = Object.freeze({
    kind:'archive-restore',network:'Stellar Testnet',orderId,source,version,
    entries:Object.freeze(inspected.labels.slice()),
    feeStroops:expectedFee.toString(), expiresAt:Number(tx.timeBounds.maxTime),
    hash:fingerprint(tx),
  });
  knownPlans.set(plan,{unsignedXdr:tx.toXDR(),rpcServer});
  return plan;
}

/**
 * Request explicit approval for the storage-only instruction. The approval callback
 * must independently show plan.entries and plan.feeStroops and return literal true.
 * Never call this from a page load, poll, or contribution/refund button.
 */
export async function submitProtectedRestore(plan,{
  signer,authorize,rpcServer=server,onPending,onFinal,sleep=pause,
}={}) {
  const original = knownPlans.get(plan);
  if (!original || rpcServer!==original.rpcServer || typeof authorize!=='function' ||
      signer?.publicKey?.()!==plan.source)
    throw new Error('Obtain a fresh storage recovery quote with your connected wallet.');
  const verifyTime = () => {
    if (Math.floor(Date.now()/1000) >= plan.expiresAt)
      throw new Error('The storage recovery quote expired. No transaction was sent.');
  };
  verifyTime();
  // Reserve before awaiting RPC or approval: concurrent taps cannot open two approvals.
  knownPlans.delete(plan);
  await testnet(rpcServer);
  if (await authorize(plan)!==true)
    throw new Error('Storage recovery was not approved. No transaction was sent.');
  verifyTime();
  if (signer.publicKey()!==plan.source) throw new Error('The connected wallet changed. Nothing was sent.');
  const returned = await signer.sign(TransactionBuilder.fromXDR(original.unsignedXdr,Networks.TESTNET));
  const signed = returned?.toXDR ? TransactionBuilder.fromXDR(returned.toXDR(),Networks.TESTNET) : null;
  if (!signed || fingerprint(signed)!==plan.hash || signed.operations?.length!==1 ||
      signed.operations[0].type!=='restoreFootprint' ||
      !signed.signatures.some(s=>Keypair.fromPublicKey(plan.source).verify(signed.hash(),s.signature()))) {
    throw new Error('The wallet did not authorize the reviewed storage-only transaction. Nothing was sent.');
  }
  verifyTime();
  if (signer.publicKey()!==plan.source) throw new Error('The connected wallet changed. Nothing was sent.');
  if (onPending) await onPending(plan.hash,plan.expiresAt);
  let receipt;
  try {
    const submitted = await rpcServer.sendTransaction(signed);
    if (submitted.hash!==plan.hash) throw new Error('Could not verify the recovery receipt link.');
    for (let i=0;i<18;i++) {
      const candidate = await rpcServer.getTransaction(plan.hash);
      if (candidate.status==='SUCCESS' || candidate.status==='FAILED') {
        if (candidate.txHash!==plan.hash) throw new Error('Could not verify the recovery receipt link.');
        receipt=candidate;
        break;
      }
      if (submitted.status==='ERROR' || submitted.status==='TRY_AGAIN_LATER') break;
      await sleep(1100);
    }
  } catch { /* Keep uncertain submissions discoverable by the hash captured above. */ }
  if (!receipt) {
    const pending = new Error('Storage recovery outcome is not confirmed. Check the exact transaction before retrying.');
    pending.transactionHash=plan.hash;
    throw pending;
  }
  if (onFinal) await onFinal(receipt);
  if (receipt.status!=='SUCCESS') {
    const failed = new Error('Stellar recorded the recovery as failed. A fee may still have been charged.');
    failed.transactionHash=plan.hash;
    throw failed;
  }
  return receipt;
}
