import {formatXlm, orderFragment} from './order-read.mjs';
export const UNIT = 10_000_000n;
export const orderUrl = order => '/order' + orderFragment(order);
const bookKey = 'sako.testnet.orders.v1';
export function orderBook(host) {
  try {
    const data = JSON.parse(host.localStorage.getItem(bookKey) || '[]');
    return Array.isArray(data) ? data.filter(row => row && typeof row.id === 'string' && row.manifest).slice(0,40) : [];
  } catch { return []; }
}
export function saveOrder(host, order, remove=false) {
  const rows = orderBook(host).filter(row => row.id !== order.id);
  try {
    host.localStorage.setItem(bookKey, JSON.stringify((remove ? rows : [order,...rows]).slice(0,40)));
    return true;
  } catch { return false; }
}
export function timeLeft(deadline, now=Date.now()) {
  const seconds = Number(deadline) - Math.floor(now / 1000);
  if (seconds <= 0) return 'Deadline passed';
  if (seconds < 3600) return 'Less than an hour left';
  const count = Math.ceil(seconds / (seconds < 86400 ? 3600 : 86400));
  const unit = seconds < 86400 ? 'hour' : 'day';
  return count + ' ' + unit + (count === 1 ? '' : 's') + ' left';
}
export function percentage(raised, target) {
  return target > 0n ? Math.min(100, Math.max(0, Number((raised * 100n) / target))) : 0;
}
export function personalLine(paid, share) {
  if (paid === null) return 'Connect a testnet wallet to check your contribution. No signature needed.';
  if (paid === undefined) return 'Could not verify your contribution. Try refreshing.';
  if (!share) return formatXlm(paid) + ' test XLM contributed · no personal target set';
  const target = BigInt(share) * UNIT;
  return formatXlm(paid) + ' of ' + formatXlm(target) + ' test XLM · ' +
    (paid >= target ? 'share covered' : formatXlm(target - paid) + ' left');
}
export function reminder(order, paid, share, now=Date.now()) {
  if (order.paid) return 'Goal reached · payout completed';
  if (Number(order.deadline) * 1000 <= now) {
    if (paid > 0n) return 'Refund available · claim ' + formatXlm(paid) + ' test XLM';
    return 'Deadline missed · open order for refund status';
  }
  if (share && paid !== null && paid !== undefined) {
    const remaining = BigInt(share) * UNIT - paid;
    if (remaining > 0n) return timeLeft(order.deadline,now) + ' · ' + formatXlm(remaining) + ' test XLM left on your share';
    return timeLeft(order.deadline,now) + ' · your share is covered';
  }
  return timeLeft(order.deadline,now) + ' · ' + formatXlm(order.target - order.raised) + ' test XLM left for the group';
}
export function parseXlm(value) {
  const match = /^(\d{1,7})(?:\.(\d{1,7}))?$/.exec(String(value).trim());
  if (!match) return 0n;
  const result = BigInt(match[1])*UNIT + BigInt((match[2]||'').padEnd(7,'0'));
  return result <= 1_000_000n*UNIT ? result : 0n;
}
