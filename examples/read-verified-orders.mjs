import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readOrder, verifyInvocation, release} from '../sdk/index.mjs';
const fixture=JSON.parse(readFileSync(new URL('../evidence/protected-testnet.json',import.meta.url)));
const payout=fixture.calls.find(row=>row.label.endsWith('majority-approval-and-payout'));
for(const [label, sample] of [['Paid',fixture.settled],['Refunded',fixture.timedOut]]) {
 const order=await readOrder({id:sample.id,manifest:sample.manifest});
 assert.equal(order.settled,label==='Paid');
 if(label==='Refunded')assert.equal(order.refunded,order.funded);
 console.log(label, release.network, sample.id, order.status, 'funded stroops:',String(order.funded));
}
const checked=await verifyInvocation({hash:payout.hash,contractId:fixture.settled.id,method:'approve'});
assert.equal(checked.verified,true);
console.log('Verified approve invocation',payout.hash,'fee stroops:',String(checked.feeStroops));
