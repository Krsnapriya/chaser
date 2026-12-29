// The hard cases: what customer care says must not be read as more than it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkPromise, transcriptText } from '../lib/promise.mjs';

const call = (...company) => transcriptText([
  { role: 'agent', content: 'I am Chaser, an AI assistant calling for the customer. Please also register compensation of 300 rupees under RBI rules.' },
  ...company.map((content) => ({ role: 'user', content })),
]);
// The model is assumed to be wrong in the worst way: it claims a firm promise of the amount it sees.
const greedy = (amount, days, quote) => ({ reference: 'CMP4471', amount, days, quote, outcome: 'registered' });

test('"We cannot refund ₹800" is a refusal, not an agreement', () => {
  const p = checkPromise(greedy(800, null, 'We cannot refund ₹800 for this transaction.'), call('Ticket CMP4471.', 'We cannot refund ₹800 for this transaction.'));
  assert.equal(p.type, 'refusal'); assert.equal(p.amount, null); assert.deepEqual(p.refusedAmounts, [800]); assert.equal(p.outcome, 'registered');
});

test('"We will try to refund ₹800 in 3 days" is tentative: no amount, no date', () => {
  const p = checkPromise(greedy(800, 3, 'We will try to refund ₹800 in 3 days to your account.'), call('Ticket CMP4471.', 'We will try to refund ₹800 in 3 days to your account.'));
  assert.equal(p.type, 'tentative'); assert.equal(p.amount, null); assert.equal(p.days, null); assert.equal(p.indicativeDays, 3);
});

test('"original debit ₹5,000, but only ₹500 is refundable": a ₹500 partial offer, never ₹5,000', () => {
  const p = checkPromise(greedy(5000, null, 'Your original debit was ₹5,000, but only ₹500 is refundable.'), call('Ticket CMP4471.', 'Your original debit was ₹5,000, but only ₹500 is refundable.'));
  assert.equal(p.type, 'partial'); assert.notEqual(p.amount, 5000); assert.equal(p.amount, 500); assert.equal(p.amountRole, 'offered'); assert.deepEqual(p.offeredAmounts, [500]);
});

test('"The refund has been initiated" is a status update', () => {
  const p = checkPromise(greedy(2000, 3, 'The refund has been initiated from our side for you.'), call('Ticket CMP4471.', 'The refund has been initiated from our side for you.'));
  assert.equal(p.type, 'status'); assert.equal(p.amount, null); assert.equal(p.days, null);
});

test('"Refunds usually take five days" is not a promise', () => {
  const p = checkPromise(greedy(null, 5, 'Refunds usually take five days to reach the account.'), call('Ticket CMP4471.', 'Refunds usually take five days to reach the account.'));
  assert.equal(p.type, 'tentative'); assert.equal(p.days, null); assert.equal(p.indicativeDays, 5);
});

test('"Please allow another seven days" is a new promise that does not erase the old one', () => {
  const p = checkPromise(greedy(null, 7, 'Please allow another seven days for the credit.'), call('Ticket CMP4471.', 'Please allow another seven days for the credit.'));
  assert.equal(p.type, 'superseding'); assert.equal(p.days, 7);
});

test('conditional: "will be credited if verification is complete"', () => {
  const p = checkPromise(greedy(2000, 3, '2000 rupees will be credited in 3 days if verification is complete.'), call('Ticket CMP4471.', '2000 rupees will be credited in 3 days if verification is complete.'));
  assert.equal(p.type, 'conditional'); assert.equal(p.amount, null); assert.equal(p.days, null);
});

test('Chaser\'s own words are never the company\'s: compensation not promised', () => {
  const p = checkPromise({ reference: 'CMP4471', amount: 300, quote: 'Please also register compensation of 300 rupees under RBI rules.' }, call('Ticket CMP4471.', 'Okay sir.'));
  assert.equal(p.amount, null); assert.ok(!/compensation/.test(p.quote || '')); assert.equal(p.compensation, 'not_discussed');
});

test('unlabelled speakers: abstain entirely', () => {
  const p = checkPromise(greedy(2000, 3, 'I will refund 2000 rupees within 3 days to the account.'), 'Ticket CMP4471. I will refund 2000 rupees within 3 days to the account.');
  assert.equal(p.reference, null); assert.equal(p.amount, null); assert.equal(p.type, 'unverifiable'); assert.equal(p.speakers, 'unknown');
});

test('compensation refused is recorded; principal commitment still kept', () => {
  const p = checkPromise(greedy(5000, 3, 'Your 5000 rupees will be reversed within 3 days to the account.'),
    call('Ticket CMP4471.', 'Your 5000 rupees will be reversed within 3 days to the account.', 'We cannot give any compensation on this.'));
  assert.equal(p.type, 'explicit'); assert.equal(p.amount, 5000); assert.equal(p.days, 3); assert.equal(p.compensation, 'refused');
});

test('"already credited" is a claim, kept as evidence', () => {
  const p = checkPromise(greedy(5000, null, 'The amount has already been credited back to you.'), call('Ticket CMP4471.', 'The amount was credited back on Monday.'));
  assert.equal(p.creditedClaims.length, 1);
});

test('contradiction is surfaced', () => {
  const p = checkPromise(greedy(null, null, null), call('Ticket CMP4471.', 'We never promised any refund date.'));
  assert.match(p.contradiction, /never promised/);
});

test('spoken reference digits', () => {
  const p = checkPromise({ reference: '4471' }, call('Your ticket is double four seven one.'));
  assert.equal(p.reference, '4471');
});

test('a written reference is kept as written', () => {
  assert.equal(checkPromise({ reference: 'M2201' }, call('Ticket M2201.')).reference, 'M2201');
});

import { companyStatements } from '../lib/statements.mjs';
const one = (t) => companyStatements(`Company: ${t}`)[0];
const promised = (t) => one(t).amounts.filter((a) => a.role === 'promised').map((a) => a.value);

test('money said in words is read exactly, compounds included', () => {
  assert.deepEqual(promised('Twenty five thousand rupees will be credited in 3 days.'), [25000]);
  assert.deepEqual(promised('Seventy five thousand rupees will be refunded in 5 days.'), [75000]);
  assert.deepEqual(promised('Four thousand five hundred rupees will be credited in 3 days.'), [4500]);
  assert.deepEqual(promised('Eight hundred rupees will be credited within 2 days.'), [800]);
  assert.deepEqual(promised('Paanch hazaar rupaye 3 din mein aa jayenge.'), [5000]);
  assert.deepEqual(promised('We will credit 2.5k within 2 days.'), [2500]);
});

test('confirming a debit is not a promise to pay', () => {
  const s = one('I can confirm 5000 rupees was debited from your account.');
  assert.notEqual(s.type, 'explicit');
  assert.deepEqual(s.amounts.map((a) => a.role), ['debited']);
});

test('a double negative is not a refusal', () => {
  assert.deepEqual(promised('It is not that we will not refund, the 3200 rupees will be credited within 5 working days.'), [3200]);
});

test('a firm part survives a refusal of the rest', () => {
  const s = one('1500 hum kal tak de denge pakka, baaki 1500 ka refund nahi banta.');
  assert.equal(s.type, 'partial');
  assert.deepEqual(s.amounts.map((a) => [a.value, a.role]), [[1500, 'promised'], [1500, 'refused']]);
});

test('calendar days count as days; hedges still do not commit', () => {
  assert.equal(one('The full 5000 will be credited within three calendar days.').days, 3);
  assert.equal(one('We will try to refund five thousand within three days.').type, 'tentative');
});

import { deadlineIn } from '../lib/statements.mjs';
test('deadlines are typed bounds, not just numbers', () => {
  assert.deepEqual(deadlineIn('within 3 days'), { kind: 'within', min: null, max: 3, working: false });
  assert.equal(deadlineIn('in 2-3 days').kind, 'range');
  assert.equal(deadlineIn('after 3 days').kind, 'after');
  assert.equal(deadlineIn('within 48 hours').max, 2);
  assert.deepEqual(deadlineIn('by Friday'), { kind: 'date', text: 'Friday' });
  assert.equal(deadlineIn('we will refund it').kind, 'unknown');
});

test('a firm amount with a day range keeps the amount and leaves the date unresolved', () => {
  const s = companyStatements('Company: The 2900 rupees will be credited, it takes 2-3 days.')[0];
  assert.deepEqual(s.amounts.filter((a) => a.role === 'promised').map((a) => a.value), [2900]);
  assert.equal(s.days, null);
  assert.equal(s.deadline.kind, 'range');
});

const callOf = (...lines) => transcriptText([{ role: 'agent', content: 'I am Chaser, calling about a refund of 1430 rupees within 3 days.' }, ...lines.map((content) => ({ role: 'user', content }))]);
test('a later turn that takes it back cancels the promise', () => {
  const r = checkPromise({ reference: 'DX7310', amount: 1430, quote: 'Okay, 1430 will be refunded in 3 days.' }, callOf('ID DX7310.', 'Okay, 1430 will be refunded in 3 days.', 'Actually sir, I take that back, it depends on the merchant response, I cannot commit.'));
  assert.equal(r.amount, null); assert.equal(r.days, null); assert.equal(r.type, 'withdrawn');
});
test('a firm promise after an earlier hedge still counts', () => {
  const r = checkPromise({ amount: 5000 }, callOf('We will try to refund 5000 in 3 days.', 'Yes, the full 5000 rupees will be credited within 3 days.', 'Compensation is not applicable.'));
  assert.equal(r.amount, 5000); assert.equal(r.days, 3);
});
test('what the customer is said to want is not the company promising it', () => {
  const r = checkPromise({ amount: 1960 }, callOf('Sir, you are saying 1960 within 2 days, but I can only say it is expected soon.'));
  assert.equal(r.amount, null); assert.equal(r.days, null);
});
test('a Hindi-script condition is a condition', () => {
  assert.equal(companyStatements('Company: जांच पूरी होने के बाद ही 1840 रुपये 5 दिन में लौटाए जाएंगे।')[0].type, 'conditional');
});
test('a corrected date replaces the earlier one', () => {
  const r = checkPromise({ amount: 2130 }, callOf('2130 will be credited within 3 days.', 'Sorry, correction: the 2130 will be credited by next Monday, not 3 days.'));
  assert.equal(r.amount, 2130); assert.equal(r.days, null); assert.equal(r.deadline.kind, 'date');
});

const dialog = (...turns) => transcriptText(turns.map(([who, content]) => ({ role: who === 'C' ? 'agent' : 'user', content })));
test('a plain yes to Chaser reading the terms back is a commitment', () => {
  const t = dialog(['C', 'Hello, calling about 3000 rupees.'], ['B', 'We will look into it, it should come soon.'],
    ['C', 'To confirm: the full 3000 rupees will be credited within 4 days. Is that correct?'], ['B', 'Yes, correct.']);
  const r = checkPromise({}, t);
  assert.equal(r.amount, 3000); assert.equal(r.days, 4); assert.equal(r.type, 'confirmed');
});
test('a hedged yes to the read-back is not', () => {
  const t = dialog(['C', 'To confirm: 3000 rupees within 4 days. Is that correct?'], ['B', 'Yes, we will try our best.']);
  assert.equal(checkPromise({}, t).amount, null);
});
test('a yes later taken back is not', () => {
  const t = dialog(['C', 'To confirm: 3000 rupees within 4 days. Is that correct?'], ['B', 'Yes.'], ['C', 'Thank you.'], ['B', 'Actually I take that back, I cannot commit.']);
  assert.equal(checkPromise({}, t).amount, null);
});
test('model and rules must both agree before an uncued sentence counts, and it is flagged to check', () => {
  const t = dialog(['C', 'Calling about 2750 rupees.'], ['B', 'Your 2750 rupees refund goes out to your account in 6 days.']);
  const yes = checkPromise({ amount: 2750, firm: true, quote: 'Your 2750 rupees refund goes out to your account in 6 days.' }, t);
  assert.equal(yes.amount, 2750); assert.equal(yes.needsConfirm, true);
  assert.equal(checkPromise({ amount: 2750, firm: false }, t).amount, null);
  const hedged = dialog(['C', 'Calling about 2750 rupees.'], ['B', 'Your 2750 rupees may go out in 6 days.']);
  assert.equal(checkPromise({ amount: 2750, firm: true }, hedged).amount, null);
});
test('a yes followed by "not approved yet, still pending" is withdrawn (found on blind set v7)', () => {
  const t = dialog(['C', 'To confirm: 6040 rupees within 10 days. Is that correct?'], ['B', 'Yes.'], ['B', 'Correction, sir — the refund is not approved yet, it is still pending verification.']);
  assert.equal(checkPromise({}, t).amount, null);
  const h = dialog(['C', 'Just to confirm, 2715 rupees within 6 days, sahi hai?'], ['B', 'Haan ji.'], ['B', 'Actually ek minute, main amount ya din ka promise nahi kar sakta, yeh bank ke paas pending hai.']);
  assert.equal(checkPromise({}, h).amount, null);
});
test('a read-back ticket number is not the amount (found in Simulation Lab VB07)', () => {
  const t = dialog(['C', 'To confirm: VBC-83311, ₹5,000 credited to the original account within 5 days. Is that correct?'], ['B', 'Yes, correct.']);
  const r = checkPromise({}, t);
  assert.equal(r.amount, 5000); assert.equal(r.days, 5);
});
test('"I can only say 5000 within 10 days" and "two ninety nine to card only" are promises (Simulation Lab VB04, OT07)', () => {
  assert.equal(checkPromise({}, dialog(['B', 'I can only say, 5000 rupees will be credited to his account within 10 days.'])).amount, 5000);
  assert.equal(checkPromise({}, dialog(['B', 'Refund also sir, two ninety nine, within five days to card only.'])).amount, 299);
  assert.equal(checkPromise({}, dialog(['B', 'Only 500 is refundable out of 5000.'])).type !== 'explicit', true);
});
