import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
test('all static pages are compatible with an external-module-only production policy', async () => {
  const pages = (await readdir(new URL('web/', root))).filter(name => name.endsWith('.html'));
  for (const page of pages) {
    const html = await readFile(new URL('web/' + page, root), 'utf8');
    for (const match of html.matchAll(/<script\b([^>]*)>/gi)) {
      assert.match(match[1], /\bsrc="\/[\w./-]+"/, page);
    }
    assert.doesNotMatch(html, /\s(?:style|on(?:click|load|error|submit))\s*=/i, page);
  }
});
test('deployment permits only explicit public Stellar Testnet transport and never inline JS', async () => {
  const conf = JSON.parse(await readFile(new URL('vercel.json', root), 'utf8'));
  const headers = Object.fromEntries(conf.headers.flatMap(group => group.headers).map(({ key, value }) => [key, value]));
  assert.match(headers['Content-Security-Policy'], /script-src 'self';/);
  assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-inline|unsafe-eval|https:\/\/horizon\.stellar\.org|\*/);
  assert.match(headers['Content-Security-Policy'], /https:\/\/soroban-testnet\.stellar\.org/);
  assert.match(headers['Content-Security-Policy'], /https:\/\/friendbot\.stellar\.org/);
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'no-referrer');
});
