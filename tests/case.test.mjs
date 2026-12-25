import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findAmounts, findAccountIds, checkCase, planText, mask } from '../lib/case.mjs';

test('finds rupee amounts in Hindi/English text', () => {
  assert.deepEqual(findAmounts('₹800 zyada kaat liya, total Rs. 2,250.00'), [800, 2250]);
  assert.deepEqual(findAmounts('800 rupaye wapas chahiye'), [800]);
});

test('finds account ids that contain digits', () => {
  assert.deepEqual(findAccountIds('Consumer No: 1102345678'), ['1102345678']);
});

test('model cannot invent an amount or account', () => {
  const c = checkCase({ kind: 'wrong_charge', disputed_amount: 999, account_id: 'X999999', problem: 'p' }, { amounts: [800], ids: ['1102345678', '2203456789'] });
  assert.equal(c.amount, null);
  assert.equal(c.account, null);
  assert.ok(c.missing.length >= 1, 'asks for the amount instead');
});

test('falls back to the bill\'s only account number; extra model questions never block', () => {
  const c = checkCase({ kind: 'wrong_charge', disputed_amount: 800, account_id: null, missing: ['Proof of payment?'] }, { amounts: [800], ids: ['1102345678'] });
  assert.equal(c.account, '1102345678'); assert.deepEqual(c.missing, []); assert.deepEqual(c.checks, ['Proof of payment?']);
});

test('valid values pass through; unknown kind becomes other', () => {
  const c = checkCase({ kind: 'wrong_charge', disputed_amount: 800, account_id: '1102345678' }, { amounts: [800], ids: ['1102345678'] });
  assert.equal(c.amount, 800); assert.equal(c.account, '1102345678');
  assert.equal(checkCase({ kind: 'weather' }, { amounts: [], ids: [] }).kind, 'other');
});

test('plan puts the number in by code and promises no OTP/payment', () => {
  const t = planText({ biller: 'Sunrise Power', problem: 'double charge', ask: 'refund', amount: 800 });
  assert.match(t, /₹800/); assert.match(t, /OTP/); assert.match(t, /won't agree to pay/);
});

test('mask keeps last four', () => assert.equal(mask('1102345678'), '••••••5678'));
