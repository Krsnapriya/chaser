import { test } from 'node:test';
import assert from 'node:assert/strict';
import { letter, nextStep, briefing, billerKind } from '../lib/letter.mjs';

const c = { biller: 'Sunrise Power Distribution', problem: 'an arrear of ₹800 already paid was charged again', ask: 'refund', amount: 800, account: '1102345678', refs: ['CMP-4471'] };

test('letter has amount, last four digits only, and the reference', () => {
  const t = letter(c, 'Asha');
  assert.match(t, /₹800/); assert.match(t, /ending 5678/); assert.doesNotMatch(t, /1102345678/);
  assert.match(t, /CMP-4471/); assert.match(t, /Asha$/);
});

test('next step depends on biller kind', () => {
  assert.equal(billerKind(c), 'electricity'); assert.match(nextStep(c), /CGRF/);
  assert.match(nextStep({ biller: 'Airtel postpaid' }), /Appellate Authority/);
  assert.match(nextStep({ biller: 'HDFC Bank card' }), /RBI Ombudsman/);
  assert.match(nextStep({ biller: 'Corner shop' }), /1915/);
});

test('briefing counts open and due cases', () => {
  const cases = [
    { ...c, status: 'follow_up', due: '2026-12-29' },
    { biller: 'Airtel', amount: 300, refs: [], status: 'waiting', due: '2027-01-02' },
    { biller: 'X', refs: [], status: 'resolved' },
  ];
  const t = briefing(cases, '2026-12-29');
  assert.match(t, /^2 cases are open, 1 needs a follow-up today/);
  assert.match(t, /ready to call again/);
  assert.equal(briefing([], '2026-12-29'), 'Nothing is pending. All your cases are closed.');
});
