import { guessKind, RULES } from './rights.mjs';
// Builds a case from what the user said and what the bill says.
// Rule: any amount, account number or date in the case must appear in the bill text or the user's words.
// The model may only choose among values code found; it never invents one.

export function findAmounts(text) {
  const out = new Set();
  const re = /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:rupees|rupaye|rupay|रुपये|रुपए|₹)/gi;
  let m;
  while ((m = re.exec(text))) out.add(normAmount(m[1] || m[2]));
  return [...out].filter((a) => a > 0);
}

export function normAmount(s) { return Number(String(s).replace(/,/g, '')); }

export function findAccountIds(text) {
  const out = new Set();
  const re = /(?:account|a\/c|acct|consumer|customer|ca|service|connection|mobile|bill)\s*(?:no\.?|number|id|#)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-]{5,19})/gi;
  let m;
  while ((m = re.exec(text))) if (/\d/.test(m[1])) out.add(m[1].toUpperCase());
  return [...out];
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
// Dates written in the text, as YYYY-MM-DD. A date without a year gets the latest year that is not in the future.
export function findDates(text, today = new Date().toISOString().slice(0, 10)) {
  const out = new Set();
  const add = (y, m, d) => {
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return;
    if (!y) { y = Number(today.slice(0, 4)); if (`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` > today) y -= 1; }
    if (y < 100) y += 2000;
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const t = new Date(iso + 'T00:00:00Z');
    if (!Number.isNaN(t.getTime()) && t.getUTCDate() === d) out.add(iso);
  };
  const s = String(text || '');
  for (const m of s.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) add(+m[1], +m[2], +m[3]);
  for (const m of s.matchAll(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g)) add(+m[3], +m[2], +m[1]);
  for (const m of s.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:[\s\-,]+(\d{2,4}))?/gi)) add(m[3] ? +m[3] : 0, MONTHS[m[2].toLowerCase()], +m[1]);
  for (const m of s.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/gi)) add(m[3] ? +m[3] : 0, MONTHS[m[1].toLowerCase()], +m[2]);
  return [...out].sort();
}

export function mask(id) { return id && id.length > 4 ? '•'.repeat(Math.min(6, id.length - 4)) + id.slice(-4) : id; }

const SYSTEM = `You help an Indian consumer get money back: a wrong charge on a bill, a stuck refund, or a failed digital payment
(money debited but the UPI / IMPS / ATM / card / wallet transaction failed). You get what they said and the text of their bill or bank SMS.
Reply with JSON only:
{"biller": string|null, "problem": short plain English sentence, "ask": "refund"|"correction"|"waiver"|"reversal",
 "disputed_amount": number|null, "account_id": string|null, "txn_date": string|null,
 "payment_type": "upi_transfer"|"upi_merchant"|"imps"|"atm"|"card_transfer"|"card_merchant"|"wallet"|null,
 "missing": [short questions to ask the user, max 2], "kind": "wrong_charge"|"stuck_refund"|"failed_payment"|"other"}
Rules: disputed_amount MUST be one of AMOUNTS or null. account_id MUST be one of ACCOUNT_IDS or null. txn_date MUST be one of DATES or null.
For a failed payment, biller is the bank or app that holds the customer's money. Never guess a number or a date.
If the request is not about a bill, a charge, a refund or a failed payment, set kind to "other".`;

export async function buildCase({ said, billText, today }, ai) {
  const amounts = [...new Set([...findAmounts(said), ...findAmounts(billText || '')])];
  const ids = findAccountIds(billText || '');
  const dates = [...new Set([...findDates(said, today), ...findDates(billText || '', today)])];
  const r = await ai.chatJSON(SYSTEM,
    `USER SAID: ${said}\n\nAMOUNTS: ${JSON.stringify(amounts)}\nACCOUNT_IDS: ${JSON.stringify(ids)}\nDATES: ${JSON.stringify(dates)}\n\nBILL OR SMS TEXT:\n${(billText || '(none)').slice(0, 6000)}`);
  return checkCase(r, { amounts, ids, dates, text: `${said}\n${billText || ''}` });
}

// Enforces the rules on whatever the model returned.
export function checkCase(r, { amounts, ids, dates = [], text = '' }) {
  const amount = amounts.includes(Number(r.disputed_amount)) ? Number(r.disputed_amount) : null;
  // The model's choice if it is one code found; otherwise the bill's only account number, if there is exactly one.
  const picked = String(r.account_id || '').toUpperCase();
  const account = ids.includes(picked) ? picked : ids.length === 1 ? ids[0] : null;
  // Only a missing amount blocks the call. The model's other questions are shown as things to keep handy.
  const missing = amount == null ? ['How much were you overcharged, or how much refund is pending?'] : [];
  const checks = (Array.isArray(r.missing) ? r.missing : []).slice(0, 2).map((q) => String(q).slice(0, 160));
  const kind = ['wrong_charge', 'stuck_refund', 'failed_payment'].includes(r.kind) ? r.kind : 'other';
  // For a failed payment: the date must be one code found; the payment type comes from the words if code can tell.
  const txnDate = kind === 'failed_payment' && dates.includes(r.txn_date) ? r.txn_date : null;
  const paymentType = kind === 'failed_payment' ? (guessKind(text) || (RULES[r.payment_type] ? r.payment_type : null)) : null;
  if (kind === 'failed_payment' && !txnDate) checks.unshift('On what date was the money debited?');
  return {
    kind, txnDate, paymentType,
    biller: r.biller ? String(r.biller).slice(0, 80) : null,
    problem: String(r.problem || '').slice(0, 300),
    ask: kind === 'failed_payment' ? 'reversal' : ['refund', 'correction', 'waiver'].includes(r.ask) ? r.ask : 'refund',
    amount, account, missing, checks,
  };
}

// The plan read back to the user. Numbers are put in by code.
export function planText(c, phoneLabel) {
  const amt = c.amount != null ? `₹${c.amount.toLocaleString('en-IN')}` : 'the amount';
  const who = c.biller || 'the company';
  const what = String(c.problem || 'there is a problem with your bill').trim().replace(/\.+$/, '');
  // Lower-case the first letter unless it starts a name or acronym (e.g. "UPI", "Sunrise").
  const clause = /^[A-Z][a-z]/.test(what) && /^(the|this|my|a|an|money|there|our|your|i|we|it|they|an?)\b/i.test(what) ? what.charAt(0).toLowerCase() + what.slice(1) : what;
  const owed = c.rights?.compensation ? ` I'll also ask for ₹${c.rights.compensation.toLocaleString('en-IN')} compensation: ${c.rights.daysLate} day${c.rights.daysLate > 1 ? 's' : ''} past the RBI deadline at ₹100 a day.` : '';
  return `I'll call ${who} customer care${phoneLabel ? ' on ' + phoneLabel : ''}, explain that ${clause}, and ask for a ${c.ask} of ${amt}.${owed} ` +
    `I won't share any OTP or password, and I won't agree to pay anything. I'll note the reference number and follow up in 3 days. Shall I go ahead?`;
}

// Facts the voice agent is allowed to say on the call.
export function callVariables(c, userName) {
  return {
    customer_name: userName || 'the customer',
    biller: c.biller || '',
    account_last4: c.account ? c.account.slice(-4) : '',
    problem: c.problem,
    ask: c.ask,
    amount: c.amount != null ? String(c.amount) : '',
    compensation: c.rights?.compensation ? String(c.rights.compensation) : '0',
    rule: c.rights?.compensation ? c.rights.rule : '',
  };
}
