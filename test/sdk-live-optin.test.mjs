import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

test('the SDK lifecycle must explicitly opt in before creating a Testnet journal',()=>{
  const runner=fileURLToPath(new URL('../examples/protected-lifecycle-testnet.mjs',import.meta.url));
  const out=join(tmpdir(),'sako-no-write-'+randomUUID());
  const env={...process.env};delete env.SAKO_TESTNET_WRITE;
  const processResult=spawnSync(process.execPath,[runner,'settlement',out],{env,encoding:'utf8',timeout:10000});
  assert.equal(processResult.status,1);
  assert.match(processResult.stderr,/Set SAKO_TESTNET_WRITE=1/);
  assert.equal(existsSync(out),false);
});
