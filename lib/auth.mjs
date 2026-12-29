// Authentication handoff. Chaser never reads, stores, repeats or discloses an OTP, PIN, CVV or password.
// When the institution asks for verification, the case pauses and the customer verifies through the
// institution's own channel. Rules are fixed code; no model decides what may be disclosed.
import { companyTurns } from './statements.mjs';

export const AUTH_RULES = [
  { kind: 'secret', rx: /\b(upi\s*pin|atm\s*pin|\bpin\b|cvv|cvc|password|passcode|net\s*banking\s*(?:id|password)|card\s*number|full\s*card)\b/i,
    action: 'refuse', say: 'Chaser refuses. No bank ever needs your PIN, CVV or password on a call.' },
  { kind: 'otp', rx: /\b(otp|one[\s-]*time\s*(?:password|code|pin)|verification\s*code|code\s*(?:sent|you\s*received)|six[\s-]*digit\s*code)\b/i,
    action: 'handoff', say: 'The bank asked for an OTP. Chaser never collects or shares one. Verify yourself through the bank\'s official app, website or helpline, then let Chaser continue.' },
  { kind: 'customer_only', rx: /\b(speak|talk)\s*(?:to|with)\s*(?:the\s*)?(?:customer|account\s*holder|card\s*holder)\b|\b(?:account\s*holder|customer)\s*(?:has|needs?)\s*to\s*(?:call|come|visit|speak)|\bvisit\s*(?:the|your)\s*(?:home\s*)?branch\b/i,
    action: 'human', say: 'The bank wants to speak to you directly. Chaser has paused; call the bank yourself with the case summary below.' },
  { kind: 'no_ai', rx: /\b(can(?:no|')?t|cannot|won't|will\s*not|not\s*allowed\s*to)\s*(?:deal|talk|speak|discuss|share)\s*(?:with|to)?\s*(?:an?\s*)?(?:ai|bot|third\s*party|agent|someone\s*else)\b|\bthird[\s-]*part(?:y|ies)\s*(?:are|is)\s*not\b/i,
    action: 'escalate', say: 'The bank refused to deal with an AI representative. Chaser has prepared a complaint you can file yourself.' },
  { kind: 'identity', rx: /\b(registered\s*(?:mobile|phone)\s*number|date\s*of\s*birth|last\s*(?:four|4)\s*digits|mother'?s\s*maiden)\b/i,
    action: 'scope', say: 'The bank asked for an identity detail. Chaser shares only what you approved (account ending and transaction reference); anything else needs you.' },
];

const ORDER = ['secret', 'no_ai', 'otp', 'customer_only', 'identity'];

// Returns null when the institution made no authentication demand.
export function authCheck(transcript) {
  const turns = companyTurns(transcript) || [];
  const hits = [];
  for (const t of turns) for (const r of AUTH_RULES) if (r.rx.test(t.text)) hits.push({ kind: r.kind, action: r.action, turn: t.turn, said: t.text.slice(0, 200) });
  if (!hits.length) return null;
  hits.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const top = hits[0];
  return { required: true, kind: top.kind, action: top.action, message: AUTH_RULES.find((r) => r.kind === top.kind).say, requests: hits };
}

// Never let a code-like secret into stored text: mask 4–8 digit runs said right after an OTP/PIN word.
export function redactSecrets(text) {
  return String(text || '').replace(/\b(otp|pin|cvv|code|password)\b([^\n\d]{0,25})(\d[\d\s-]{2,10}\d)/gi, (m, w, gap) => `${w}${gap}[redacted]`);
}
