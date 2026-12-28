import test from 'node:test';
import assert from 'node:assert/strict';
import { transcriptText, checkPromise, seal, verifySeals, promiseText } from '../lib/promise.mjs';

const call = [
  { role: 'agent', content: 'Hello, I am Chaser, an AI assistant calling on behalf of the customer about a failed UPI payment of 2000 rupees.' },
  { role: 'user', content: 'Okay, I have raised a complaint for you. Your reference number is CMP-4471.' },
  { role: 'agent', content: 'Thank you, that is C M P 4 4 7 1. When will the money be returned?' },
  { role: 'user', content: 'The amount of 2000 rupees will be reversed to the account within 3 working days.' },
];
const text = transcriptText(call);

test('transcript shapes', () => {
  assert.match(text, /^Chaser: Hello/);
  assert.match(text, /Company: Okay, I have raised/);
  assert.equal(transcriptText('plain'), 'plain');
  assert.equal(transcriptText(null), '');
});

test('keeps only what the transcript supports', () => {
  const p = checkPromise({ reference: 'CMP-4471', amount: 2000, days: 3, quote: 'The amount of 2000 rupees will be reversed to the account within 3 working days.', outcome: 'registered' }, text);
  assert.equal(p.reference, 'CMP-4471'); assert.equal(p.type, 'explicit'); assert.equal(p.amount, 2000); assert.equal(p.amountRole, 'promised');
  assert.equal(p.days, 3); assert.equal(p.dayType, 'working'); assert.equal(p.outcome, 'registered');
});

test('drops invented facts; uses the company\'s own sentence instead', () => {
  const p = checkPromise({ reference: 'CMP-9999', amount: 2900, days: 2, quote: 'We will pay you 2900 rupees and a bonus tomorrow for sure.', outcome: 'registered' }, text);
  assert.equal(p.reference, null);
  assert.notEqual(p.amount, 2900);
  assert.notEqual(p.days, 2);
  assert.match(p.quote, /will be reversed/);
});

test('seals detect a changed promise or transcript', () => {
  const a = seal({ reference: 'CMP-4471', amount: 2000, days: 3, quote: null, outcome: 'registered', at: '2026-12-28' }, text);
  const b = seal({ reference: 'CMP-4471', amount: null, days: 2, quote: null, outcome: 'registered', at: '2026-12-31' }, 'second call', a.hash);
  assert.equal(verifySeals([a, b], [text, 'second call']), -1);
  assert.equal(verifySeals([{ ...a, amount: 200 }, b]), 0);
  assert.equal(verifySeals([a, b], [text + ' edited', 'second call']), 0);
});

test('plain sentence', () => {
  assert.match(promiseText({ reference: 'CMP-4471', amount: 2000, days: 3, quote: null, outcome: 'registered' }, { biller: 'Sunrise Bank' }), /Sunrise Bank registered your complaint\. Reference CMP-4471\. Amount committed: ₹2,000\. Promised within 3 days\./);
});

test('Chaser\'s own words never count as the company\'s promise', () => {
  const t = transcriptText([
    { role: 'agent', content: 'Please also register compensation of 900 rupees, which is due for the delay as per RBI rules today.' },
    { role: 'user', content: 'Noted. Your ticket is double four seven one. Money will be credited within 3 days to your account.' },
  ]);
  const p = checkPromise({ reference: '4471', amount: 900, days: 5, quote: 'Please also register compensation of 900 rupees, which is due for the delay as per RBI rules today.' }, t);
  assert.equal(p.reference, '4471', 'spoken digits match');
  assert.equal(p.amount, null, 'Chaser asked for 900; company never agreed');
  assert.ok(!/compensation/.test(p.quote || ''), 'Chaser\'s words are not a company quote');
  const q = checkPromise({ reference: '4471', days: 5, quote: 'Money will be credited within 3 days to your account.' }, t);
  assert.equal(q.days, 3, 'days come from their sentence, not the model');
  assert.equal(checkPromise({ reference: '4471', days: 3, quote: 'Money will be credited within 3 days to your account.' }, t).days, 3);
});
