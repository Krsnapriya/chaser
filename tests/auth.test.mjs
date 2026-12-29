import test from 'node:test';
import assert from 'node:assert/strict';
import { authCheck, redactSecrets } from '../lib/auth.mjs';
const T = (...c) => c.map((x, i) => (i % 2 ? 'Company: ' : 'Chaser: ') + x).join('\n');

test('no auth demand: nothing to hand off', () => assert.equal(authCheck(T('Hello', 'We will refund 5000 rupees in 3 days')), null));
test('OTP request: hand off to the official channel, never collect', () => {
  const a = authCheck(T('Hello', 'Please tell me the OTP sent to the registered mobile'));
  assert.equal(a.kind, 'otp'); assert.equal(a.action, 'handoff');
});
test('UPI PIN / CVV request: refuse outright, even alongside an OTP', () => {
  assert.equal(authCheck(T('Hi', 'Share the OTP and your UPI PIN')).action, 'refuse');
  assert.equal(authCheck(T('Hi', 'What is the CVV on the card?')).kind, 'secret');
});
test('bank wants the customer personally: human handoff', () => assert.equal(authCheck(T('Hi', 'I need to speak to the account holder directly')).action, 'human'));
test('bank rejects AI representation: escalate', () => assert.equal(authCheck(T('Hi', 'Sorry, we cannot deal with a third party or an AI')).action, 'escalate'));
test('identity question: only approved scope', () => assert.equal(authCheck(T('Hi', 'Can you confirm the registered mobile number?')).action, 'scope'));
test('a code said aloud is redacted before storage', () => {
  assert.equal(redactSecrets('Company: the OTP is 4 8 2 9 1 7'), 'Company: the OTP is [redacted]');
  assert.equal(redactSecrets('refund of 5000 in 3 days'), 'refund of 5000 in 3 days');
});
