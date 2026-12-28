// What the company promised on the call, taken from the call transcript.
// The model reads the transcript; code keeps only what is really in it: the reference, the amount
// and the quoted words must all appear in the transcript, or they are dropped.
// Each promise is sealed with a hash that covers the transcript and the previous promise, so a
// later change to either can be detected (tamper-evident, not tamper-proof).
import { createHash } from 'node:crypto';
import { findAmounts } from '../lib/case.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');

// Sarvam sends the transcript as a list of turns; accept the usual shapes, or plain text.
export function transcriptText(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') return raw.slice(0, 20000);
  const turns = Array.isArray(raw) ? raw : raw.turns || raw.messages || raw.transcript || [];
  if (!Array.isArray(turns)) return '';
  return turns.map((t) => {
    if (typeof t === 'string') return t;
    const who = String(t.role || t.speaker || t.from || '').toLowerCase();
    const label = /agent|bot|assistant|ai/.test(who) ? 'Chaser' : who ? 'Company' : '';
    const said = t.content ?? t.text ?? t.message ?? t.utterance ?? '';
    return `${label ? label + ': ' : ''}${String(said).trim()}`;
  }).filter(Boolean).join('\n').slice(0, 20000);
}

const words = (s) => String(s || '').toLowerCase().replace(/[“”"'`]/g, '').replace(/\s+/g, ' ').trim();
// Spoken digits ("four four seven one", "double four") become digits, so a reference read aloud still matches.
const DIGITS = { zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
const spoken = (s) => String(s || '').toLowerCase()
  .replace(/\b(double|triple) (zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (_, k, d) => DIGITS[d].repeat(k === 'double' ? 2 : 3))
  .replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (d) => DIGITS[d]);
const alnum = (s) => spoken(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
// What the company said (not Chaser): lines labelled "Company:", or everything if there are no labels.
export function companyLines(text) {
  const lines = String(text || '').split('\n');
  const labelled = lines.some((l) => /^(Chaser|Company): /.test(l));
  return labelled ? lines.filter((l) => l.startsWith('Company: ')).map((l) => l.slice(9)).join('\n') : String(text || '');
}

const SYSTEM = `You read a phone call between Chaser (an AI calling for a customer) and a company's customer care.
Reply with JSON only:
{"reference": string|null, "amount": number|null, "days": number|null, "quote": string|null, "outcome": "registered"|"refused"|"call_back"|"unclear"}
reference: the complaint/reference/ticket number the COMPANY gave, exactly as written in the transcript.
amount: the rupee amount the company agreed to refund or correct, only if they said it.
days: in how many days they promised it will be done, only if they said so.
quote: the company's own sentence with the promise, copied word for word from the transcript.
Never invent anything. Use null when it was not said.`;

// Keeps only the model's answers that the transcript supports.
export function checkPromise(r, text) {
  const theirs = companyLines(text);
  const flat = words(theirs), compact = alnum(theirs), all = alnum(text);
  // The reference may be read back by Chaser too, but the company must have said it.
  const ref = r.reference && alnum(r.reference).length >= 3 && compact.includes(alnum(r.reference)) ? String(r.reference).trim().slice(0, 40) : null;
  const said = new Set([...findAmounts(theirs), ...(spoken(theirs).match(/\b\d[\d,]{1,8}\b/g) || []).map((n) => Number(n.replace(/,/g, '')))]);
  const amount = Number(r.amount) > 0 && said.has(Number(r.amount)) ? Number(r.amount) : null;
  const quote = r.quote && words(r.quote).length >= 8 && flat.includes(words(r.quote)) ? String(r.quote).trim().slice(0, 400) : null;
  const d = Math.round(Number(r.days));
  // The number of days must be in the company's own promise.
  const days = quote && d >= 1 && d <= 60 && new RegExp(`\\b${d}\\b`).test(spoken(quote)) ? d : null;
  const outcome = ['registered', 'refused', 'call_back', 'unclear'].includes(r.outcome) ? r.outcome : 'unclear';
  void all;
  return { reference: ref, amount, days, quote, outcome: ref ? 'registered' : outcome };
}

export async function extractPromise(text, ai) {
  if (!text.trim()) return { reference: null, amount: null, days: null, quote: null, outcome: 'unclear' };
  const r = await ai.chatJSON(SYSTEM, `TRANSCRIPT:\n${text}`);
  return checkPromise(r, text);
}

// Seals a promise: its hash covers the promise, the transcript and the previous seal.
export function seal(promise, transcript, prevHash = '') {
  const transcriptHash = sha(transcript);
  const body = { ...promise, transcriptHash, prev: prevHash || null };
  return { ...body, hash: sha(JSON.stringify(body)) };
}

// Re-checks every seal in order. Returns the index of the first broken one, or -1 if all hold.
export function verifySeals(promises, transcripts) {
  let prev = '';
  for (let i = 0; i < promises.length; i++) {
    const { hash, ...body } = promises[i];
    if ((body.prev || '') !== prev || sha(JSON.stringify(body)) !== hash) return i;
    if (transcripts?.[i] != null && sha(transcripts[i]) !== body.transcriptHash) return i;
    prev = hash;
  }
  return -1;
}

// The promise in one plain sentence, for the user (then translated and spoken).
export function promiseText(p, c) {
  const who = c.biller || 'The company';
  if (!p.reference && p.outcome === 'refused') return `${who} refused on the call. Chaser can help you escalate.`;
  if (!p.reference) return `${who} did not give a reference number on the call. Chaser will ask you before calling again.`;
  return `${who} registered your complaint. Reference ${p.reference}.` +
    (p.amount ? ` They agreed to ₹${p.amount.toLocaleString('en-IN')}.` : '') +
    (p.days ? ` They promised it within ${p.days} day${p.days > 1 ? 's' : ''}.` : '') +
    (p.quote ? ` Their words: "${p.quote}"` : '');
}
