const orders = {
  food: {items:'Rice · 25 kg / Beans · 10 kg / Cooking oil · 5 L', supplier:'Market cooperative'},
  school: {items:'100 exercise books / 50 pencils / 4 boxes of chalk', supplier:'Community stationery shop'}
};
const el = id => document.getElementById(id);
let expired = false;
let phase = 'open';
let settlement;
function render() {
  const order = orders[el('example').value];
  const paid = phase === 'paid';
  const returned = phase === 'returned';
  const funded = paid || phase === 'funded';
  const amount = funded ? 100 : returned ? 60 : 80;
  el('order').className = phase;
  el('raised').textContent = amount;
  const track = document.querySelector('.track');
  track.setAttribute('aria-valuenow',amount);
  track.firstElementChild.style.width = amount+'%';
  el('items').textContent = order.items;
  el('state').textContent = paid ? 'Supplier paid' : funded ? 'Target reached' : returned ? 'Refund issued' : expired ? 'Deadline missed' : 'Collecting';
  el('result').textContent = paid ? '100 demo credits paid to '+order.supplier+'.' : funded ? 'Target reached. Releasing the group payment…' : returned ? 'Your 20 demo credits have been returned.' : expired ? 'The order closed at 80. Your 20 credits are available to reclaim.' : '20 credits to go. The full 100 will go to '+order.supplier+'.';
  el('action').disabled = phase !== 'open';
  el('action').textContent = paid ? '✓ Supplier paid' : funded ? 'Settling…' : returned ? '✓ Refund complete' : expired ? 'Claim your 20 credits' : 'Contribute the final 20 →';
  el('scenario').textContent = expired ? 'Try a successful order' : 'Try a missed deadline';
}
function reset(scenario=false) {
  clearTimeout(settlement);
  expired = scenario;
  phase = 'open';
  render();
}
el('reset').onclick = () => reset(expired);
el('example').onchange = () => reset(expired);
el('scenario').onclick = () => reset(!expired);
el('action').onclick = () => {
  if (phase !== 'open') return;
  if (expired) {
    phase = 'returned';
    render();
    return;
  }
  phase = 'funded';
  render();
  settlement = setTimeout(() => { phase = 'paid'; render(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550);
};
render();
