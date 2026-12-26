// Chaser server. You hand it a task from your phone; it does the work in the background,
// asks permission before every action, and tells you by notification. No dependencies: Node 20.11+.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { Ledger, storeFromEnv } from './lib/ledger.mjs';
import { buildCase, planText, callVariables, mask } from './lib/case.mjs';
import { letter, nextStep, briefing } from './lib/letter.mjs';
import * as push from './lib/push.mjs';

const ROOT = import.meta.dirname;
const FAKE = process.env.CHASER_FAKE === '1' || !process.env.SARVAM_API_KEY;
const ai = FAKE ? await import('./lib/fake.mjs') : await import('./lib/sarvam.mjs');
export const ledger = new Ledger(storeFromEnv(process.env.CHASER_DATA || join(ROOT, 'data', 'cases.json')));
// Indian numbers in E.164 (+91XXXXXXXXXX), the form Sarvam dials and the test list uses.
const cleanPhone = (s) => {
  let n = String(s || '').replace(/[^\d+]/g, '');
  if (/^0?[6-9]\d{9}$/.test(n)) n = '+91' + n.slice(-10);
  else if (/^91[6-9]\d{9}$/.test(n)) n = '+' + n;
  return n;
};
const ALLOW = (process.env.CHASER_ALLOWED_NUMBERS || '').split(',').map((s) => cleanPhone(s.trim())).filter(Boolean);
const MAX_CALLS_PER_DAY = Number(process.env.CHASER_MAX_CALLS || 10);
const MAX_BODY = 6 * 1024 * 1024;
const LANGS = ['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// ---------- background work ----------
// Keeps work running after the response is sent. On Vercel this uses the platform's waitUntil.
const running = new Set();
export function later(fn) {
  const p = Promise.resolve().then(fn).catch((e) => console.error('background task failed', e)).finally(() => running.delete(p));
  running.add(p);
  globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(p);
  return p;
}
export const idle = () => Promise.all([...running]);

const lang = (l) => (LANGS.includes(l) ? l : 'en-IN');
const today = () => new Date().toISOString().slice(0, 10);
const maskPhone = (p) => (p ? '•'.repeat(Math.max(p.length - 4, 0)) + p.slice(-4) : '');

async function local(text, l) {
  if (l === 'en-IN') return text;
  try { return await ai.translate(text, l, 'en-IN'); } catch { return text; }
}

// Sends a notification to every subscribed phone, in the case's language.
export async function notify(c, title, body, tag) {
  const l = lang(c?.language);
  const msg = { title: await local(title, l), body: await local(body, l), tag: tag || c?.id || 'chaser', url: c ? `/?case=${c.id}` : '/' };
  for (const sub of await ledger.subs()) if ((await push.send(sub, msg)) === 'gone') await ledger.dropSub(sub.endpoint);
}

// What the user is asked to allow before a call. Lists exactly what will be said.
function callRequest(c, action) {
  const v = callVariables(c);
  return {
    action,
    number: maskPhone(c.careNumber),
    will: [
      `Call ${c.biller || 'customer care'} on ${maskPhone(c.careNumber)}${action === 'follow_up_call' ? ` and ask about reference ${c.refs.at(-1) || '(none yet)'}` : ''}`,
      `Say: ${v.problem || 'the problem with your bill'}`,
      `Ask for a ${v.ask}${v.amount ? ' of ₹' + Number(v.amount).toLocaleString('en-IN') : ''}${v.account_last4 ? ', account ending ' + v.account_last4 : ''}`,
      'Save the reference number and the promised date',
    ],
    never: 'It will not share any OTP, password or card number, and will not agree to pay anything.',
  };
}

async function readAndPlan(id, bill) {
  let c = await ledger.get(id);
  try {
    const billText = bill ? await ai.readDocument(bill.data, bill.type, bill.name) : '';
    const english = c.language === 'en-IN' ? c.said : await ai.translate(c.said, 'en-IN', c.language).catch(() => c.said);
    const built = await buildCase({ said: `${c.said}\n(English: ${english})`, billText }, ai);
    if (built.kind === 'other') {
      await ledger.update(id, { problem: 'Not a bill problem' }, 'not a bill problem');
      await ledger.move(id, 'failed', 'not a wrong charge or refund');
      return notify(c, 'Chaser can\'t take this one', 'For now Chaser only chases wrong charges and stuck refunds on a bill.');
    }
    c = await ledger.update(id, { ...built, billText: billText.slice(0, 6000) }, 'plan made');
    await ledger.move(id, 'draft', 'plan ready');
    if (c.missing?.length) return notify(c, 'One question before Chaser can call', c.missing[0]);
    c = await ledger.askPermission(id, callRequest(c, 'call'));
    return notify(c, 'Plan ready: allow Chaser to call?', planText(c));
  } catch (e) {
    await ledger.move(id, 'failed', e.message.slice(0, 200)).catch(() => {});
    return notify(c, 'Chaser couldn\'t read that', e.code === 'no_credits' ? 'Sarvam credits ran out.' : 'Please try again with a clearer photo of the bill.');
  }
}

async function callsToday() {
  const t = today();
  return (await ledger.list()).reduce((n, c) => n + c.calls.filter((x) => x.at.startsWith(t)).length, 0);
}

async function placeCall(id) {
  let c = await ledger.get(id);
  const follow = c.status === 'follow_up';
  try {
    if (!ALLOW.includes(c.careNumber)) throw Object.assign(new Error('number not on the allowlist'), { code: 'not_allowed' });
    if (await callsToday() >= MAX_CALLS_PER_DAY) throw Object.assign(new Error('daily call limit reached'), { code: 'limit' });
    const r = await ai.startCall({ phone: c.careNumber, variables: { ...callVariables(c), case_id: id, previous_reference: c.refs.at(-1) || '', is_follow_up: follow ? 'yes' : 'no' } });
    await ledger.addCall(id, { phone: maskPhone(c.careNumber), attempt: r.attempt_id || null, follow_up: follow });
    c = await ledger.move(id, 'called', follow ? 'follow-up call started' : 'call started');
    return notify(c, 'Chaser is on the call', `Calling ${c.biller || 'customer care'} now. You don't need to do anything.`);
  } catch (e) {
    await ledger.update(id, { lastError: e.message.slice(0, 200) }, 'call failed');
    c = await ledger.askPermission(id, callRequest(c, follow ? 'follow_up_call' : 'call'));
    return notify(c, 'The call didn\'t start', `${e.code === 'not_allowed' ? 'That number is not on the test list.' : e.code === 'limit' ? 'Daily call limit reached.' : 'Something went wrong.'} Allow Chaser to try again later?`);
  }
}

// Optional: one short call to the user with the result. Off unless they chose it in settings.
export async function reportCall(c, summary) {
  const st = await ledger.settings();
  if (st.callBack !== 'result' || !st.myNumber || !ALLOW.includes(st.myNumber)) return false;
  try {
    await ai.startCall({ phone: st.myNumber, variables: { mode: 'report', summary: await local(summary, lang(c.language)), case_id: c.id } });
    await ledger.update(c.id, {}, 'result call to user');
    return true;
  } catch (e) { console.error('report call failed', e.message); return false; }
}

// Wakes cases whose promised date has come and asks permission to call again.
export async function followUps() {
  const ids = await ledger.wakeDue();
  for (const id of ids) {
    const c = await ledger.askPermission(id, callRequest(await ledger.get(id), 'follow_up_call'));
    await notify(c, 'Follow-up due: allow Chaser to call again?', `${c.biller || 'Your bill'}: the promised date has passed${c.refs.length ? ` (ref ${c.refs.at(-1)})` : ''}.`);
  }
  return ids;
}

// ---------- HTTP ----------
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
};

async function readBody(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX_BODY) throw Object.assign(new Error('File too large'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks);
}
async function readJSON(req) {
  const raw = (await readBody(req)).toString();
  try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Bad JSON'), { status: 400 }); }
}

const publicCase = (c) => {
  const { billText, careNumber, ...rest } = c;
  return { ...rest, careNumber: maskPhone(careNumber), account: c.account ? mask(c.account) : null, nextStep: nextStep(c), plan: c.status === 'reading' ? null : planText(c) };
};

function tokenOK(req, want) {
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!want || !got || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function caseAction(id, action, body, res) {
  let c = await ledger.get(id);
  if (!c) return send(res, 404, { error: 'No such case' });

  switch (action) {
    case 'allow': {
      const want = c.permission?.action;
      if (!want || body.action !== want) return send(res, 409, { error: 'Nothing is waiting for that permission.' });
      await ledger.grant(id, want);
      if (c.status === 'draft') await ledger.move(id, 'approved', 'user allowed the call');
      later(() => placeCall(id));
      return send(res, 202, { case: publicCase(await ledger.get(id)), message: 'Allowed. Chaser is doing it in the background.' });
    }
    case 'decline': return send(res, 200, { case: publicCase(await ledger.deny(id)) });
    case 'answer': {
      const amt = Number(String(body.amount ?? '').replace(/[,₹\s]/g, ''));
      if (!(amt > 0 && amt < 10000000)) return send(res, 400, { error: 'Enter the amount in rupees.' });
      c = await ledger.update(id, { amount: amt, missing: [] }, 'user answered');
      c = await ledger.askPermission(id, callRequest(c, 'call'));
      return send(res, 200, { case: publicCase(c) });
    }
    case 'reference': {
      const ref = String(body.reference || '').trim().slice(0, 40);
      if (!ref) return send(res, 400, { error: 'Type the reference number.' });
      if (!['called', 'waiting'].includes(c.status)) return send(res, 409, { error: 'Make the call first.' });
      return send(res, 200, { case: publicCase(await ledger.addRef(id, ref, body.days)) });
    }
    case 'letter': {
      const english = letter(c, String(body.name || '').slice(0, 60));
      return send(res, 200, { english, local: c.language === 'en-IN' ? null : await local(english, c.language) });
    }
    case 'resolve': return send(res, 200, { case: publicCase(await ledger.move(id, 'resolved', 'user confirmed the money arrived')) });
    case 'escalate': return send(res, 200, { case: publicCase(await ledger.move(id, 'escalated', 'user chose to escalate')) });
    case 'drop': return send(res, 200, { case: publicCase(await ledger.move(id, 'dropped', String(body.note || '').slice(0, 200))) });
    case 'erase': await ledger.erase(id); return send(res, 200, { erased: true });
  }
  return send(res, 404, { error: 'Not found' });
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/status') return send(res, 200, { fake: FAKE, calls: !!process.env.SARVAM_APP_ID, push: push.configured(), allowlist: ALLOW.length, store: ledger.store.kind });

    if (p === '/api/settings' && req.method === 'GET') { const st = await ledger.settings(); return send(res, 200, { ...st, myNumber: maskPhone(st.myNumber) }); }
    if (p === '/api/settings' && req.method === 'POST') {
      const { callBack, myNumber } = await readJSON(req);
      const next = {};
      if (['never', 'result'].includes(callBack)) next.callBack = callBack;
      if (myNumber !== undefined) {
        const n = cleanPhone(myNumber);
        if (n && !ALLOW.includes(n)) return send(res, 403, { error: 'During the test, your number must be on the test list too.' });
        next.myNumber = n;
      }
      if ((next.callBack || (await ledger.settings()).callBack) === 'result' && !(next.myNumber ?? (await ledger.settings()).myNumber)) return send(res, 400, { error: 'Add your number to get a call.' });
      const st = await ledger.setSettings(next);
      return send(res, 200, { ...st, myNumber: maskPhone(st.myNumber) });
    }

    if (p === '/api/push/key') return send(res, 200, { key: process.env.VAPID_PUBLIC_KEY || null });
    if (p === '/api/push/subscribe' && req.method === 'POST') {
      const sub = await readJSON(req);
      if (!/^https:\/\//.test(sub.endpoint || '') || !sub.keys?.p256dh || !sub.keys?.auth) return send(res, 400, { error: 'Bad subscription' });
      await ledger.addSub({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
      return send(res, 200, { ok: true });
    }

    if (p === '/api/listen' && req.method === 'POST') {
      const audio = await readBody(req);
      if (!audio.length) return send(res, 400, { error: 'No audio received.' });
      return send(res, 200, await ai.transcribe(audio, req.headers['content-type'] || 'audio/webm'));
    }

    // Hand Chaser a task. Returns at once; reading the bill and planning happen in the background.
    if (p === '/api/tasks' && req.method === 'POST') {
      const { said, language, careNumber, bill } = await readJSON(req);
      if (!said || typeof said !== 'string' || !said.trim()) return send(res, 400, { error: 'Tell Chaser what went wrong first.' });
      const number = cleanPhone(careNumber);
      if (!ALLOW.includes(number)) return send(res, 403, { error: 'During the test, Chaser only calls numbers on its test list.' });
      const file = bill?.data ? { data: Buffer.from(String(bill.data), 'base64'), type: String(bill.type || 'image/jpeg'), name: String(bill.name || 'bill').replace(/[^\w.\-]/g, '_').slice(0, 80) } : null;
      const c = await ledger.create({ said: said.slice(0, 1000), language: lang(language), careNumber: number, status: 'reading' });
      await ledger.change((d) => { d.cases[c.id].status = 'reading'; d.cases[c.id].events.push({ at: new Date().toISOString(), what: 'reading' }); });
      later(() => readAndPlan(c.id, file));
      return send(res, 202, { case: publicCase(await ledger.get(c.id)), message: 'Got it. Chaser is working on it. You can close the app; you\'ll get a notification.' });
    }

    if (p === '/api/speak' && req.method === 'POST') {
      const { text, language } = await readJSON(req);
      if (!text) return send(res, 400, { error: 'Nothing to say.' });
      return send(res, 200, await ai.speak(String(text).slice(0, 2500), lang(language)), 'audio/mpeg');
    }

    if (p === '/api/cases' && req.method === 'GET') {
      const cases = await ledger.list();
      return send(res, 200, { cases: cases.map(publicCase) });
    }

    if (p === '/api/briefing' && req.method === 'POST') {
      const { language } = await readJSON(req);
      await followUps();
      const text = briefing(await ledger.list(), today());
      return send(res, 200, { text, local: await local(text, lang(language)) });
    }

    // Daily job (Vercel cron): wakes due follow-ups and asks permission to call.
    if (p === '/api/followups' && (req.method === 'POST' || req.method === 'GET')) {
      if (process.env.CRON_SECRET && !tokenOK(req, process.env.CRON_SECRET)) return send(res, 401, { error: 'unauthorized' });
      return send(res, 200, { woke: await followUps() });
    }

    const m = p.match(/^\/api\/case\/([a-f0-9]{8})\/([a-z]+)$/);
    if (m && req.method === 'POST') return await caseAction(m[1], m[2], await readJSON(req), res);

    // Tools the Sarvam voice agent calls (docs/AGENT.md). Both need CHASER_TOOL_TOKEN.
    if ((p === '/api/agent/reference' || p === '/api/agent/call-ended') && req.method === 'POST') {
      if (!tokenOK(req, process.env.CHASER_TOOL_TOKEN)) return send(res, 401, { error: 'unauthorized' });
      const { case_id, reference, days } = await readJSON(req);
      let c = await ledger.get(String(case_id || ''));
      if (!c) return send(res, 404, { error: 'no case' });
      const ref = String(reference || '').trim().slice(0, 40);
      if (ref) {
        c = await ledger.addRef(c.id, ref, days);
        later(() => notify(c, 'Complaint registered', `Reference ${ref}. Chaser will check back on ${c.due}.`));
        later(() => reportCall(c, `Your complaint with ${c.biller || 'the company'} is registered. The reference number is ${ref}. I will check back on ${c.due}.`));
        return send(res, 200, { saved: true, message: 'Reference saved.' });
      }
      if (p === '/api/agent/call-ended' && c.status === 'called') {
        await ledger.move(c.id, 'follow_up', 'call ended without a reference number');
        c = await ledger.askPermission(c.id, callRequest(await ledger.get(c.id), 'follow_up_call'));
        later(() => notify(c, 'No reference number yet', 'The call ended without one. Allow Chaser to call again?'));
        return send(res, 200, { saved: false, message: 'No reference; follow-up asked.' });
      }
      return send(res, 400, { error: 'reference missing' });
    }

    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const file = ['', '/', '/index'].includes(p) ? 'index.html' : p.slice(1);
      if (file.includes('..') || file.includes('/') || !TYPES[extname(file)]) return send(res, 404, 'Not found', 'text/plain');
      try { return send(res, 200, await readFile(join(ROOT, 'public', file)), TYPES[extname(file)]); }
      catch {
        // On Vercel the page files are served by its CDN, not bundled with the function.
        if (file === 'index.html') { res.writeHead(302, { location: '/index.html' + url.search }); return res.end(); }
        return send(res, 404, 'Not found', 'text/plain');
      }
    }
    return send(res, 404, { error: 'Not found', path: p });
  } catch (e) {
    const status = e.status && e.status < 500 ? e.status : e.code === 'no_credits' ? 402 : e.code === 'agent_not_configured' ? 503 : 500;
    if (status >= 500) console.error(e);
    return send(res, status, { error: status === 500 ? 'Something went wrong. Please try again.' : e.message, code: e.code || null });
  }
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] === 'vapid') { console.log(Object.entries(push.makeVapidKeys()).map(([k, v]) => `${k}=${v}`).join('\n')); process.exit(0); }
  const port = Number(process.env.PORT || 8787);
  createServer(handle).listen(port, () => console.log(`Chaser on http://localhost:${port}${FAKE ? '  (fake Sarvam: no SARVAM_API_KEY)' : ''}`));
  setInterval(() => followUps().catch(() => {}), 60 * 60 * 1000).unref(); // local stand-in for the daily cron
}

// Vercel runs this file directly and calls its default export for each request.
export default handle;
