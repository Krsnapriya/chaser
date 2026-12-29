// What the company promised on the call, taken from the call transcript.
// The model reads the transcript; code keeps only what is really in it: the reference, the amount
// and the quoted words must all appear in the transcript, or they are dropped.
// Each promise is sealed with a hash that covers the transcript and the previous promise, so a
// later change to either can be detected (tamper-evident, not tamper-proof).
import { createHash } from 'node:crypto';
import { companyStatements, companyTurns, spoken, moneyWords, deadlineIn, COMMITMENT_TYPES } from './statements.mjs';

const sha = (s) => createHash('sha256').update(s).digest('hex');

// Sarvam sends the transcript as a list of turns; accept the usual shapes, or plain text.
export function transcriptText(raw) {
  if (!raw) return '';
  // Sarvam sends interaction_transcript as a JSON string of {role, en_text, indic_text} turns.
  if (typeof raw === 'string' && /^\s*[\[{]/.test(raw)) { try { return transcriptText(JSON.parse(raw)); } catch {} }
  if (typeof raw === 'string') return raw.slice(0, 20000);
  const turns = Array.isArray(raw) ? raw : raw.turns || raw.messages || raw.transcript || [];
  if (!Array.isArray(turns)) return '';
  return turns.map((t) => {
    if (typeof t === 'string') return t;
    const who = String(t.role || t.speaker || t.from || '').toLowerCase();
    // Sarvam's real role names are not yet confirmed: anything that is not the agent is the company side.
    const label = /agent|bot|assistant|ai|chaser/.test(who) ? 'Chaser' : 'Company';
    const said = t.en_text ?? t.content ?? t.text ?? t.message ?? t.utterance ?? t.indic_text ?? '';
    return `${label}: ${String(said).replace(/[\r\n]+/g, ' ').trim()}`;
  }).filter(Boolean).join('\n').slice(0, 20000);
}

const words = (s) => String(s || '').toLowerCase().replace(/[“”"'`]/g, '').replace(/[.,!?]+$/, '').replace(/\s+/g, ' ').trim();
const alnum = (s) => spoken(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
// What the company said (not Chaser). An unlabelled transcript gives nothing: speakers unknown.
export function companyLines(text) {
  const t = companyTurns(text);
  return t ? t.map((x) => x.text).join('\n') : '';
}

const SYSTEM = `You read a phone call between Chaser (an AI calling for a customer) and a company's customer care.
Reply with JSON only:
{"reference": string|null, "amount": number|null, "days": number|null, "quote": string|null, "firm": boolean, "outcome": "registered"|"refused"|"call_back"|"unclear"}
reference: the complaint/reference/ticket number the COMPANY gave, exactly as written in the transcript.
amount: the rupee amount the company firmly committed to refund or credit, only if they said it.
days: in how many days they firmly promised it, only if they said so.
quote: the company's own sentence with that commitment, copied word for word from the transcript.
If they only said they would try, that it usually takes some days, that it depends on something, or refused, still copy that sentence as quote.
firm: true only if, by the END of the call, the company plainly committed to credit that amount (not a hedge, a condition, a status update, a claim it was already paid, or something later taken back).
Never invent anything. Use null when it was not said.`;

const EMPTY = { reference: null, amount: null, amountRole: null, days: null, deadline: { kind: 'unknown' }, dayType: 'unspecified', quote: null, type: 'unverifiable', outcome: 'unclear', compensation: 'not_discussed', refusedAmounts: [], offeredAmounts: [], creditedClaims: [], statements: [], speakers: 'unknown' };

// The model suggests; code decides. Every field is checked against the company's own typed
// statements: the quote must be one of their sentences, its type comes from code, and an amount
// or a number of days counts only if it sits in that same sentence in a committing role.
export function checkPromise(r, text) {
  const p = withConfirmations(checkTyped(r, text), r, text);
  return { ...p, referenceStatus: p.reference ? 'heard_unverified' : 'missing' };
}

function checkTyped(r, text) {
  const st = companyStatements(text);
  if (!st) return { ...EMPTY, note: 'speakers not labelled: Chaser cannot tell who said what, so it records nothing as promised' };
  const theirs = st.map((x) => x.text).join('\n');
  // A reference read aloud ("double four seven one") is stored as written digits ("4471").
  const ref = r.reference && alnum(r.reference).length >= 3 && st.some(x => /\b(reference|ticket|complaint|ref|number|id)\b/i.test(x.text) && alnum(x.text).includes(alnum(r.reference)) && !new RegExp(alnum(r.reference) + '[0-9]').test(alnum(x.text)))
    ? (/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple)\b/i.test(r.reference) ? alnum(r.reference) : String(r.reference).trim()).slice(0, 40) : null;
  // The quote must be (part of) one company sentence, at least 6 words.
  let hit = r.quote && words(r.quote).split(' ').length >= 6 ? st.find((x) => words(x.text).includes(words(r.quote)) || words(r.quote).includes(words(x.text)) && words(x.text).split(' ').length >= 6) : null;
  // If the model's quote is unusable or about compensation, code picks the company's last
  // committing sentence about the money itself.
  if (!hit || hit.mentionsCompensation) hit = [...st].reverse().find((x) => COMMITMENT_TYPES.includes(x.type) && !x.mentionsCompensation) || hit || null;
  // A later turn that takes it back, hedges it or refuses it cancels the earlier commitment
  // ("Okay, 1430 in 3 days." … "Actually, I take that back, I cannot commit."). Only statements
  // about the money count; a compensation refusal does not cancel the refund promise.
  const WITHDRAW = ['retraction', 'contradiction', 'refusal', 'conditional', 'tentative'];
  const withdrawnBy = hit && COMMITMENT_TYPES.includes(hit.type)
    ? st.find((x) => x.turn > hit.turn && WITHDRAW.includes(x.type) && !x.mentionsCompensation && !st.some((y) => y.turn > x.turn && COMMITMENT_TYPES.includes(y.type) && !y.mentionsCompensation))
    : null;
  const committing = hit && COMMITMENT_TYPES.includes(hit.type) && !withdrawnBy;
  const want = Number(r.amount);
  const inQuote = hit ? hit.amounts.filter((a) => ['promised', 'offered'].includes(a.role)) : [];
  let amt = committing && !hit.mentionsCompensation ? (inQuote.find((a) => a.value === want) || (inQuote.length === 1 ? inQuote[0] : null)) : null;
  // "Please allow another 3 days" keeps the amount an earlier sentence of the same call committed.
  if (!amt && hit?.type === 'superseding') {
    const before = st.filter((x) => x.turn < hit.turn && x.type === 'explicit' && !x.mentionsCompensation).at(-1);
    const a = before?.amounts.filter((y) => y.role === 'promised');
    if (a?.length === 1) amt = a[0];
  }
  const compDays = st.filter((x) => x.mentionsCompensation && COMMITMENT_TYPES.includes(x.type)).map((x) => x.days).find((d) => d) ?? null;
  const comp = st.filter((x) => x.mentionsCompensation);
  return {
    reference: ref,
    type: withdrawnBy ? 'withdrawn' : hit ? hit.type : 'unverifiable',
    quote: hit ? hit.text.slice(0, 400) : null,
    quoteTurn: hit ? hit.turn : null,
    amount: amt ? amt.value : null,
    amountRole: amt ? amt.role : null,
    days: committing && !hit.mentionsCompensation ? hit.days : null,
    // The WHEN, typed: a firm amount with a range or a weekday keeps the amount and marks the date unresolved.
    deadline: committing && !hit.mentionsCompensation ? hit.deadline : { kind: 'unknown' },
    compensationDays: compDays,
    dayType: committing ? hit.dayType : 'unspecified',
    // Said but not committed: kept as evidence, never as a promise.
    indicativeDays: hit && !committing ? hit.days : null,
    refusedAmounts: st.flatMap((x) => x.amounts.filter((a) => a.role === 'refused').map((a) => a.value)),
    offeredAmounts: st.flatMap((x) => x.amounts.filter((a) => a.role === 'offered').map((a) => a.value)),
    creditedClaims: st.filter((x) => x.type === 'settlement').map((x) => x.text),
    compensation: !comp.length ? 'not_discussed' : comp.some((x) => x.type === 'refusal') ? 'refused' : comp.some((x) => COMMITMENT_TYPES.includes(x.type)) ? 'promised' : 'discussed',
    contradiction: st.find((x) => x.type === 'contradiction')?.text || null,
    withdrawn: withdrawnBy ? withdrawnBy.text.slice(0, 200) : null,
    statements: st.map(({ turn, type, text: t }) => ({ turn, type, text: t.slice(0, 200) })),
    speakers: 'labelled',
    outcome: ref ? 'registered' : st.some((x) => x.type === 'refusal') ? 'refused' : 'unclear',
  };
}

export async function extractPromise(text, ai) {
  if (!text.trim()) return { ...EMPTY };
  const r = await ai.chatJSON(SYSTEM, `TRANSCRIPT:\n${text}`);
  return checkPromise(r, text);
}

// Two ways a commitment the typed rules missed can still count, both narrow:
// 1. Read-back: Chaser read the terms back ("To confirm: the full 5000 rupees will be credited within
//    3 days. Is that correct?") and the company's NEXT line is a plain yes with no hedge, condition,
//    refusal or take-back, and nothing later withdraws it. The terms come from Chaser's sentence, the
//    agreement from theirs.
// 2. Two keys: the model says it is firm AND code finds no hedge, condition, status, refusal, reported
//    speech or take-back in that company sentence, and the amount sits in that sentence. Marked
//    "confirm" so the app asks you to check it.
const YES = /^\s*(yes|yeah|yep|correct|right|that'?s (right|correct)|confirmed|haan|haanji|ha ji|ji haan|jee|sahi hai|bilkul|avunu|avunandi|sari|ok(ay)?,? (that'?s|it is) (right|correct))\b/i;
const READBACK = /\b(to confirm|just to confirm|confirming|let me confirm|so you are saying|confirm kar|is that (right|correct)|sahi hai na|correct aa)\b/i;
const BLOCK = ['tentative', 'conditional', 'status', 'refusal', 'retraction', 'reported', 'contradiction', 'settlement'];
function withConfirmations(out, r, text) {
  if (out.speakers !== 'labelled' || (out.amount != null && out.days != null)) return out;
  const lines = String(text).split('\n').map((l) => ({ who: l.startsWith('Chaser: ') ? 'chaser' : l.startsWith('Company: ') ? 'company' : null, t: l.replace(/^(Chaser|Company): /, '') })).filter((x) => x.who);
  const st = companyStatements(text) || [];
  for (let i = lines.length - 2; i >= 0; i--) {
    const a = lines[i], b = lines[i + 1];
    if (a.who !== 'chaser' || b.who !== 'company' || !READBACK.test(a.t) || !YES.test(b.t)) continue;
    const reply = companyStatements(`Company: ${b.t}`) || [];
    if (reply.some((x) => BLOCK.includes(x.type))) break;
    const later = lines.slice(i + 2).filter((x) => x.who === 'company').map((x) => companyStatements(`Company: ${x.t}`)?.[0]).filter(Boolean);
    if (later.some((x) => BLOCK.includes(x.type) && !x.mentionsCompensation)) break;
    const said = moneyWords(spoken(a.t));
    const amt = [...said.matchAll(/(?<![\w-])(?:₹\s*|rs\.?\s*)(\d[\d,]*\d|\d)|(?<![\w-])(\d[\d,]*\d|\d)\s*(?:rupees|rs\b|inr)/gi)].map((m) => Number((m[1] || m[2]).replace(/,/g, ''))).filter((n) => n >= 50 && !/compensation|penalty/.test(said.slice(0, said.indexOf(String(n)))) );
    const dl = deadlineIn(said);
    return { ...out, amount: out.amount ?? (amt[0] || null), amountRole: out.amountRole ?? (amt[0] ? 'promised' : null), days: out.days ?? (dl.kind === 'within' ? dl.max : null),
      deadline: out.deadline?.kind !== 'unknown' ? out.deadline : dl, dayType: out.days ? out.dayType : dl.kind === 'within' ? (dl.working ? 'working' : 'calendar') : out.dayType,
      type: COMMITMENT_TYPES.includes(out.type) ? out.type : 'confirmed', quote: out.quote && COMMITMENT_TYPES.includes(out.type) ? out.quote : `${a.t} — "${b.t}"`, confirmedBy: b.t.slice(0, 120) };
  }
  if (out.amount == null && r?.firm === true && Number(r.amount) > 0 && !out.withdrawn) {
    const want = Number(r.amount);
    const hit = st.find((x) => !BLOCK.includes(x.type) && !x.mentionsCompensation && x.amounts.some((a) => a.value === want && !['refused', 'debited', 'requested', 'credited', 'compensation'].includes(a.role)));
    const after = hit && st.some((y) => y.turn > hit.turn && BLOCK.includes(y.type) && !y.mentionsCompensation);
    if (hit && !after) return { ...out, amount: want, amountRole: 'promised', days: out.days ?? hit.days, deadline: out.deadline?.kind !== 'unknown' ? out.deadline : hit.deadline,
      dayType: out.days ? out.dayType : hit.dayType, type: COMMITMENT_TYPES.includes(out.type) ? out.type : 'probable', quote: out.quote || hit.text.slice(0, 400), needsConfirm: true };
  }
  return out;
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

// What happened on the call in plain sentences, for the user (then translated and spoken).
const TYPE_WORDS = {
  explicit: 'They committed', superseding: 'They asked for more time', partial: 'They offered only part of it',
  tentative: 'They did not commit: they only said', conditional: 'They made it conditional', status: 'They gave only a status update',
  settlement: 'They said it was already paid (Chaser will check with you)', refusal: 'They refused', acknowledgement: 'They only noted the complaint',
  contradiction: 'They contradicted an earlier promise', unverifiable: 'Chaser could not verify any promise',
};
export function promiseText(p, c) {
  const who = c.biller || 'The company';
  const rs = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const parts = [p.reference ? `${who} registered your complaint. Reference ${p.reference}.` : `${who} did not give a reference number.`];
  if (p.quote) parts.push(`${TYPE_WORDS[p.type] || 'They said'}: "${p.quote}"`);
  if (p.amount && p.type !== 'tentative') parts.push(`${p.needsConfirm ? 'Amount to verify' : 'Amount committed'}: ${rs(p.amount)}.`);
  if (p.days) parts.push(`Promised within ${p.days} ${p.dayType === 'working' ? 'working ' : ''}day${p.days > 1 ? 's' : ''}.`);
  else if (p.deadline?.kind === 'range') parts.push(`They said ${p.deadline.min} to ${p.deadline.max} days: no firm date. Chaser checks back after ${p.deadline.max}.`);
  else if (p.deadline?.kind === 'date') parts.push(`They said "by ${p.deadline.text}": no number of days, so the date is not firm.`);
  else if (p.deadline?.kind === 'after') parts.push(`They said "after ${p.deadline.min} days": that is not a deadline.`);
  else if (p.amount) parts.push('No date was promised.');
  if (p.refusedAmounts?.length) parts.push(`Refused: ${p.refusedAmounts.map(rs).join(', ')}.`);
  if (p.compensation === 'refused') parts.push('They refused the RBI compensation; it stays open.');
  if (!p.reference) parts.push('Chaser will ask you before calling again.');
  return parts.join(' ');
}
