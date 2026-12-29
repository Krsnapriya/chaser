import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcile, followUpBrief, receiptsFrom, clocks } from '../lib/obligations.mjs';
import { owed } from '../lib/rights.mjs';

// ATM kept ₹5,000 on 20 Dec. T+5 → deadline 25 Dec. ₹100 a day after that, to the account holder.
const base = () => ({
  amount: 5000, problem: 'ATM did not give cash', ask: 'reversal',
  rights: owed({ kind: 'atm', txnDate: '2026-12-20', today: '2026-12-28' }),
  promises: [{ at: '2026-12-28T10:00:00Z', type: 'explicit', amount: 5000, amountRole: 'promised', days: 3, dayType: 'calendar', quote: 'Your 5000 rupees will be reversed within 3 days to the account.', compensation: 'refused', reference: 'CMP4471' }],
  receipts: [],
});

test('two separate debts: principal and compensation', () => {
  const r = reconcile(base(), '2026-12-28');
  assert.deepEqual(r.obligations.map((o) => [o.part, o.owed, o.open]), [['principal', 5000, 5000], ['compensation', 300, 300]]);
  assert.equal(r.resolved, false);
});

test('principal back does NOT close compensation; compensation freezes on the reversal date', () => {
  const c = base();
  c.receipts = receiptsFrom({ principal: 5000, date: '2027-01-02' }, c, '2027-01-05');
  const r = reconcile(c, '2027-01-05');
  const comp = r.obligations.find((o) => o.part === 'compensation');
  assert.equal(r.obligations[0].open, 0);
  assert.equal(comp.owed, 800, '25 Dec → 2 Jan is 8 days late, not 11');
  assert.equal(comp.frozen, true);
  assert.equal(r.open, 800); assert.equal(r.resolved, false);
});

test('partial refund: only the rest stays open', () => {
  const c = base();
  c.receipts = receiptsFrom({ principal: 3000, date: '2026-12-29' }, c, '2026-12-30');
  const r = reconcile(c, '2026-12-30');
  assert.equal(r.obligations[0].open, 2000);
  assert.equal(r.obligations[1].frozen, false, 'compensation keeps growing while principal is short');
});

test('the company saying it is paid closes nothing', () => {
  const c = base(); c.promises[0].creditedClaims = ['The amount was credited back on Monday.'];
  const r = reconcile(c, '2026-12-30');
  assert.equal(r.obligations[0].companySaysPaid, true); assert.equal(r.obligations[0].open, 5000);
});

test('a later "another 7 days" keeps the RBI deadline and counts the missed promise', () => {
  const c = base();
  c.promises.push({ at: '2027-01-02T10:00:00Z', type: 'superseding', days: 7, dayType: 'calendar', quote: 'Please allow another seven days for the credit.' });
  const k = clocks(c, '2027-01-03');
  assert.equal(k.rbiDeadline, '2026-12-25');
  assert.deepEqual(k.promised.map((p) => p.due), ['2026-12-31', '2027-01-09']);
  assert.equal(k.missed, 1);
});

test('follow-up asks only for what is open and quotes their words', () => {
  const c = base();
  c.receipts = receiptsFrom({ principal: 5000, date: '2027-01-02' }, c, '2027-01-05');
  const b = followUpBrief(c, '2027-01-05');
  assert.equal(b.principal, 0); assert.equal(b.compensation, 800);
  assert.match(b.text, /your colleague said: "Your 5000 rupees will be reversed/);
  assert.doesNotMatch(b.text, /has not arrived/);
});

test('receipts: over-reporting is refused, compensation is never assumed', () => {
  const c = base();
  assert.throws(() => receiptsFrom({ principal: 6000 }, c, '2026-12-30'), /more than/);
  const r = receiptsFrom({}, c, '2026-12-30');
  assert.deepEqual(r, [], 'missing input never marks money received');
  assert.deepEqual(receiptsFrom({principal:5000},c,'2026-12-30').map(x=>[x.part,x.amount]),[['principal',5000]]);
});

test('all paid: resolved', () => {
  const c = base();
  c.receipts = receiptsFrom({ principal: 5000, date: '2027-01-02' }, c, '2027-01-05');
  c.receipts.push(...receiptsFrom({ principal: 0, compensation: 800 }, c, '2027-01-06'));
  assert.equal(reconcile(c, '2027-01-06').resolved, true);
});

test('once the money is back, the follow-up asks only about compensation', async () => {
  const { followUpBrief } = await import('../lib/obligations.mjs');
  const c = { amount: 5000, rights: { payee: 'you', kind: 'atm', txnDate: '2026-12-20', days: 5, compensation: 300 }, paymentType: 'atm', txnDate: '2026-12-20', promises: [], receipts: [{ part: 'principal', amount: 5000, date: '2026-12-28' }] };
  const b = followUpBrief(c, '2026-12-28');
  assert.equal(b.principal, 0);
  assert.ok(b.questions.every((q) => !/refund approved/.test(q)));
});

test('working days skip weekends (Fri 25 Dec 2026 + 5 working days = Fri 1 Jan 2027)', async () => {
  const { addWorkingDays } = await import('../lib/obligations.mjs');
  assert.equal(addWorkingDays('2026-12-25', 5), '2027-01-01');
});
