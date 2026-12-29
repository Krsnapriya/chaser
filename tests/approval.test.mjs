import test from 'node:test';
import assert from 'node:assert/strict';
import { makeDevice, makeRequest, approve, verify } from '../public/approval.js';
const setup = () => { const me = makeDevice("Priya's phone"); const req = makeRequest({ caseId: 'VB01', owner: me, scope: 'Verify identity for ATM dispute ₹5,000' }); return { me, req, used: new Set() }; };
test('the account holder approves on their own device: accepted once', async () => {
  const { me, req, used } = setup();
  assert.equal((await verify(await approve(me, req), { original: req, ownerDevice: me, used })).ok, true);
});
test('someone else\'s phone (e.g. the agent or a fraudster) cannot approve', async () => {
  const { me, req, used } = setup();
  const r = await verify(await approve(makeDevice('Unknown phone'), req), { original: req, ownerDevice: me, used });
  assert.equal(r.ok, false); assert.match(r.reason, /Wrong person/);
});
test('replaying a used approval is rejected', async () => {
  const { me, req, used } = setup(); const a = await approve(me, req);
  await verify(a, { original: req, ownerDevice: me, used });
  assert.match((await verify(a, { original: req, ownerDevice: me, used })).reason, /Replay/);
});
test('an approval stretched to a bigger scope is rejected', async () => {
  const { me, req, used } = setup(); const a = await approve(me, req); a.req.scope = 'Change registered mobile number';
  assert.match((await verify(a, { original: req, ownerDevice: me, used })).reason, /Changed request/);
});
test('an expired request is rejected', async () => {
  const { me, req, used } = setup();
  assert.match((await verify(await approve(me, req), { original: req, ownerDevice: me, used, now: req.expires + 1 })).reason, /Expired/);
});
test('a code read out on the call is never an approval', async () => {
  const { me, req, used } = setup();
  assert.match((await verify({ code: '482917' }, { original: req, ownerDevice: me, used })).reason, /never accepted/);
});
