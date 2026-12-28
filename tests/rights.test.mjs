import test from 'node:test';
import assert from 'node:assert/strict';
import { owed, guessKind, todayIST } from '../lib/rights.mjs';

test('UPI transfer: T+1; the penalty is the receiver\'s, so Chaser claims none for you', () => {
  const r = owed({ kind: 'upi_transfer', txnDate: '2026-12-18', today: '2026-12-28' });
  assert.equal(r.deadline, '2026-12-19');
  assert.equal(r.daysLate, 9);
  assert.equal(r.penaltyDue, 900);
  assert.equal(r.payee, 'receiver');
  assert.equal(r.compensation, 0);
  assert.match(r.rule, /9 days overdue/);
});

test('9 days old is not 9 days late: merchant UPI allows T+5', () => {
  const r = owed({ kind: 'upi_merchant', txnDate: '2026-12-19', today: '2026-12-28' });
  assert.equal(r.deadline, '2026-12-24');
  assert.equal(r.daysLate, 4);
  assert.equal(r.compensation, 0, 'payee not stated for merchant payments');
});

test('ATM: compensation is credited to you', () => {
  const r = owed({ kind: 'atm', txnDate: '2026-12-20', today: '2026-12-29' });
  assert.equal(r.deadline, '2026-12-25'); assert.equal(r.daysLate, 4); assert.equal(r.compensation, 400); assert.equal(r.payee, 'you');
});

test('ATM T+5 boundary and month change', () => {
  assert.equal(owed({ kind: 'atm', txnDate: '2026-11-28', today: '2026-12-03' }).compensation, 0);
  assert.equal(owed({ kind: 'atm', txnDate: '2026-11-28', today: '2026-12-04' }).compensation, 100);
});

test('bad input gives nothing, never a guess', () => {
  assert.equal(owed({ kind: 'upi_transfer', txnDate: '2026-12-30', today: '2026-12-28' }), null);
  assert.equal(owed({ kind: 'lottery', txnDate: '2026-12-18', today: '2026-12-28' }), null);
  assert.equal(owed({ kind: 'imps', txnDate: '18/12/2026', today: '2026-12-28' }), null);
});

test('kind from words', () => {
  assert.equal(guessKind('Sent 2000 on PhonePe to my brother, debited but he never got it'), 'upi_transfer');
  assert.equal(guessKind('UPI payment to Swiggy failed but money gone'), 'upi_merchant');
  assert.equal(guessKind('ATM did not give cash but account debited'), 'atm');
  assert.equal(guessKind('my electricity bill is wrong'), null);
});

test('India date', () => {
  assert.equal(todayIST(new Date('2026-12-28T19:00:00Z')), '2026-12-29');
  assert.equal(todayIST(new Date('2026-12-28T18:00:00Z')), '2026-12-28');
});
