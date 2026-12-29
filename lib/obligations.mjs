// Obligation reconciliation. A case is a set of separate debts the company owes, each with what is
// owed, what was promised, what was received and what is still open. A reference number, a promise
// or the company saying "it's done" never closes a debt: only the user confirming the money arrived does.
import { owed, todayIST } from './rights.mjs';

const rs = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

// Separate clocks. The RBI deadline is fixed by the transaction date; company promises only add to the list.
export function clocks(c, today) {
  const promised = (c.promises || []).filter((p) => p.days && p.at).map((p) => ({
    made: p.at.slice(0, 10), due: p.needsConfirm ? null : p.dayType === 'working' ? addWorkingDays(todayIST(new Date(p.at)), p.days) : addDays(todayIST(new Date(p.at)), p.days),
    original: p.dayType === 'working' ? `${p.days} working days (Mon–Fri counted; bank holidays not known, so it may be later)` : null,
    dayType: p.dayType, type: p.type, quote: p.quote, reference: p.reference,
  }));
  // Settled = the day the last of the principal came back (only once all of it has).
  const pr = (c.receipts || []).filter((r) => r.part === 'principal').sort((a, b) => a.date.localeCompare(b.date));
  const settled = c.amount && pr.reduce((n, r) => n + r.amount, 0) >= c.amount ? pr.at(-1).date : null;
  return {
    transaction: c.rights?.txnDate || c.txnDate || null,
    rbiDeadline: c.rights?.deadline || null,
    promised,
    // A promise is missed when its date passed before the principal was confirmed.
    missed: promised.filter((p) => p.due && p.due < (settled || today)).length,
    settled,
  };
}

// The debts on a case, reconciled. `today` is YYYY-MM-DD.
export function reconcile(c, today) {
  const got = (part) => (c.receipts || []).filter((r) => r.part === part).reduce((n, r) => n + Number(r.amount || 0), 0);
  const clk = clocks(c, today);
  const last = (c.promises || []).at(-1) || null;
  const out = [];
  if (c.amount) {
    const received = got('principal');
    out.push({
      part: 'principal', label: 'Your money', owed: c.amount, received, open: Math.max(0, c.amount - received),
      promised: (c.promises || []).filter((p) => p.amount && p.amountRole === 'promised' && !p.needsConfirm).at(-1)?.amount ?? null,
      offered: (c.promises || []).flatMap((p) => p.offeredAmounts || []).at(-1) ?? null,
      refused: (c.promises || []).some((p) => (p.refusedAmounts || []).includes(c.amount)),
      companySaysPaid: (c.promises || []).some((p) => p.creditedClaims?.length),
    });
  }
  // Compensation exists only where the rule pays the account holder. It stops growing on the day
  // the principal is confirmed back, or the reversal date the user gives.
  if (c.rights && c.rights.payee === 'you' && c.rights.txnDate) {
    const until = clk.settled || (c.demo && c.rights.asOf) || today;
    const r = owed({ kind: c.rights.kind, txnDate: c.rights.txnDate, today: until });
    const due = r ? r.compensation : 0;
    const received = got('compensation');
    out.push({
      part: 'compensation', label: 'RBI compensation', owed: due, received, open: Math.max(0, due - received),
      frozen: !!clk.settled, asOf: until, daysLate: r?.daysLate ?? 0,
      stance: (c.promises || []).map((p) => p.compensation).filter((x) => x && x !== 'not_discussed').at(-1) || 'not_discussed',
    });
  }
  const open = out.reduce((n, o) => n + o.open, 0);
  return {
    obligations: out, open, clocks: clk,
    resolved: out.length > 0 && open === 0,
    lastPromise: last ? { type: last.type, quote: last.quote, at: last.at, reference: last.reference } : null,
  };
}

// What a follow-up call should say: only what is still open, quoting their earlier words.
export function followUpBrief(c, today) {
  const r = reconcile(c, today);
  const open = r.obligations.filter((o) => o.open > 0);
  const p = r.lastPromise;
  const bits = [];
  if (p?.quote) bits.push(`On ${p.at.slice(0, 10)} your colleague said: "${p.quote}"`);
  if (r.clocks.missed) bits.push(`That date has passed.`);
  if (r.clocks.rbiDeadline && r.clocks.rbiDeadline < today) bits.push(`The RBI reversal deadline was ${r.clocks.rbiDeadline}.`);
  const principalDone = !open.some((o) => o.part === 'principal') && r.obligations.some((o) => o.part === 'principal' && o.received > 0);
  if (principalDone) bits.push(`The ${rs(r.obligations.find((o) => o.part === 'principal').owed)} has now arrived; only the compensation is open.`);
  for (const o of open) {
    if (o.part === 'principal') bits.push(o.received ? `Only ${rs(o.received)} of ${rs(o.owed)} has arrived; ${rs(o.open)} is still due.` : `The ${rs(o.owed)} has not arrived.`);
    if (o.part === 'compensation') bits.push(`Compensation of ${rs(o.open)} is still due under RBI rules${o.frozen ? ` (${o.daysLate} days late, until the money came back)` : ''}.`);
  }
  return {
    open, text: bits.join(' '),
    principal: open.find((o) => o.part === 'principal')?.open || 0,
    compensation: open.find((o) => o.part === 'compensation')?.open || 0,
    questions: principalDone ? [
      'Will the RBI compensation be credited, or is it refused? If refused, under which rule?',
      'On what date will it be credited, and what is the reference?',
    ] : [
      'Is the refund approved, or only under review?',
      'Does that amount include the compensation, or only the original money?',
      'On what date will it actually be credited, and what is the transaction reference?',
    ],
  };
}

// Checks a "money received" report. Amounts must be numbers within what is owed.
export function receiptsFrom(body, c, today) {
  const r = reconcile(c, today);
  const date=body?.date || today;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>today||!Number.isFinite(Date.parse(date+'T00:00:00Z')))throw Object.assign(new Error('Invalid receipt date'),{status:400});
  if (date < (c.rights?.txnDate || c.txnDate || '0000-01-01') || new Date(date+'T00:00:00Z').toISOString().slice(0,10) !== date) throw Object.assign(new Error('Invalid receipt date'), {status:400});
  const out = [];
  for (const o of r.obligations) {
    // No amount given for your money = you said it all came back; compensation is never assumed.
    const given = body?.[o.part] ?? 0;
    const n = Math.round(Number(given));
    if (!Number.isFinite(n) || n < 0) throw Object.assign(new Error(`bad amount for ${o.part}`), { status: 400 });
    if (n > o.open) throw Object.assign(new Error(`${o.label}: ${rs(n)} is more than the ${rs(o.open)} still open`), { status: 400 });
    if (n > 0) out.push({ part: o.part, amount: n, date, how: 'you confirmed', at: new Date().toISOString() });
  }
  return out;
}

// Working days: skip Saturdays and Sundays. Bank holidays are not known here, so the date is a lower bound.
export function addWorkingDays(start, n) {
  const d = new Date(`${start}T00:00:00Z`);
  let left = n;
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) left--; }
  return d.toISOString().slice(0, 10);
}
