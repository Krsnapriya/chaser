import { reconcile } from './obligations.mjs';
import { todayIST } from './rights.mjs';
// Written complaint, next-step advice and the spoken "what's pending" briefing.
// All built from the case record by code; nothing here comes from a model.

const KINDS = [
  { kind: 'electricity', re: /electric|power|bijli|discom|vidyut|energy|transco|bescom|tsspdcl|apspdcl|msedcl|tata power|adani/i },
  { kind: 'telecom', re: /mobile|telecom|broadband|fiber|fibre|airtel|jio|vodafone|\bvi\b|bsnl|act fibernet|postpaid|prepaid|recharge/i },
  { kind: 'bank', re: /bank|card|upi|wallet|emi|loan|paytm|phonepe|gpay/i },
];

export function billerKind(c) {
  const text = `${c.biller || ''} ${c.problem || ''} ${c.said || ''}`;
  return (KINDS.find((k) => k.re.test(text)) || { kind: 'general' }).kind;
}

// Where to go if customer care doesn't fix it. Shown to the user only; Chaser never files these.
export function nextStep(c) {
  if (c.kind === 'failed_payment') {
    return 'First raise the complaint with the regulated entity. Check the applicable reversal/compensation rule shown above. If its response is unsatisfactory, or no response arrives within 30 days or the applicable longer response period, check eligibility under the RBI Integrated Ombudsman Scheme, 2026 at cms.rbi.org.in. Chaser drafts only; it does not file. Check the filing deadline and attach evidence.';
  }
  switch (billerKind(c)) {
    case 'electricity':
      return 'If it isn\'t fixed by the promised date, complain to your power company\'s Consumer Grievance Redressal Forum (CGRF). If the forum doesn\'t settle it, the State Electricity Ombudsman is next.';
    case 'telecom':
      return 'If it isn\'t fixed by the promised date, write to your operator\'s Appellate Authority (its details are on the operator\'s website), quoting your complaint number.';
    case 'bank':
      return 'First complain to the bank. If its response is unsatisfactory or the applicable response period has expired, check RBI Ombudsman eligibility at cms.rbi.org.in.';
    default:
      return 'If it isn\'t fixed by the promised date, call the National Consumer Helpline on 1915 or file at consumerhelpline.gov.in.';
  }
}

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export function letter(c, name = '') {
  const when = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const lines = [
    `Date: ${when}`,
    '',
    `To: Customer Care, ${c.biller || '[company name]'}`,
    `Subject: Request for ${c.ask} of ${c.amount != null ? rupees(c.amount) : '[amount]'}${c.account ? ` — account ending ${c.account.slice(-4)}` : ''}`,
    '',
    'Dear Sir/Madam,',
    '',
    `I am writing about my account${c.account ? ` ending ${c.account.slice(-4)}` : ''}. ${capital(c.problem || 'There is an error in my bill')}.`,
    `I request a ${c.ask} of ${c.amount != null ? rupees(c.amount) : '[amount]'} and a written confirmation once it is done.`,
  ];
  if (c.rights) {
    lines.push(`The transaction was on ${c.rights.txnDate}. ${c.rights.rule}`);
  }
  if (c.refs?.length) lines.push(`This was already raised by phone; my complaint reference number is ${c.refs.join(', ')}.`);
  const rec = reconcile(c, c.demo ? (c.rights?.asOf || todayIST()) : todayIST());
  if (c.promises?.length && rec.obligations.length) {
    lines.push('Still owed as of ' + (c.demo ? c.rights?.asOf || todayIST() : todayIST()) + ': ' + rec.obligations.map((o) => `${o.label.toLowerCase()} ${rupees(o.open)} of ${rupees(o.owed)}${o.part === 'compensation' && o.stance === 'refused' ? ' (refused on the call; the entitlement remains)' : ''}`).join('; ') + '.');
    if (rec.clocks.missed) lines.push(`${rec.clocks.missed} promised date${rec.clocks.missed > 1 ? 's have' : ' has'} passed without the money arriving.`);
  }
  const p = c.promises?.filter((x) => x.reference || x.quote).at(-1);
  if (p) lines.push(`On the call on ${p.at.slice(0, 10)}, your representative said${p.quote ? `: "${p.quote}"` : ` the complaint was registered as ${p.reference}`}. A sealed record of that call is kept (record ${p.hash.slice(0, 12)}).`);
  lines.push(c.kind === 'failed_payment' ? 'Attach the bank SMS or relevant transaction evidence before sending.' : 'Attach a copy of the bill before sending.', '', 'Please reply within 7 days.', '', 'Regards,', name || '[your name]');
  return lines.join('\n');
}

function capital(s) { s = String(s).trim().replace(/\.$/, ''); return s.charAt(0).toUpperCase() + s.slice(1); }

const OPEN = ['draft', 'approved', 'called', 'waiting', 'follow_up', 'escalated'];

// Short spoken summary of what's still open. today = 'YYYY-MM-DD'.
export function briefing(cases, today) {
  const open = cases.filter((c) => OPEN.includes(c.status));
  if (!open.length) return 'Nothing is pending. All your cases are closed.';
  const parts = open.map((c) => {
    const r = reconcile(c, c.demo ? (c.demoDate || c.rights?.asOf || today) : today);
    const what = `${c.biller || 'your bill'}, ${rupees(r.open)} still open${r.obligations.length ? ' (' + r.obligations.map(o=>o.label+' '+rupees(o.open)).join('; ')+')' : ''}`;
    if (c.status === 'follow_up') return `${what}: the promised date has passed. I'm ready to call again.`;
    if (c.status === 'waiting') return `${what}: waiting until ${c.due}${c.refs.length ? `, reference ${c.refs.at(-1)}` : ''}.`;
    if (c.status === 'called') return `${what}: the call is in progress.`;
    if (c.status === 'draft') return `${what}: waiting for your OK before I call.`;
    if (c.status === 'approved') return `${what}: allowed; the call is starting.`;
    return `${what}: escalated.`;
  });
  const due = open.filter((c) => c.status === 'follow_up' || (c.status === 'waiting' && c.due && c.due <= today)).length;
  return `${open.length} case${open.length > 1 ? 's are' : ' is'} open${due ? `, ${due} need${due > 1 ? '' : 's'} a follow-up today` : ''}. ` + parts.join(' ');
}
