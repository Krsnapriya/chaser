import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.CHASER_FAKE = '1';
process.env.CHASER_DATA = join(mkdtempSync(join(tmpdir(), 'chaser-')), 'c.json');
process.env.CHASER_ALLOWED_NUMBERS = '+919999900000';
process.env.CHASER_TOOL_TOKEN = 'test-token-123';
const { handle, idle, ledger, followUps } = await import('../server.mjs');
let srv, base;
before(async () => { srv = createServer(handle); await new Promise((r) => srv.listen(0, r)); base = `http://127.0.0.1:${srv.address().port}`; });
after(() => srv.close());
const post = (p, b, h = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b || {}) });
const get = async (id) => (await (await fetch(base + '/api/cases')).json()).cases.find((x) => x.id === id);
const auth = { authorization: 'Bearer test-token-123' };
const task = (extra = {}) => post('/api/tasks', { said: '₹800 zyada kaat liya', language: 'hi-IN', careNumber: '+91 99999 00000', bill: { data: Buffer.from('x').toString('base64'), type: 'image/jpeg' }, ...extra });

test('task returns at once, then works in the background and asks permission', async () => {
  const r = await task();
  assert.equal(r.status, 202);
  const { case: c0 } = await r.json();
  assert.equal(c0.status, 'reading');
  assert.equal(c0.careNumber, '•••••••••0000', 'care number masked');
  await idle();
  const c = await get(c0.id);
  assert.equal(c.status, 'draft'); assert.equal(c.amount, 800); assert.equal(c.account, '••••••5678');
  assert.equal(c.permission.action, 'call');
  assert.ok(c.permission.will.some((w) => /₹800/.test(w)), 'permission card says the amount');
  assert.equal(c.calls.length, 0, 'no call before Allow');
});

test('Allow starts the call in the background; agent saves reference; follow-up asks again', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  assert.equal((await post(`/api/case/${c0.id}/allow`, { action: 'follow_up_call' })).status, 409, 'wrong permission refused');
  const a = await post(`/api/case/${c0.id}/allow`, { action: 'call' });
  assert.equal(a.status, 202);
  await idle();
  let c = await get(c0.id);
  assert.equal(c.status, 'called'); assert.equal(c.calls.length, 1); assert.equal(c.permission, null);
  assert.equal(c.granted.length, 1, 'grant recorded');

  assert.equal((await post('/api/agent/reference', { case_id: c0.id, reference: 'X' })).status, 401);
  await post('/api/agent/reference', { case_id: c0.id, reference: 'CMP-4471', days: 0 }, auth);
  c = await get(c0.id);
  assert.equal(c.status, 'waiting'); assert.deepEqual(c.refs, ['CMP-4471']);

  // Make it due today and run the daily job.
  await ledger.change((d) => { d.cases[c0.id].due = '2000-01-01'; });
  assert.ok((await followUps()).includes(c0.id));
  c = await get(c0.id);
  assert.equal(c.status, 'follow_up'); assert.equal(c.permission.action, 'follow_up_call');
  await post(`/api/case/${c0.id}/allow`, { action: 'follow_up_call' }); await idle();
  assert.equal((await get(c0.id)).calls.length, 2, 'second call only after second Allow');
});

test('decline clears the request and nothing is called', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  await post(`/api/case/${c0.id}/decline`); await idle();
  const c = await get(c0.id);
  assert.equal(c.permission, null); assert.equal(c.calls.length, 0);
  assert.equal((await post(`/api/case/${c0.id}/allow`, { action: 'call' })).status, 409);
});

test('call ended without reference → follow-up permission asked', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  await post(`/api/case/${c0.id}/allow`, { action: 'call' }); await idle();
  const r = await (await post('/api/agent/call-ended', { case_id: c0.id }, auth)).json();
  assert.equal(r.saved, false);
  const c = await get(c0.id);
  assert.equal(c.status, 'follow_up'); assert.equal(c.permission.action, 'follow_up_call');
});

test('number not on test list is refused up front', async () => {
  assert.equal((await task({ careNumber: '+911234567890' })).status, 403);
  assert.equal((await post('/api/tasks', { said: '', careNumber: '+919999900000' })).status, 400);
});

test('letter, briefing, push subscribe, static files', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  assert.match((await (await post(`/api/case/${c0.id}/letter`, { name: 'Asha' })).json()).english, /₹800/);
  assert.match((await (await post('/api/briefing', { language: 'en-IN' })).json()).text, /open/);
  assert.equal((await post('/api/push/subscribe', { endpoint: 'http://evil' })).status, 400);
  assert.equal((await post('/api/push/subscribe', { endpoint: 'https://push.example/1', keys: { p256dh: 'a', auth: 'b' } })).status, 200);
  assert.equal((await fetch(base + '/../server.mjs')).status, 404);
  for (const f of ['/', '/sw.js', '/manifest.webmanifest', '/icon.svg', '/app.js']) assert.equal((await fetch(base + f)).status, 200, f);
});

test('result call is off by default and needs an allowlisted own number', async () => {
  const st = await (await fetch(base + '/api/settings')).json();
  assert.equal(st.callBack, 'never');
  assert.equal((await post('/api/settings', { callBack: 'result' })).status, 400);
  assert.equal((await post('/api/settings', { callBack: 'result', myNumber: '+911111111111' })).status, 403);
  assert.equal((await post('/api/settings', { callBack: 'result', myNumber: '+919999900000' })).status, 200);
  const { case: c0 } = await (await task()).json(); await idle();
  await post(`/api/case/${c0.id}/allow`, { action: 'call' }); await idle();
  await post('/api/agent/reference', { case_id: c0.id, reference: 'R-9' }, auth); await idle();
  const c = await get(c0.id);
  assert.ok(c.events.some((e) => e.what === 'result call to user'));
  await post('/api/settings', { callBack: 'never' });
});
