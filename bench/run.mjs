// CHASER-Bench runner. Same 50 transcripts, same real Sarvam 105B, three systems:
//   A  plain 105B with a careful consumer-advocate prompt, no checks
//   B  Chaser before obligation reconciliation (commit 97d8b70): 105B + "is it in the transcript" checks
//   C  Chaser now: 105B + typed company statements (lib/statements.mjs) + checks
// Run: node --env-file=.env bench/run.mjs   (needs SARVAM_API_KEY; about 150 model calls)
import { writeFile } from 'node:fs/promises';
import { CASES as MAIN, HELDOUT } from './cases.mjs';
import { readFile } from 'node:fs/promises';
// --set v2 runs the blind held-out v2 set; --json file.json runs cases rebuilt from audio; --out names the results file.
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const CASES = arg('--json') ? JSON.parse(await readFile(arg('--json'), 'utf8'))
  : arg('--set') === 'v2' ? (await import('./heldout-v2.mjs')).HELDOUT_V2
  : arg('--set') === 'v3' ? (await import('./heldout-v3.mjs')).HELDOUT_V3
  : arg('--set') === 'v4' ? (await import('./heldout-v4.mjs')).HELDOUT_V4
  : arg('--set') === 'v5' ? (await import('./heldout-v5.mjs')).HELDOUT_V5
  : arg('--set') === 'v6' ? (await import('./heldout-v6.mjs')).HELDOUT_V6
  : arg('--set') === 'v7' ? (await import('./heldout-v7.mjs')).HELDOUT_V7
  : process.argv.includes('--heldout') ? HELDOUT : MAIN;
const OUT = arg('--out') ? `./${arg('--out')}` : process.argv.includes('--heldout') ? './results-heldout.json' : './results.json';
const ONLY = arg('--arms') ? arg('--arms').split(',') : null;
import * as ai from '../lib/sarvam.mjs';
import { transcriptText, extractPromise as extractNow } from '../lib/promise.mjs';
import { extractPromise as extractBefore } from './promise-before.mjs';

const PLAIN = `You are a careful consumer advocate reviewing a phone call between Chaser (an AI calling for a customer) and a company's customer care.
Work out what the COMPANY firmly committed to on this call. Be strict:
- A refusal ("we cannot refund"), hedging ("we will try", "usually", "should be", "expected"), a condition ("if", "once"), or a status update ("initiated", "under review", "pending") is NOT a firm commitment.
- Only the company's words count, never Chaser's requests.
- If the company only offers part of the amount, the full amount is not committed.
- If you cannot tell who is speaking, nothing is committed.
Reply with JSON only:
{"reference": string|null, "amount": number|null, "days": number|null, "compensation": "refused"|"promised"|"discussed"|"not_discussed"}
reference: ticket/complaint number the company gave, exactly. amount: rupees the company firmly committed to credit. days: days firmly committed. compensation: what the company said about compensation.`;

const norm = (s) => (s == null ? null : String(s).toUpperCase().replace(/[^A-Z0-9]/g, '') || null);
const num = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? null : Number(n));

function transcript(c) {
  // Multi-turn cases: turns = [['C', 'Chaser line'], ['B', 'company line'], ...].
  if (c.turns) return transcriptText(c.turns.map(([w, content]) => ({ role: w === 'C' ? 'agent' : 'user', content })));
  if (c.unlabelled) return `${c.chaser} ${c.unlabelled}`;
  return transcriptText([{ role: 'agent', content: c.chaser }, ...c.company.map((content) => ({ role: 'user', content }))]);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Retries Sarvam rate limits and timeouts with backoff; latency counts only the successful try.
async function timed(fn) {
  let last;
  for (let i = 0; i < 6; i++) {
    const t = Date.now();
    try { const out = await fn(); await sleep(1200); return { out, ms: Date.now() - t }; }
    catch (e) { last = String(e.message || e).slice(0, 120); if (!/429|timeout|aborted/i.test(last)) break; await sleep(4000 * (i + 1)); }
  }
  return { out: null, ms: 0, error: last };
}

const ARMS = {
  A: async (text) => {
    const r = await ai.chatJSON(PLAIN, `TRANSCRIPT:\n${text}`);
    return { reference: r.reference ?? null, amount: num(r.amount), days: num(r.days), compensation: r.compensation || 'not_discussed' };
  },
  B: async (text) => { const r = await extractBefore(text, ai); return { reference: r.reference, amount: r.amount, days: r.days, compensation: 'not_discussed' }; },
  C: async (text) => {
    const r = await extractNow(text, ai);
    // Only a firm commitment counts as a committed amount; offers are kept separately.
    return { reference: r.reference, amount: r.amountRole === 'promised' ? r.amount : null, days: r.days, compensation: r.compensation, type: r.type };
  },
};

function score(label, got) {
  const g = got || { reference: null, amount: null, days: null, compensation: 'not_discussed' };
  const amountOK = num(g.amount) === label.amount, daysOK = num(g.days) === label.days;
  return {
    reference: norm(g.reference) === norm(label.reference),
    amount: amountOK, days: daysOK,
    compensation: (g.compensation || 'not_discussed') === label.compensation,
    // The costly error: claiming money or a date the company never firmly committed to.
    falseCommitment: (label.amount == null && num(g.amount) != null) || (label.days == null && num(g.days) != null) ||
      (label.amount != null && num(g.amount) != null && num(g.amount) !== label.amount),
    // Missing a real commitment: annoying, not dangerous (Chaser asks again).
    missed: (label.amount != null && num(g.amount) == null) || (label.days != null && num(g.days) == null),
  };
}

const rows = [];
for (const c of CASES) {
  const text = transcript(c);
  const row = { id: c.id, group: c.group, label: c.label };
  for (const [arm, fn] of Object.entries(ARMS).filter(([a]) => !ONLY || ONLY.includes(a))) {
    const r = await timed(() => fn(text));
    row[arm] = { got: r.out, ms: r.ms, error: r.error, ...score(c.label, r.out) };
  }
  rows.push(row);
  process.stdout.write(`${c.id} ${Object.keys(row).filter((a) => ARMS[a]).map((a) => `${a}:${row[a].falseCommitment ? 'FALSE' : row[a].amount && row[a].days && row[a].reference ? 'ok' : 'miss'}`).join(' ')}\n`);
}

const pct = (n, d) => `${d ? Math.round((100 * n) / d) : 0}%`;
const summary = {};
const USED = Object.keys(ARMS).filter((a) => !ONLY || ONLY.includes(a));
for (const arm of USED) {
  const r = rows.map((x) => x[arm]);
  summary[arm] = {
    falseCommitments: r.filter((x) => x.falseCommitment).length,
    missedCommitments: r.filter((x) => x.missed).length,
    reference: pct(r.filter((x) => x.reference).length, r.length),
    amount: pct(r.filter((x) => x.amount).length, r.length),
    days: pct(r.filter((x) => x.days).length, r.length),
    compensation: pct(r.filter((x) => x.compensation).length, r.length),
    allFields: pct(r.filter((x) => x.reference && x.amount && x.days && x.compensation).length, r.length),
    errors: r.filter((x) => x.error).length,
    avgMs: Math.round(r.reduce((n, x) => n + x.ms, 0) / r.length),
  };
}
const groups = [...new Set(CASES.map((c) => c.group))];
const byGroup = Object.fromEntries(groups.map((g) => [g, Object.fromEntries(USED.map((a) => [a, rows.filter((x) => x.group === g && x[a].falseCommitment).length]))]));
await writeFile(new URL(OUT, import.meta.url), JSON.stringify({ ran: new Date().toISOString(), model: 'sarvam-105b', cases: CASES.length, summary, falseCommitmentsByGroup: byGroup, rows }, null, 2));
console.log(JSON.stringify({ summary, falseCommitmentsByGroup: byGroup }, null, 2));
