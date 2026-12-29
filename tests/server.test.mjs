process.env.CHASER_RETRY_MS = '20';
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
const ME = 'a'.repeat(32), OTHER = 'b'.repeat(32);
const post = (p, b, h = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-chaser-owner': ME, ...h }, body: JSON.stringify(b || {}) });
const get = async (id, who = ME) => (await (await fetch(base + '/api/cases', { headers: { 'x-chaser-owner': who } })).json()).cases.find((x) => x.id === id);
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
  const st = await (await fetch(base + '/api/settings', { headers: { 'x-chaser-owner': ME } })).json();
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

test('each phone sees and acts on its own cases only', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  assert.equal(await get(c0.id, OTHER), undefined, 'other owner cannot list it');
  assert.equal((await post(`/api/case/${c0.id}/allow`, { action: 'call' }, { 'x-chaser-owner': OTHER })).status, 404, 'other owner cannot allow it');
  assert.equal((await fetch(base + '/api/cases')).status, 401, 'no owner, no cases');
});

test('failed UPI transfer: deadline worked out by code; no compensation claimed (it is the receiver\'s)', async () => {
  const { case: c0 } = await (await task({ said: 'Sent ₹2,000 by UPI on 18-12-2026, debited but not received', bill: undefined })).json(); await idle();
  const c = await get(c0.id);
  assert.equal(c.kind, 'failed_payment'); assert.equal(c.paymentType, 'upi_transfer'); assert.equal(c.txnDate, '2026-12-18');
  assert.equal(c.rights.deadline, '2026-12-19'); assert.equal(c.rights.payee, 'receiver'); assert.equal(c.rights.compensation, 0);
  assert.ok(!c.permission.will.some((w) => /compensation/.test(w)));
  assert.match(c.source.ref, /RBI\/DPSS\/2026-27\/484/);
});

test('failed ATM withdrawal: ₹100 a day for you goes on the permission card', async () => {
  const { case: c0 } = await (await task({ said: 'ATM did not give cash on 20-12-2026 but ₹5,000 was debited', bill: undefined })).json(); await idle();
  const c = await get(c0.id);
  assert.equal(c.paymentType, 'atm'); assert.equal(c.rights.payee, 'you'); assert.equal(c.rights.deadline, '2026-12-25');
  assert.equal(c.rights.compensation, c.rights.daysLate * 100);
  if (c.rights.compensation) assert.ok(c.permission.will.some((w) => /compensation under RBI rules/.test(w)));
});

test('webhook: needs the per-call secret; transcript gives a sealed promise and moves the case', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  await ledger.change((d) => { d.cases[c0.id].status = 'called'; d.cases[c0.id].calls.push({ at: new Date().toISOString(), webhook: true, secretHash: 'x' }); });
  assert.equal((await post('/api/agent/webhook', { webhook_config: { metadata: { case_id: c0.id, secret: 'wrong' } } })).status, 401);
  const { createHash } = await import('node:crypto');
  await ledger.change((d) => { d.cases[c0.id].calls.at(-1).secretHash = createHash('sha256').update('s3cret').digest('hex'); });
  const transcript = [
    { role: 'agent', content: 'Hello, I am Chaser, an AI assistant calling about a wrong charge of 800 rupees.' },
    { role: 'user', content: 'Your complaint is registered, reference number is CMP-4471.' },
    { role: 'user', content: 'The correction of 800 rupees will be done within 4 days for sure.' },
  ];
  // The same webhook twice at once: processed exactly once.
  const body = { attempt_id: 'att-1', status: 'connected', interaction_transcript: transcript, webhook_config: { metadata: { case_id: c0.id, secret: 's3cret' } } };
  const [w1, w2] = await Promise.all([post('/api/agent/webhook', body), post('/api/agent/webhook', body)]);
  assert.equal(w1.status, 200); assert.equal(w2.status, 200);
  await idle();
  const c = await get(c0.id);
  assert.equal(c.status, 'waiting'); assert.deepEqual(c.refs, ['CMP-4471']);
  assert.equal(c.promises.length, 1); assert.equal(c.promises[0].reference, 'CMP-4471'); assert.equal(c.promises[0].days, 4);
  assert.equal(c.sealsOK, true);
  assert.equal(c.transcripts, undefined, 'transcripts not in the case list');
  const t = await (await fetch(base + `/api/case/${c0.id}/transcript`, { headers: { 'x-chaser-owner': ME } })).json();
  assert.match(t.transcripts[0], /CMP-4471/);
});

test('webhook: a busy or unanswered call requires fresh consent', async () => {
  const { case: c0 } = await (await task()).json(); await idle();
  const { createHash } = await import('node:crypto');
  await ledger.change((d) => { d.cases[c0.id].status = 'called'; d.cases[c0.id].calls.push({ at: new Date().toISOString(), webhook: true, secretHash: createHash('sha256').update('k').digest('hex') }); });
  await post('/api/agent/webhook', { attempt_id: 'att-2', status: 'no_answer', webhook_config: { metadata: { case_id: c0.id, secret: 'k' } } }); await idle();
  const c = await get(c0.id);
  assert.equal(c.calls.length,1); assert.equal(c.status,'follow_up'); assert.equal(c.permission.action,'follow_up_call'); assert.ok(c.events.some(e=>/Fresh approval/.test(e.note||'')));
});

test('money back but compensation refused: the case stays open and the follow-up chases only ₹ compensation', async () => {
  const { case: c0 } = await (await task({ said: 'ATM did not give cash on 20-12-2026 but ₹5,000 was debited', bill: undefined })).json(); await idle();
  const { createHash } = await import('node:crypto');
  await ledger.change((d) => { d.cases[c0.id].status = 'called'; d.cases[c0.id].calls.push({ at: new Date().toISOString(), webhook: true, secretHash: createHash('sha256').update('z').digest('hex') }); });
  const transcript = [
    { role: 'agent', content: 'I am Chaser, an AI assistant. Please also register compensation under RBI rules.' },
    { role: 'user', content: 'Complaint registered, reference ATM-7781.' },
    { role: 'user', content: 'Your 5000 rupees will be reversed within 3 days to the account.' },
    { role: 'user', content: 'We cannot give any compensation on this.' },
  ];
  await post('/api/agent/webhook', { attempt_id: 'att-9', status: 'connected', interaction_transcript: transcript, webhook_config: { metadata: { case_id: c0.id, secret: 'z' } } }); await idle();
  let c = await get(c0.id);
  assert.equal(c.status, 'waiting'); assert.equal(c.promises[0].compensation, 'refused'); assert.equal(c.promises[0].type, 'explicit');
  const comp = c.reconciliation.obligations.find((o) => o.part === 'compensation');
  assert.ok(comp.open > 0);
  // Over-reporting is refused.
  assert.equal((await post(`/api/case/${c0.id}/resolve`, { principal: 9000 })).status, 400);
  const r = await (await post(`/api/case/${c0.id}/resolve`, { principal: 5000 })).json(); await idle();
  c = await get(c0.id);
  assert.equal(c.status, 'follow_up'); assert.equal(r.open, comp.open);
  assert.equal(c.permission.action, 'follow_up_call');
  assert.ok(c.permission.will.some((w) => /RBI compensation still due/.test(w)));
  assert.ok(!c.permission.will.some((w) => /₹5,000 still due/.test(w)), 'principal is not chased again');
  assert.ok(c.permission.will.some((w) => /your colleague said: "Your 5000 rupees will be reversed/.test(w)));
  await post(`/api/case/${c0.id}/resolve`, { principal: 0, compensation: comp.open }); await idle();
  assert.equal((await get(c0.id)).status, 'resolved');
});

test('a busy line requires approval instead of being read as a call', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.match(src, /busy\|no\.\?answer/);
  const { MOVES } = await import('../lib/ledger.mjs');
  assert.ok(MOVES.called.includes('follow_up'));
});

test('release: complete scripted sample has a consistent clock and compensation remains open',async()=>{
 const {case:c0}=await (await post('/api/sample',{language:'en-IN'},{'x-chaser-owner':OTHER})).json();
 await idle(); const before=await get(c0.id,OTHER);
 assert.equal(before.rights.asOf,'2026-12-28');
 assert.equal(before.reconciliation.open,5300);
 const r=await post('/api/case/'+c0.id+'/allow',{action:'call'},{'x-chaser-owner':OTHER});assert.equal(r.status,202);await idle();
 const c=await get(c0.id,OTHER);
 assert.equal(c.promises[0].at.slice(0,10),'2026-12-28');assert.equal(c.promises[0].amount,5000);
 assert.equal(c.due,'2026-12-31');assert.equal(c.calls[0].sampleKind,'script');
 assert.equal((await post('/api/case/'+c.id+'/resolve',{}, {'x-chaser-owner':OTHER})).status,400);
 await post('/api/case/'+c.id+'/resolve',{principal:5000,date:'2026-12-28'},{'x-chaser-owner':OTHER});await idle();
 const paid=await get(c.id,OTHER);assert.equal(paid.reconciliation.open,300);assert.equal(paid.status,'follow_up');
 assert.ok(paid.permission.will.some(w=>/₹300.*compensation/i.test(w)));
 await post('/api/case/'+c.id+'/allow',{action:'follow_up_call'},{'x-chaser-owner':OTHER});await idle();
 const next=await get(c.id,OTHER);assert.equal(next.reconciliation.open,300);assert.equal(next.promises.at(-1).amount,null);assert.equal(next.calls.at(-1).follow_up,true);
});
