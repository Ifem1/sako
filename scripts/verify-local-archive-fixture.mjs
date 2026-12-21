import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rpc, xdr } from '@stellar/stellar-sdk';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const pinned = '728c1b82d37f9e129d299e35690257c266d8fa25e912b8f83348f03ed24be276';
const fromFile = process.env.SAKO_RECOVERY_WASM;
const tmp = fromFile ? null : mkdtempSync(join(tmpdir(), 'sako-archive-'));
const wasmPath = fromFile ?? join(tmp, 'protected-v2.wasm');
try {
  if (!fromFile) {
    const soroban = new rpc.Server('https://soroban-testnet.stellar.org', {timeout: 20_000});
    const key = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({hash: Buffer.from(pinned, 'hex')}));
    const {entries} = await soroban.getLedgerEntries(key);
    const entry = entries.find(e => e.key.toXDR('hex') === key.toXDR('hex'));
    if (!entry) throw Error('Pinned Testnet WASM unavailable. Supply a verified local copy as SAKO_RECOVERY_WASM.');
    writeFileSync(wasmPath, entry.val.contractCode().code(), {mode: 0o600});
  }
  const bytes = readFileSync(wasmPath);
  if (createHash('sha256').update(bytes).digest('hex') !== pinned) throw Error('The WASM does not match the audited V2 Testnet build.');
  console.log('V2 deployed bytecode verified:', pinned, bytes.length, 'bytes');
  const r = spawnSync('cargo', [
    'test', '--locked', '--manifest-path', 'contract-v2/Cargo.toml',
    'expired_participant_snapshot', '--', '--ignored',
  ], {cwd, env: {...process.env, SAKO_RECOVERY_WASM: wasmPath}, stdio:'inherit'});
  if (r.error || r.status !== 0) throw r.error ?? Error('Local host test failed.');
} finally {
  if (tmp) rmSync(tmp, {force:true, recursive:true});
}
