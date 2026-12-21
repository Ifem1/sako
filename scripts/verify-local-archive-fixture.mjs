import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rpc, xdr } from '@stellar/stellar-sdk';
import { protectedWasmHash } from '../protected-code.mjs';
import { USDC_V3_WASM_HASH } from '../protected-assets.mjs';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || !['--v2','--v3'].includes(args[0]))) throw Error('Choose --v2 (default) or --v3.');
const version = args[0] === '--v3' ? 3 : 2;
const pinned = version === 3 ? USDC_V3_WASM_HASH : protectedWasmHash;
const fromFile = process.env.SAKO_RECOVERY_WASM;
const tmp = fromFile ? null : mkdtempSync(join(tmpdir(), 'sako-archive-'));
const wasmPath = fromFile ?? join(tmp, `protected-v${version}.wasm`);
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
  if (createHash('sha256').update(bytes).digest('hex') !== pinned) throw Error(`The WASM does not match the pinned V${version} Testnet build.`);
  console.log(`V${version} deployed bytecode verified:`, pinned, bytes.length, 'bytes');
  const r = spawnSync('cargo', [
    'test', '--locked', '--manifest-path', `contract-v${version}/Cargo.toml`,
    'expired_participant_snapshot', '--', '--ignored',
  ], {cwd, env: {...process.env, SAKO_RECOVERY_WASM: wasmPath}, stdio:'inherit'});
  if (r.error || r.status !== 0) throw r.error ?? Error('Local host test failed.');
} finally {
  if (tmp) rmSync(tmp, {force:true, recursive:true});
}
