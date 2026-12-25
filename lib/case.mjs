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

export function mask(id) { return id && id.length > 4 ? '•'.repeat(Math.min(6, id.length - 4)) + id.slice(-4) : id; }

const SYSTEM = `You help an Indian consumer dispute a wrong charge or a stuck refund.
You get what they said and the text of their bill. Reply with JSON only:
{"biller": string|null, "problem": short plain English sentence, "ask": "refund"|"correction"|"waiver",
 "disputed_amount": number|null, "account_id": string|null, "missing": [short questions to ask the user, max 2],
 "kind": "wrong_charge"|"stuck_refund"|"other"}
Rules: disputed_amount MUST be one of AMOUNTS or null. account_id MUST be one of ACCOUNT_IDS or null.
Never guess a number. If the request is not about a bill, charge or refund, set kind to "other".`;

export async function buildCase({ said, billText }, ai) {
  const amounts = [...new Set([...findAmounts(said), ...findAmounts(billText || '')])];
  const ids = findAccountIds(billText || '');
  const r = await ai.chatJSON(SYSTEM,
    `USER SAID: ${said}\n\nAMOUNTS: ${JSON.stringify(amounts)}\nACCOUNT_IDS: ${JSON.stringify(ids)}\n\nBILL TEXT:\n${(billText || '(none)').slice(0, 6000)}`);
  return checkCase(r, { amounts, ids });
}

// Enforces the rules on whatever the model returned.
export function checkCase(r, { amounts, ids }) {
  const amount = amounts.includes(Number(r.disputed_amount)) ? Number(r.disputed_amount) : null;
  // The model's choice if it is one code found; otherwise the bill's only account number, if there is exactly one.
  const picked = String(r.account_id || '').toUpperCase();
  const account = ids.includes(picked) ? picked : ids.length === 1 ? ids[0] : null;
  // Only a missing amount blocks the call. The model's other questions are shown as things to keep handy.
  const missing = amount == null ? ['How much were you overcharged, or how much refund is pending?'] : [];
  const checks = (Array.isArray(r.missing) ? r.missing : []).slice(0, 2).map((q) => String(q).slice(0, 160));
  return {
    kind: ['wrong_charge', 'stuck_refund'].includes(r.kind) ? r.kind : 'other',
    biller: r.biller ? String(r.biller).slice(0, 80) : null,
    problem: String(r.problem || '').slice(0, 300),
    ask: ['refund', 'correction', 'waiver'].includes(r.ask) ? r.ask : 'refund',
    amount, account, missing, checks,
  };
}

// The plan read back to the user. Numbers are put in by code.
export function planText(c, phoneLabel) {
  const amt = c.amount != null ? `₹${c.amount.toLocaleString('en-IN')}` : 'the amount';
  const who = c.biller || 'the company';
  const what = String(c.problem || 'there is a problem with your bill').trim().replace(/\.+$/, '');
  const clause = /^(the|this|my|a|an)\b/i.test(what) ? what.charAt(0).toLowerCase() + what.slice(1) : what;
  return `I'll call ${who} customer care${phoneLabel ? ' on ' + phoneLabel : ''}, explain that ${clause}, and ask for a ${c.ask} of ${amt}. ` +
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
  };
}
