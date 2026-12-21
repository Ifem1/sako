import assert from 'node:assert/strict';
import test from 'node:test';
import { basename } from 'node:path';
import { resolveDemoFile } from '../scripts/serve-demo.mjs';

test('local one-command demo follows the same public page rewrites as deployment',()=>{
 assert.equal(basename(resolveDemoFile('/').file),'index.html');
 assert.equal(basename(resolveDemoFile('/protected?ref=demo').file),'protected.html');
 assert.equal(basename(resolveDemoFile('/supplier/').file),'protected.html');
 assert.equal(basename(resolveDemoFile('/refunds').file),'workspace.html');
 assert.equal(basename(resolveDemoFile('/judge').file),'judge.html');
 assert.equal(resolveDemoFile('/protected.js').contentType,'text/javascript; charset=utf-8');
});

test('local demo only resolves permitted static file paths',()=>{
 for(const target of ['//external.example/x.js','/../README.md','/%2e%2e/test.js','/contract/Cargo.toml','/LICENSE','/secrets.json'])
   assert.equal(resolveDemoFile(target),null,target);
});
