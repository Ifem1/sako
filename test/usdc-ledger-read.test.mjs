import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getVerifiedOrder, parseProtectedFragment, protectedFragment } from '../protected-network.mjs';
import { release } from '../sdk/index.mjs';

test('hosted-invite code independently verifies genuine USDC paid and refunded fixtures', {
 skip:process.env.SAKO_TESTNET_READ!=='1', timeout:30000,
}, async()=>{
 const evidence=JSON.parse(await readFile(new URL('../evidence/official-usdc-testnet.json',import.meta.url),'utf8'));
 assert.equal(release.officialUsdc.sac,evidence.paymentToken);
 const toLink=({id,manifest})=>parseProtectedFragment(protectedFragment({id,manifest}));
 const a=await getVerifiedOrder(toLink(evidence.settled));
 assert.equal(a.asset,'USDC');
 assert.equal(a.contractVersion,3);
 assert.equal(a.status,'Settled');
 assert.equal(a.funded,10_000_000n);
 const b=await getVerifiedOrder(toLink(evidence.timedOut));
 assert.equal(b.asset,'USDC');
 assert.equal(b.status,'Refundable');
 assert.equal(b.funded,5_000_000n);
 assert.equal(b.refunded,b.funded);
});
