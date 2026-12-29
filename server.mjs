// Chaser server. You hand it a task from your phone; it does the work in the background,
// asks permission before every action, and tells you by notification. No dependencies: Node 20.11+.
import { authCheck, redactSecrets } from './lib/auth.mjs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { timingSafeEqual, randomBytes, createHash } from 'node:crypto';
import { Ledger, storeFromEnv } from './lib/ledger.mjs';
import { buildCase, planText, callVariables, mask } from './lib/case.mjs';
import { letter, nextStep, briefing } from './lib/letter.mjs';
import * as push from './lib/push.mjs';
import { owed, SOURCE, todayIST } from './lib/rights.mjs';
import { reconcile, followUpBrief, receiptsFrom } from './lib/obligations.mjs';
import { transcriptText, extractPromise, seal, verifySeals, promiseText } from './lib/promise.mjs';
import SAMPLE from './demo/sample-case.json' with { type: 'json' };
// The recording of a real test call, replayed by the sample case. Absent until one is recorded.
import RECORDED_CALL from './demo/call-transcript.json' with { type: 'json' };
// Until a real test call is recorded, the sample case replays a clearly labelled written script.
import SCRIPTED from './demo/scripted-call.json' with { type: 'json' };
const RECORDED = RECORDED_CALL?.transcript ? { ...RECORDED_CALL, kind: 'recording' } : SCRIPTED;
const SAMPLE_WORDS = RECORDED.kind === 'recording' ? 'replays the recording of a real test call' : 'replays a written call script with a fictional bank, not a real call';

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
// Wildcards are deliberately ignored. A verified consenting tester alone can place real calls.
// CHASER_ALLOWED_NUMBERS="*" lets anyone test with their own Indian mobile (consent tick + per-number and daily caps).
const ALLOW_ANY = (process.env.CHASER_ALLOWED_NUMBERS || '').split(',').includes('*');
const openOk = (n) => ALLOW_ANY && /^\+91[6-9]\d{9}$/.test(n);
const TEST_TOKEN = process.env.CHASER_TEST_TOKEN || '';

const STATEMENT_USE = {};
// Dates like 02-12-2026, 02/12/26 or 2 Dec 2026 → 2026-12-02 (day first, as Indian statements write it).
function isoDate(v) {
  const t = String(v || '').trim(); const M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (m) return t;
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  m = t.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-,]*(\d{2,4})$/); if (m && M[m[2].toLowerCase()]) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${String(M[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
// Reads the statement table Document AI returns (HTML <table> or markdown |a|b|), using its header row.
function statementTable(text) {
  const tables = [];
  for (const t of String(text).match(/<table[\s\S]*?<\/table>/gi) || []) tables.push([...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => c[1].replace(/<[^>]+>/g, '').trim())));
  const md = String(text).split('\n').filter((l) => /^\s*\|.*\|\s*$/.test(l) && !/^\s*\|[\s:-|]+\|\s*$/.test(l)).map((l) => l.trim().slice(1, -1).split('|').map((c) => c.trim()));
  if (md.length > 1) tables.push(md);
  const out = [];
  for (const rows of tables) {
    const h = (rows[0] || []).map((x) => x.toLowerCase());
    const col = (re) => h.findIndex((x) => re.test(x));
    const di = col(/date/), de = col(/desc|narration|particular|details|remark|merchant/), dr = col(/debit|withdraw|dr\b|paid/), cr = col(/credit|deposit|cr\b|received/), am = col(/^amount|amt/), rf = col(/ref|utr|cheque|txn|transaction id/);
    if (di < 0 || (dr < 0 && cr < 0 && am < 0)) continue;
    const num = (v) => Number(String(v || '').replace(/[,₹\s]|rs\.?|inr/gi, '').replace(/(dr|cr)$/i, '')) || 0;
    for (const r of rows.slice(1)) {
      const date = isoDate(r[di]); if (!date) continue;
      let amount = 0, direction = '';
      if (dr >= 0 && num(r[dr]) > 0) { amount = num(r[dr]); direction = 'debit'; } else if (cr >= 0 && num(r[cr]) > 0) { amount = num(r[cr]); direction = 'credit'; }
      else if (am >= 0 && num(r[am]) > 0) { amount = num(r[am]); direction = /cr|credit/i.test(r.join(' ')) ? 'credit' : 'debit'; }
      if (!amount) continue;
      const d = de >= 0 ? r[de] : '';
      out.push({ date, amount, direction, merchant: d, channel: /atm/i.test(d) ? 'atm' : /upi/i.test(d) ? 'upi' : /card|crd/i.test(d + (rf >= 0 ? r[rf] : '')) ? 'card' : 'other', status: /refund|reversal/i.test(d) ? 'refund' : 'unknown', reference: rf >= 0 ? r[rf] : '' });
    }
  }
  return out;
}
const MAX_CALLS_PER_NUMBER = Number(process.env.CHASER_MAX_CALLS_PER_NUMBER || 1);
const ALLOW = (process.env.CHASER_ALLOWED_NUMBERS || '').split(',').map((s) => cleanPhone(s.trim())).filter(s => /^\+91[6-9]\d{9}$/.test(s));
const MAX_CALLS_PER_DAY = Number(process.env.CHASER_MAX_CALLS || 10);
const MAX_BODY = 6 * 1024 * 1024;
const LANGS = ['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'];
// Languages the voice agent can open a call in (Sarvam's names). The company's language, not the user's.
const CALL_LANGS = ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Marathi', 'Bengali', 'Gujarati', 'Punjabi', 'Odia'];
const ORIGIN = (process.env.CHASER_ORIGIN || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '')).replace(/\/$/, '');
const sha = (x) => createHash('sha256').update(x).digest('hex');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.json': 'application/json; charset=utf-8', '.pdf': 'application/pdf', '.csv': 'text/csv; charset=utf-8' };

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
const today = () => todayIST();
const maskPhone = (p) => (p ? '•'.repeat(Math.max(p.length - 4, 0)) + p.slice(-4) : '');

async function local(text, l) {
  if (l === 'en-IN') return text;
  try { return await ai.translate(text, l, 'en-IN'); } catch { return text; }
}

// Sends a notification to every subscribed phone, in the case's language.
export async function notify(c, title, body, tag) {
  const l = lang(c?.language);
  const msg = { title: await local(c?.demo ? title : 'Chaser: update ready', l), body: await local(c?.demo ? body : 'Open Chaser to review your private case.', l), tag: tag || c?.id || 'chaser', url: c ? `/?case=${c.id}` : '/' };
  for (const sub of await ledger.subs(c?.owner || '')) if ((await push.send(sub, msg)) === 'gone') await ledger.dropSub(c?.owner || '', sub.endpoint);
}

// Compensation grows by the day: recompute it whenever Chaser asks to call again.
// The sample case is pinned to the day its call was recorded, so the card matches the recording.
async function freshRights(id) {
  const c = await ledger.get(id);
  if (!c?.rights) return c;
  const asOf = c.demo ? (c.demoDate || RECORDED?.recordedOn || c.rights.asOf) : today();
  const r = owed({ kind: c.rights.kind, txnDate: c.rights.txnDate, today: asOf });
  return r ? ledger.update(id, { rights: r }, `rights rechecked: ₹${r.compensation} due`) : c;
}

// What the user is asked to allow before a call. Lists exactly what will be said.
function callRequest(c, action) {
  if (action === 'follow_up_call' && c.promises?.length) return followRequest(c);
  const v = callVariables(c);
  return {
    action,
    number: maskPhone(c.careNumber),
    will: [
      `${c.demo ? `Call ${c.biller || 'customer care'} (sample case: ${SAMPLE_WORDS}; no one is dialled)` : `Call ${c.biller || 'customer care'} on ${maskPhone(c.careNumber)}`}${action === 'follow_up_call' ? ` and ask about heard reference ${c.refs.at(-1) || '(none yet)'}; ask them to confirm it` : ''}`,
      `Say: ${v.problem || 'the problem with your bill'}`,
      `Ask for a ${v.ask}${v.amount ? ' of ₹' + Number(v.amount).toLocaleString('en-IN') : ''}${v.account_last4 ? ', account ending ' + v.account_last4 : ''}`,
      ...(c.rights?.compensation ? [`Ask for ₹${c.rights.compensation.toLocaleString('en-IN')} compensation under RBI rules (${c.rights.daysLate} day${c.rights.daysLate > 1 ? 's' : ''} late × ₹100)`] : []),
      `Speak ${c.callLanguage || 'English'} on the call`,
      'Save the reference number and the promised date',
    ],
    never: 'It will not share any OTP, password or card number, and will not agree to pay anything.',
  };
}

// A follow-up asks only for what is still open, and quotes what they said last time.
function asOf(c) { return c.demo ? (c.demoDate || RECORDED?.recordedOn || c.rights?.asOf || '2026-12-28') : today(); }
function followRequest(c) {
  const b = followUpBrief(c, asOf(c));
  return {
    action: 'follow_up_call',
    number: maskPhone(c.careNumber),
    will: [
      `${c.demo ? `Call ${c.biller || 'customer care'} (sample case: ${SAMPLE_WORDS})` : `Call ${c.biller || 'customer care'} on ${maskPhone(c.careNumber)}`} about heard reference ${c.refs.at(-1) || '(none yet)'}; ask them to confirm it`,
      ...(b.text ? [`Say: ${b.text}`] : []),
      ...(b.principal ? [`Ask for the ₹${b.principal.toLocaleString('en-IN')} still due`] : []),
      ...(b.compensation ? [`Ask for the ₹${b.compensation.toLocaleString('en-IN')} RBI compensation still due`] : []),
      `Ask: ${b.questions.join(' ')}`,
      `Speak ${c.callLanguage || 'English'} on the call`,
    ],
    never: 'It will not share any OTP, password or card number, and will not agree to pay anything.',
  };
}
function followVariables(c) {
  const b = followUpBrief(c, asOf(c));
  return {
    problem: `${c.problem}. Follow-up: ${b.text}`.slice(0, 900),
    amount: String(b.principal || 0),
    ask: b.principal ? c.ask : 'confirmation of the credit date',
    compensation: String(b.compensation || 0),
    rule: b.compensation ? c.rights.rule : '',
  };
}

async function readAndPlan(id, bill, givenText = '') {
  let c = await ledger.get(id);
  try {
    const billText = givenText || (bill ? await ai.readDocument(bill.data, bill.type, bill.name) : '');
    const english = c.language === 'en-IN' ? c.said : await ai.translate(c.said, 'en-IN', c.language).catch(() => c.said);
    const built = await buildCase({ said: `${c.said}\n(English: ${english})`, billText, today: asOf(c) }, ai);
    if (built.kind === 'other') {
      await ledger.update(id, { problem: 'Not a bill problem' }, 'not a bill problem');
      await ledger.move(id, 'failed', 'not a wrong charge or refund');
      return notify(c, 'Chaser can\'t take this one', 'For now Chaser only chases wrong charges, stuck refunds and failed payments.');
    }
    // Failed payment: code works out the RBI deadline and the compensation now due.
    const rights = built.kind === 'failed_payment' ? owed({ kind: built.paymentType, txnDate: built.txnDate, today: asOf(c) }) : null;
    c = await ledger.update(id, { ...built, rights, billText: billText.slice(0, 6000) }, rights ? `rights checked: ₹${rights.compensation} due` : 'plan made');
    await ledger.move(id, 'draft', 'plan ready');
    if (c.missing?.length) return notify(c, 'One question before Chaser can call', c.missing[0]);
    c = await ledger.askPermission(id, callRequest(c, 'call'));
    return notify(c, 'Plan ready: allow Chaser to call?', planText(c));
  } catch (e) {
    await ledger.move(id, 'failed', e.message.slice(0, 200)).catch(() => {});
    return notify(c, 'Chaser couldn\'t read that', e.code === 'no_credits' ? 'Sarvam credits ran out.' : 'Please try again with a clearer photo of the bill.');
  }
}

async function callsTodayTo(phone) {
  const t = today(), m = maskPhone(phone);
  return (await ledger.list()).reduce((n, c) => n + c.calls.filter((x) => x.at.startsWith(t) && x.phone === m && c.careNumber === phone).length, 0);
}

async function callsByOwnerToday(owner) {
  const t = today();
  return (await ledger.list()).filter((c) => c.owner === owner).reduce((n, c) => n + c.calls.filter((x) => x.at.startsWith(t)).length, 0);
}

async function callsToday() {
  const t = today();
  return (await ledger.list()).reduce((n, c) => n + c.calls.filter((x) => x.at.startsWith(t)).length, 0);
}

async function placeCall(id, { retry = false } = {}) {
  let c = await ledger.get(id);
  const follow = c.status === 'follow_up';
  try {
    if (c.demo) return demoCall(id);
    if (!(ALLOW.includes(c.careNumber) || openOk(c.careNumber)) || (!FAKE && (!c.testAuthorized || !c.ownNumber || !ORIGIN))) throw Object.assign(new Error('Only verified, consenting, allowlisted test recipients may be called'), {code:'not_allowed'});
    const secret = randomBytes(16).toString('hex');
    const key = sha(secret);
    const webhook = ORIGIN ? { url: `${ORIGIN}/api/agent/webhook`, metadata: { case_id: id, secret } } : null;
    // Reserve before contacting telephony. No duplicate spend or callback-before-record race.
    await ledger.change(d => {
      const k = d.cases[id]; if (!k || !['approved','follow_up'].includes(k.status)) throw Object.assign(new Error('Call no longer approved'), {code:'not_allowed'});
      const day=today(); const log=(d.callBudget ||= {}); const calls=(log[day] ||= []);
      if (!FAKE && (calls.length >= MAX_CALLS_PER_DAY || !ALLOW.includes(k.careNumber) && calls.filter(a=>a.number===k.careNumber).length >= MAX_CALLS_PER_NUMBER)) throw Object.assign(new Error('Daily call limit reached'), {code:'limit'});
      calls.push({number:k.careNumber, at:new Date().toISOString()}); for(const dayKey of Object.keys(log)) if(dayKey!==day) delete log[dayKey];
      k.calls.push({ at:new Date().toISOString(), phone:maskPhone(k.careNumber), attempt:null, follow_up:follow, webhook:!!webhook, secretHash:webhook?key:null });
      k.status='called'; k.events.push({at:new Date().toISOString(),what:'called',note:'approved attempt reserved'});
      k.toolRef=null; k.toolDays=null;
    });
    const r = await ai.startCall({phone:c.careNumber,webhook,language:c.callLanguage || 'English',
      variables:{...callVariables(c), ...(follow && c.promises?.length ? followVariables(c) : {}), case_id:id,previous_reference:c.refs.at(-1)||'none',is_follow_up:follow?'yes':'no',mode:'company',summary:'none'}});
    c = await ledger.change(d=>{const k=d.cases[id]; const a=k.calls.find(x=>x.secretHash===key) || k.calls.at(-1); a.attempt=r.attempt_id||null; return k;});
    return notify(c, 'Chaser is on the call', `Calling ${c.biller || 'customer care'} now. You don't need to do anything.`);
  } catch (e) {
    await ledger.update(id, { lastError: e.message.slice(0, 200) }, 'call failed');
    if ((await ledger.get(id)).status === 'called') await ledger.move(id,'follow_up','attempt failed; requires approval');
    c = await ledger.askPermission(id, callRequest(await ledger.get(id), 'follow_up_call'));
    return notify(c, 'The call didn\'t start', `${e.code === 'not_allowed' ? 'That number is not on the test list.' : e.code === 'limit' ? 'Daily call limit reached.' : e.code === 'no_sample' ? 'The sample call is not ready yet.' : 'Something went wrong.'} Allow Chaser to try again later?`);
  }
}

// Optional: one short call to the user with the result. Off unless they chose it in settings.
export async function reportCall(c, summary) {
  if (!FAKE) return false; // No separate callback without a fresh approval.
  const st = await ledger.settings(c.owner || '');
  if (st.callBack !== 'result' || !st.myNumber || !ALLOW.includes(st.myNumber)) return false;
  try {
    await ai.startCall({ phone: st.myNumber, variables: { mode: 'report', summary: await local(summary, lang(c.language)), case_id: c.id } });
    await ledger.update(c.id, {}, 'result call to user');
    return true;
  } catch (e) { console.error('report call failed', e.message); return false; }
}

// After a call: read the transcript, keep only the promise the transcript supports, seal it,
// and move the case on. Used by the Sarvam webhook and by the sample case.
export async function callOutcome(id, { status, transcript, toolRef }) {
  let c = await ledger.get(id);
  if (!c) return null;
  // Keep the raw transcript as sent, before any parsing, so nothing from a real call is lost.
  if (transcript != null) await ledger.change((d) => { (d.cases[id].rawTranscripts ||= []).push(JSON.stringify(transcript).slice(0, 60000)); });
  if (status && status !== 'connected') {
    await ledger.update(id, { lastError: `call ${status}` }, `call not answered (${status})`);
    if (c.status === 'called') { await ledger.move(id, 'follow_up', `call ${status}`); c = await ledger.askPermission(id, callRequest(await freshRights(id), 'follow_up_call')); }
    return notify(c, 'The call did not connect', `Customer care ${status === 'busy' ? 'was busy' : 'did not answer'}. Allow Chaser to try again?`);
  }
  const text = transcriptText(transcript);
  const found = await extractPromise(text, ai).catch(() => ({ reference: null, amount: null, days: null, quote: null, outcome: 'unclear' }));
  // A reference the agent saved during the call counts only if the transcript has it too.
  // A tool-reported reference is not independent evidence. Never promote it from the agent's own words.
  const sealed = seal({ ...found, at: c.demo ? asOf(c)+'T12:00:00+05:30' : new Date().toISOString() }, text, c.promises?.at(-1)?.hash || '');
  c = await ledger.addPromise(id, sealed, text);
  if (found.reference) {
    // Check back by the promised date; for a range, by its far end; otherwise in 3 days.
    c = await ledger.addRef(id, found.reference, found.dayType === 'working' || found.needsConfirm ? 1 : (found.days || 1), asOf(c));
  } else if (c.status === 'called') {
    await ledger.move(id, 'follow_up', 'no reference number on the call');
    c = await ledger.askPermission(id, callRequest(await freshRights(id), 'follow_up_call'));
  }
  const sentence = promiseText(found, c);
  later(() => reportCall(c, sentence));
  return notify(c, found.reference ? 'Complaint registered' : 'Call finished', sentence);
}

// Durable processing: a lease prevents concurrent workers; retry after lease expires.
// Ledger changes and the final seal/status are written atomically; failure never redials.
export async function processPending(id) {
  const token=randomBytes(16).toString('hex');
  const claimed=await ledger.change(d=>{
    const k=d.cases[id], a=k?.calls.at(-1);
    if(!a?.pendingOutcome || a.outcomeDone || (a.lease && a.lease.until>Date.now())) return null;
    a.lease={token,until:Date.now()+120000}; return {outcome:a.pendingOutcome,secretHash:a.secretHash,case:k};
  });
  if(!claimed) return false;
  try {
    const o=claimed.outcome, c=claimed.case, text=typeof o.transcript==='string'&&!FAKE&&!/^\s*\[/.test(o.transcript)?'Unknown: unstructured transcript; requires review':transcriptText(o.transcript);
    const auth=authCheck(text);
    const missed=/busy|no.?answer|not.?answered|unanswered|fail|reject|cancel|not.?connected|unreachable/i.test(o.status)||!/^Company: .+/m.test(text);
    const found=missed?null:await extractPromise(text,ai);
    const updated=await ledger.change(d=>{
      const k=d.cases[id], a=k?.calls.at(-1);
      if(!a || a.lease?.token!==token || a.outcomeDone) return null;
      const event=(what,note)=>k.events.push({at:new Date().toISOString(),what,note});
      if(found) {
        const p=seal({...found,at:new Date().toISOString(),attempt:o.attempt},text,k.promises?.at(-1)?.hash||'');
        (k.promises ||= []).push(p); (k.transcripts ||= []).push(redactSecrets(text)); event('promise sealed',found.reference||found.outcome);
      }
      if(found?.reference && !found.needsConfirm) {
        if(!k.refs.includes(found.reference)) k.refs.push(found.reference);
        // A check-back is not a verified credit deadline. Uncertain calendars need clarification.
        const days=found.dayType==='working'||!found.days?1:Math.min(30,found.days);
        k.due=new Date(Date.parse(today()+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
        (k.dueLog ||= []).push({at:new Date().toISOString(),due:k.due,ref:found.reference});
        k.status='waiting';
      } else {
        k.status='follow_up'; k.lastError=missed?'No verified company response':'No verified commitment/reference';
        k.permission=callRequest(k,'follow_up_call');
      }
      if(auth){ k.auth={...auth,at:new Date().toISOString()}; event('verification required', auth.kind); if(!['waiting'].includes(k.status)||auth.action!=='scope'){ k.status='follow_up'; k.permission=null; k.lastError=auth.message; } }
      a.outcomeDone=true; delete a.pendingOutcome; delete a.lease;
      event(k.status, missed?'Fresh approval required; no automatic retry':'Outcome reconciled');
      return k;
    });
    if(updated) await notify(updated,missed?'Call did not connect':'Call result ready',missed?'Review and explicitly approve another call.':promiseText(found,updated));
    return !!updated;
  } catch(e) {
    await ledger.change(d=>{const k=d.cases[id],a=k?.calls.at(-1); if(a?.lease?.token===token){delete a.lease;k.lastError='Saved call; processing failed. Retry analysis, not the call.';}});
    return false;
  }
}
async function recoverPending(){for(const c of await ledger.list()) if(c.calls?.at(-1)?.pendingOutcome) await processPending(c.id);}

// The sample case: same pipeline as a real call, but replays the recorded transcript of a real
// test call instead of dialling (judges can't add their number to the test list).
async function demoCall(id) {
  const c0=await ledger.get(id);
  const follow=followUpBrief(c0,asOf(c0));
  const compOnly=c0.status==='follow_up' && !follow.principal && follow.compensation>0;
  const rec=compOnly?{kind:'script',transcript:[{role:'agent',content:'This is Chaser, AI assistant in a fictional test. The principal has been received. Please address only the outstanding compensation of '+follow.compensation+' rupees.'},{role:'user',content:'I confirm the complaint reference is C M P four four seven one.'},{role:'user',content:'We cannot pay compensation. The complaint is marked closed.'},{role:'agent',content:'The customer has not confirmed compensation was received. I will keep this obligation open.'}]}:RECORDED;
  if (!rec?.transcript) throw Object.assign(new Error('the sample call recording is not available yet'), { code: 'no_sample' });
  await ledger.addCall(id, { phone: 'sample', attempt: rec.kind === 'recording' ? 'recorded-call' : 'written-script', follow_up: compOnly, sample: true, sampleKind: rec.kind });
  const c = await ledger.move(id, 'called', `sample call: ${SAMPLE_WORDS}`);
  await notify(c, 'Chaser is on the call', `Sample case: ${SAMPLE_WORDS}.`);
  return callOutcome(id, { status: 'connected', transcript: rec.transcript });
}

// Wakes cases whose promised date has come and asks permission to call again.
export async function followUps() {
  await recoverPending();
  const ids = await ledger.wakeDue();
  for (const id of ids) {
    const c = await ledger.askPermission(id, callRequest(await freshRights(id), 'follow_up_call'));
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
  const { billText, careNumber, owner, transcripts, rawTranscripts, testAuthorized, ...rest } = c;
  const calls = (c.calls || []).map(({ secretHash, pendingOutcome, lease, ...k }) => k);
  return {
    ...rest, calls, processingPending:!!c.calls?.at(-1)?.pendingOutcome, careNumber: c.demo ? 'sample' : maskPhone(careNumber), account: c.account ? mask(c.account) : null,
    nextStep: nextStep(c), plan: c.status === 'reading' ? null : planText(c),
    sealsOK: c.promises?.length ? verifySeals(c.promises, transcripts) === -1 : null,
    reconciliation: reconcile(c, asOf(c)),
    source: c.rights ? SOURCE : undefined,
  };
};

// Each phone keeps a random owner id; it sees and acts on its own cases only.
function ownerOf(req) {
  const o = String(req.headers['x-chaser-owner'] || '');
  if (!/^[a-f0-9]{32}$/.test(o)) throw Object.assign(new Error('Open Chaser from its page.'), { status: 401 });
  return o;
}

function tokenOK(req, want) {
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!want || !got || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function caseAction(id, action, body, res, owner) {
  let c = await ledger.get(id);
  if (!c || c.owner !== owner) return send(res, 404, { error: 'No such case' });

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
    case 'resolve': {
      // You confirm what arrived, per debt. The case closes only when nothing is left open.
      let n = await ledger.change(d=>{ const k=d.cases[id]; if(!['waiting','follow_up','escalated'].includes(k.status)) throw Object.assign(new Error('No active obligation to settle'),{status:409}); const got=receiptsFrom(body,k,asOf(k)); if(!got.length) throw Object.assign(new Error('Enter an amount actually received'),{status:400}); (k.receipts ||= []).push(...got); for(const r of got) k.events.push({at:new Date().toISOString(),what:'money received',note:r.part+' ₹'+r.amount}); return k; });
      const r = reconcile(n, asOf(c));
      if (r.resolved) return send(res, 200, { case: publicCase(await ledger.move(id, 'resolved', 'you confirmed every amount arrived')) });
      if (n.status !== 'follow_up') n = await ledger.move(id, 'follow_up', `still open: ₹${r.open}`);
      n = await ledger.askPermission(id, followRequest(n));
      later(() => notify(n, 'Not fully paid yet', `₹${r.open.toLocaleString('en-IN')} is still owed. Allow Chaser to chase only that?`));
      return send(res, 200, { case: publicCase(n), open: r.open });
    }
    case 'escalate': return send(res, 200, { case: publicCase(await ledger.move(id, 'escalated', 'user chose to prepare escalation; not filed')) });
    case 'permissionlocal': { if(!c.permission) return send(res,409,{error:'No pending permission'}); const original=[...c.permission.will,c.permission.never].join('\n'); const translated=await local(original,lang(c.language)); return send(res,200,{original,translated,language:c.language,verified: c.language==='en-IN'||(!FAKE && translated!==original && (original.match(/\d+/g)||[]).join('|')===(translated.match(/\d+/g)||[]).join('|'))}); }
    case 'reprocess': { await processPending(id); return send(res,200,{case:publicCase(await ledger.get(id))}); }
    case 'drop': return send(res, 200, { case: publicCase(await ledger.move(id, 'dropped', String(body.note || '').slice(0, 200))) });
    case 'erase': await ledger.erase(id); return send(res, 200, { erased: true });
    case 'transcript': return send(res, 200, { transcripts: c.transcripts || [], raw: c.rawTranscripts || [], promises: c.promises || [], sealsOK: c.promises?.length ? verifySeals(c.promises, c.transcripts) === -1 : null });
    case 'hear': {
      const p = c.promises?.at(-1);
      if (!p) return send(res, 404, { error: 'No call result yet.' });
      const text = await local(promiseText(p, c), lang(c.language));
      return send(res, 200, await ai.speak(text.slice(0, 2500), lang(c.language)), 'audio/mpeg');
    }
  }
  return send(res, 404, { error: 'Not found' });
}

export async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/status') return send(res, 200, { fake: FAKE, calls: !FAKE && !!(process.env.SARVAM_APP_ID && ORIGIN && (ALLOW.length || ALLOW_ANY)), testGate: ALLOW_ANY ? 'own Indian mobile with consent tick, 1 call per number per day' : 'allowlist', simulationDate: RECORDED.recordedOn || '2026-12-28', push: push.configured(), allowlist: ALLOW_ANY ? 'any Indian mobile' : ALLOW.length, store: ledger.store.kind, webhook: ORIGIN ? `${ORIGIN}/api/agent/webhook` : null, sample: !!RECORDED?.transcript, sampleKind: RECORDED.kind });

    if (p === '/api/settings' && req.method === 'GET') { const st = await ledger.settings(ownerOf(req)); return send(res, 200, { ...st, myNumber: maskPhone(st.myNumber) }); }
    if (p === '/api/settings' && req.method === 'POST') {
      const owner = ownerOf(req);
      const { callBack, myNumber } = await readJSON(req);
      const next = {};
      if (!FAKE && callBack==='result') return send(res,403,{error:'Result callbacks disabled: fresh permission is required for every call.'});
      if (['never', 'result'].includes(callBack)) next.callBack = callBack;
      if (myNumber !== undefined) {
        const n = cleanPhone(myNumber);
        if (n && !ALLOW.includes(n)) return send(res, 403, { error: 'During the test, your number must be on the test list too.' });
        next.myNumber = n;
      }
      const cur = await ledger.settings(owner);
      if ((next.callBack || cur.callBack) === 'result' && !(next.myNumber ?? cur.myNumber)) return send(res, 400, { error: 'Add your number to get a call.' });
      const st = await ledger.setSettings(owner, next);
      return send(res, 200, { ...st, myNumber: maskPhone(st.myNumber) });
    }

    if (p === '/api/push/key') return send(res, 200, { key: process.env.VAPID_PUBLIC_KEY || null });
    if (p === '/api/push/subscribe' && req.method === 'POST') {
      const owner = ownerOf(req);
      const sub = await readJSON(req);
      if (!/^https:\/\//.test(sub.endpoint || '') || !sub.keys?.p256dh || !sub.keys?.auth) return send(res, 400, { error: 'Bad subscription' });
      await ledger.addSub(owner, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
      return send(res, 200, { ok: true });
    }

    if (p === '/api/listen' && req.method === 'POST') {
      const audio = await readBody(req);
      if (!audio.length) return send(res, 400, { error: 'No audio received.' });
      return send(res, 200, await ai.transcribe(audio, req.headers['content-type'] || 'audio/webm'));
    }

    // Hand Chaser a task. Returns at once; reading the bill and planning happen in the background.
    // PDF bank or Paytm statement → CSV rows. Sarvam Document AI reads it, Sarvam 105B lays out the rows.
    // Nothing is stored: the PDF and the rows are returned to the browser only.
    if (p === '/api/statement' && req.method === 'POST') {
      const owner = ownerOf(req);
      const now = Date.now(); STATEMENT_USE[owner] = (STATEMENT_USE[owner] || []).filter((t) => now - t < 3600e3);
      if (STATEMENT_USE[owner].length >= 5) return send(res, 429, { error: 'Five statements an hour per device.' });
      STATEMENT_USE[owner].push(now);
      const { data, name } = await readJSON(req);
      const buf = Buffer.from(String(data || ''), 'base64');
      if (!buf.length || buf.length > 5e6 || buf.subarray(0, 4).toString() !== '%PDF') return send(res, 400, { error: 'Upload a PDF statement under 5 MB.' });
      const text = String(await ai.readDocument(buf, 'application/pdf', String(name || 'statement.pdf').replace(/[^\w.\-]/g, '_').slice(0, 80)) || '');
      if (!text.trim()) return send(res, 422, { error: 'Could not read any text in that PDF.' });
      let rows = statementTable(text);
      const r = rows.length ? { rows } : await ai.chatJSON(`You convert a bank, UPI or wallet statement into transaction rows. Return JSON {"rows":[{"date":"YYYY-MM-DD","amount":number (positive rupees),"direction":"debit"|"credit","merchant":"short description","channel":"upi|atm|card|netbanking|wallet|other","status":"success|failed|pending|refund|unknown","reference":"transaction id or empty"}]}. Use only rows that are in the text. Never invent rows, amounts or dates. Drop opening/closing balance lines. If the year is missing, use 2026.`, `STATEMENT TEXT:\n${text.slice(0, 24000)}`);
      rows = (Array.isArray(r?.rows) ? r.rows : []).map((x) => ({ ...x, date: isoDate(x.date) || x.date, amount: Number(String(x.amount).replace(/[,₹\s]/g, '')) })).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number(x.amount) > 0 && /^(debit|credit)$/.test(x.direction)).slice(0, 2000);
      const esc = (v) => { const t = String(v ?? '').replace(/[\r\n]+/g, ' '); return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
      const csv = ['date,amount,direction,merchant,channel,status,reference,originalRef,kind,due', ...rows.map((x) => [x.date, Number(x.amount), x.direction, x.merchant, x.channel, x.status, x.reference, '', '', ''].map(esc).join(','))].join('\n') + '\n';
      return send(res, 200, { csv, rows: rows.length });
    }

    if (p === '/api/tasks' && req.method === 'POST') {
      const owner = ownerOf(req);
      const { said, language, careNumber, bill, callLanguage, ownNumber, testerCode } = await readJSON(req);
      if (!said || typeof said !== 'string' || !said.trim()) return send(res, 400, { error: 'Tell Chaser what went wrong first.' });
      const number = cleanPhone(careNumber);
      if (!ALLOW.includes(number) && !openOk(number)) return send(res, 403, {error:'Enter an Indian mobile number (+91…), or try the no-phone demo.'});
      const testAuthorized = FAKE || ownNumber === true || (TEST_TOKEN && typeof testerCode==='string' && sha(testerCode)===sha(TEST_TOKEN));
      if (!testAuthorized) return send(res,400,{error:'Tick the box to confirm this is your own number. Chaser never calls someone else for a test.'});
      const file = bill?.data ? { data: Buffer.from(String(bill.data), 'base64'), type: String(bill.type || 'image/jpeg'), name: String(bill.name || 'bill').replace(/[^\w.\-]/g, '_').slice(0, 80) } : null;
      const c = await ledger.create({ owner, said: said.slice(0, 1000), language: lang(language), callLanguage: CALL_LANGS.includes(callLanguage) ? callLanguage : 'English', careNumber: number, ownNumber: ownNumber === true, testAuthorized: !!testAuthorized, status: 'reading' });
      await ledger.change((d) => { d.cases[c.id].status = 'reading'; d.cases[c.id].events.push({ at: new Date().toISOString(), what: 'reading' }); });
      later(() => readAndPlan(c.id, file));
      return send(res, 202, { case: publicCase(await ledger.get(c.id)), message: 'Got it. Chaser is working on it. You can close the app; you\'ll get a notification.' });
    }

    // The sample case: a failed UPI payment, read and planned for real, with the call replayed from a recording.
    if (p === '/api/sample' && req.method === 'POST') {
      const owner = ownerOf(req);
      const { language } = await readJSON(req);
      const l = lang(language);
      const s = SAMPLE;
      const said = s.said[l] || s.said['en-IN'];
      const existing = (await ledger.list(owner)).find(c=>c.demo && !['resolved','dropped','failed'].includes(c.status));
      if(existing) return send(res,200,{case:publicCase(existing),message:'Your existing fictional sample is ready.'});
      const c = await ledger.create({ owner, demo: true, demoDate: RECORDED.recordedOn || '2026-12-28', said, language: l, callLanguage: s.callLanguage, careNumber: '', status: 'reading' });
      await ledger.change((d) => { d.cases[c.id].status = 'reading'; d.cases[c.id].events.push({ at: new Date().toISOString(), what: 'reading', note: 'sample case' }); });
      later(() => readAndPlan(c.id, null, s.sms));
      return send(res, 202, { case: publicCase(await ledger.get(c.id)), message: 'Sample case started. Chaser is reading the bank SMS.' });
    }

    if (p === '/api/speak' && req.method === 'POST') {
      const { text, language } = await readJSON(req);
      if (!text) return send(res, 400, { error: 'Nothing to say.' });
      return send(res, 200, await ai.speak(String(text).slice(0, 2500), lang(language)), 'audio/mpeg');
    }

    if (p === '/api/cases' && req.method === 'GET') {
      const cases = await ledger.list(ownerOf(req));
      return send(res, 200, { cases: cases.map(publicCase) });
    }

    if (p === '/api/briefing' && req.method === 'POST') {
      const owner = ownerOf(req);
      const { language } = await readJSON(req);
      await followUps();
      const text = briefing(await ledger.list(owner), today());
      return send(res, 200, { text, local: await local(text, lang(language)) });
    }

    // Daily job (Vercel cron): wakes due follow-ups and asks permission to call.
    if (p === '/api/followups' && (req.method === 'POST' || req.method === 'GET')) {
      if ((!FAKE || process.env.CRON_SECRET) && !tokenOK(req, process.env.CRON_SECRET)) return send(res, 401, { error: 'unauthorized' });
      return send(res, 200, { woke: await followUps() });
    }

    const m = p.match(/^\/api\/case\/([a-f0-9]{8})\/([a-z]+)$/);
    if (m && (req.method === 'POST' || (req.method === 'GET' && m[2] === 'transcript'))) return await caseAction(m[1], m[2], req.method === 'POST' ? await readJSON(req) : {}, res, ownerOf(req));

    // Tools the Sarvam voice agent calls (docs/AGENT.md). Both need CHASER_TOOL_TOKEN.
    if ((p === '/api/agent/reference' || p === '/api/agent/call-ended') && req.method === 'POST') {
      if (!tokenOK(req, process.env.CHASER_TOOL_TOKEN)) return send(res, 401, { error: 'unauthorized' });
      const { case_id, reference, days } = await readJSON(req);
      let c = await ledger.get(String(case_id || ''));
      if (!c) return send(res, 404, { error: 'no case' });
      const ref = String(reference || '').trim().slice(0, 40);
      if (ref && c.calls.at(-1)?.webhook) {
        await ledger.update(c.id, { toolRef: ref, toolDays: Number(days) || null }, `agent heard reference ${ref}`);
        return send(res, 200, { saved: true, message: 'Reference noted.' });
      }
      if (ref && !FAKE) return send(res,409,{error:'Await verified transcript webhook'});
      if (ref) {
        c = await ledger.addRef(c.id, ref, days);
        later(() => notify(c, 'Complaint registered', `Reference ${ref}. Chaser will check back on ${c.due}.`));
        later(() => reportCall(c, `Your complaint with ${c.biller || 'the company'} is registered. The reference number is ${ref}. I will check back on ${c.due}.`));
        return send(res, 200, { saved: true, message: 'Reference saved.' });
      }
      // When Sarvam will send the full outcome to the webhook, that is what closes the call.
      if (p === '/api/agent/call-ended' && c.calls.at(-1)?.webhook) {
        await ledger.update(c.id, {}, 'agent says the call ended');
        return send(res, 200, { saved: false, message: 'Noted; waiting for the call outcome.' });
      }
      if (p === '/api/agent/call-ended' && c.status === 'called') {
        await ledger.move(c.id, 'follow_up', 'call ended without a reference number');
        c = await ledger.askPermission(c.id, callRequest(await ledger.get(c.id), 'follow_up_call'));
        later(() => notify(c, 'No reference number yet', 'The call ended without one. Allow Chaser to call again?'));
        return send(res, 200, { saved: false, message: 'No reference; follow-up asked.' });
      }
      return send(res, 400, { error: 'reference missing' });
    }

    // Sarvam posts here when a call ends: status, transcript and the metadata we sent (case id + secret).
    if (p === '/api/agent/webhook' && req.method === 'POST') {
      const b = await readJSON(req);
      const meta = b.webhook_config?.metadata || b.metadata || {};
      const c = await ledger.get(String(meta.case_id || ''));
      const call = c?.calls.at(-1);
      if (!c || !call?.secretHash || !meta.secret || sha(String(meta.secret)) !== call.secretHash) return send(res, 401, { error: 'unauthorized' });
      if (call.attempt && b.attempt_id && call.attempt !== b.attempt_id) return send(res,409,{error:'Unexpected attempt'});
      const accepted=await ledger.change(d=>{
        const k=d.cases[c.id]; const a=k?.calls.at(-1);
        if(!a || a.secretHash!==call.secretHash || a.outcomeDone || k.status!=='called') return false;
        if(!a.pendingOutcome) {
          a.pendingOutcome={status:b.status||'unknown', transcript:b.interaction_transcript??null, attempt:b.attempt_id||a.attempt||null, duration:b.duration??null};
          // Preserve the complete received payload before model processing; no silent truncation here.
          k.lastCall={attempt:a.pendingOutcome.attempt,status:a.pendingOutcome.status,duration:a.pendingOutcome.duration};
          (k.rawTranscripts ||= []).push(JSON.stringify(a.pendingOutcome.transcript));
          k.events.push({at:new Date().toISOString(),what:'call outcome stored'});
        }
        return true;
      });
      if(accepted) later(()=>processPending(c.id));
      return send(res,200,{ok:true,duplicate:!accepted});

    }

    if (req.method === 'GET' && !p.startsWith('/api/')) {
      const file = ['', '/', '/index'].includes(p) ? 'index.html' : p.slice(1);
      if (file.includes('..') || !/^(lab\/(auth\/)?)?[\w.-]+$/.test(file) || !TYPES[extname(file)]) return send(res, 404, 'Not found', 'text/plain');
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
