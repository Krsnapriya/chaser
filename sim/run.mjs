// CHASER Simulation Lab: 50 synthetic customer-care conversations with five FICTIONAL companies.
// For every scenario:
//   1. Every turn is spoken by Sarvam Bulbul: Chaser with one voice, the company with another.
//   2. The turns are joined into one MP3 (public/lab/<ID>.mp3).
//   3. Each company turn is heard back by Saaras v4.
//   4. The HEARD transcript goes to plain Sarvam 105B (A) and to Chaser (C).
// Chaser's own lines are kept as written, because on a real call Chaser knows what it said.
// Everything is synthetic, and no phone call is placed.
// Resumable: audio and transcripts are cached in sim/cache.
// Run: node --env-file=.env sim/run.mjs [--only VB01,VB02]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import * as ai from '../lib/sarvam.mjs';
import { transcriptText, extractPromise } from '../lib/promise.mjs';
import { PLAIN } from '../bench/plain.mjs';

const ROOT = new URL('../', import.meta.url);
const S = JSON.parse(await readFile(new URL('sim/scenarios.json', ROOT), 'utf8'));
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
const KEY = process.env.SARVAM_API_KEY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (u) => access(u).then(() => true, () => false);
await mkdir(new URL('sim/cache/', ROOT), { recursive: true });
await mkdir(new URL('public/lab/', ROOT), { recursive: true });

const lang = (t) => (/[\u0900-\u097F]/.test(t) ? 'hi-IN' : /[\u0B80-\u0BFF]/.test(t) ? 'ta-IN' : /[\u0C00-\u0C7F]/.test(t) ? 'te-IN' : 'en-IN');
// Two different production voices so you can hear who is speaking (Chaser: priya, company: rahul).
// Same production model for both, so the joined MP3 has one format.
const VOICE = { C: 'priya', B: 'rahul' };
let calls = { tts: 0, stt: 0, chat: 0, ttsChars: 0, sttSeconds: 0 };

async function tts(text, who) {
  const l = lang(text);
  const body = { model: 'bulbul:v3', speaker: VOICE[who] };
  for (let i = 0; i < 5; i++) {
    const r = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', headers: { 'api-subscription-key': KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, language_code: l, ...body, output_audio_codec: 'mp3' }) });
    if (r.status === 429 || r.status >= 500) { await sleep(3000 * (i + 1)); continue; }
    if (!r.ok) throw new Error(`TTS ${r.status} ${(await r.text()).slice(0, 120)}`);
    const j = await r.json(); calls.tts++; calls.ttsChars += text.length;
    return Buffer.concat(j.audios.map((a) => Buffer.from(a, 'base64')));
  }
  throw new Error('TTS rate limited');
}

async function retry(fn) {
  let last;
  for (let i = 0; i < 6; i++) { try { return await fn(); } catch (e) { last = e; if (!/429|timeout|aborted|fetch failed/i.test(String(e.message))) break; await sleep(3000 * (i + 1)); } }
  throw last;
}

const num = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? null : Number(n));
const norm = (s) => (s == null ? null : String(s).toUpperCase().replace(/[^A-Z0-9]/g, '') || null);
function score(label, g) {
  g = g || {};
  return {
    reference: norm(g.reference) === norm(label.reference),
    amount: num(g.amount) === label.amount, days: num(g.days) === label.days,
    falseCommitment: (label.amount == null && num(g.amount) != null) || (label.days == null && num(g.days) != null) || (label.amount != null && num(g.amount) != null && num(g.amount) !== label.amount),
    missed: (label.amount != null && num(g.amount) == null) || (label.days != null && num(g.days) == null),
  };
}

const out = [];
const prev = await readFile(new URL('public/lab/results.json', ROOT), 'utf8').then(JSON.parse, () => ({ scenarios: [] }));
for (const s of S) {
  if (only && !only.includes(s.id)) { const p = prev.scenarios.find((x) => x.id === s.id); if (p) out.push(p); continue; }
  const cache = new URL(`sim/cache/${s.id}.json`, ROOT);
  let c = await readFile(cache, 'utf8').then(JSON.parse, () => null);
  const t0 = Date.now();
  try {
    if (!c || !(await exists(new URL(`public/lab/${s.id}.mp3`, ROOT)))) {
      const parts = [], heard = [];
      for (const [who, text] of s.turns) {
        const audio = await tts(text, who);
        parts.push(audio);
        if (who === 'B') {
          const h = await retry(() => ai.transcribe(audio, 'audio/mpeg', 'turn.mp3')); calls.stt++; calls.sttSeconds += Math.round(audio.length / 4000);
          heard.push(h.text);
        } else heard.push(text);
        await sleep(300);
      }
      await writeFile(new URL(`public/lab/${s.id}.mp3`, ROOT), Buffer.concat(parts));
      c = { heard, bytes: parts.reduce((n, p) => n + p.length, 0) };
      await writeFile(cache, JSON.stringify(c));
    }
    const said = transcriptText(s.turns.map(([w, content]) => ({ role: w === 'C' ? 'agent' : 'user', content })));
    const heardText = transcriptText(s.turns.map(([w], i) => ({ role: w === 'C' ? 'agent' : 'user', content: c.heard[i] })));
    const A = await retry(() => ai.chatJSON(PLAIN, `TRANSCRIPT:\n${heardText}`)); calls.chat++;
    const r = await retry(() => extractPromise(heardText, ai)); calls.chat++;
    const Cg = { reference: r.reference, amount: r.amountRole === 'promised' ? r.amount : null, days: r.days, compensation: r.compensation, type: r.type, quote: r.quote, needsConfirm: !!r.needsConfirm, withdrawn: r.withdrawn || null,
      statements: (r.statements || []).map((x) => ({ type: x.type, text: x.text })) };
    const Ag = { reference: A.reference ?? null, amount: num(A.amount), days: num(A.days), compensation: A.compensation || 'not_discussed' };
    const heardDiffers = s.turns.map(([w, t], i) => (w === 'B' && t.replace(/\W/g, '').toLowerCase() !== String(c.heard[i]).replace(/\W/g, '').toLowerCase() ? { said: t, heard: c.heard[i] } : null)).filter(Boolean);
    out.push({ ...s, heard: c.heard, heardDiffers, audio: `lab/${s.id}.mp3`, A: { got: Ag, ...score(s.label, Ag) }, C: { got: Cg, ...score(s.label, Cg) }, ms: Date.now() - t0, said: said.length });
    process.stdout.write(`${s.id} A:${out.at(-1).A.falseCommitment ? 'FALSE' : 'ok'} C:${out.at(-1).C.falseCommitment ? 'FALSE' : out.at(-1).C.missed ? 'miss' : 'ok'}\n`);
  } catch (e) {
    out.push({ ...s, blocked: String(e.message).slice(0, 160) });
    process.stdout.write(`${s.id} BLOCKED ${String(e.message).slice(0, 80)}\n`);
  }
}

const done = out.filter((x) => !x.blocked);
const sum = (arm) => {
  let tp = 0, fp = 0, fn = 0;
  for (const x of done) { const g = num(x[arm].got.amount), w = x.label.amount; if (g != null && g === w) tp++; else if (g != null) fp++; if (w != null && g !== w) fn++; }
  const P = tp / (tp + fp || 1), R = tp / (tp + fn || 1);
  return { falseCommitments: done.filter((x) => x[arm].falseCommitment).length, missed: done.filter((x) => x[arm].missed).length, references: done.filter((x) => x[arm].reference).length,
    precision: +P.toFixed(3), recall: +R.toFixed(3), f1: +(P + R ? (2 * P * R) / (P + R) : 0).toFixed(3) };
};
const report = { generated: new Date().toISOString(), synthetic: true, note: 'SYNTHETIC: fictional companies, AI-written dialogue, synthetic speech. Not real calls, not real customers, no money moved.',
  pipeline: 'Bulbul (both voices) → Saaras v4 on company turns → plain Sarvam 105B (A) vs Chaser (C)', scenarios: out.length, executed: done.length, blocked: out.filter((x) => x.blocked).length,
  summary: { A: sum('A'), C: sum('C') }, usage: calls,
  costINR: +(calls.ttsChars / 1000 * 2.5 + calls.sttSeconds / 60 * 0.49 + calls.chat * 0.05).toFixed(2), scenariosList: undefined };
await writeFile(new URL('public/lab/results.json', ROOT), JSON.stringify({ ...report, scenarios: out }, null, 1));
console.log(JSON.stringify(report, null, 1));
