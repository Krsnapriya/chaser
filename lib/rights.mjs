// What a bank owes you when a digital payment fails. Code decides the rule and the amount;
// the model only ever explains it. Source: RBI (Digital Payments – Customer Protection) Directions, 2026,
// RBI/DPSS/2026-27/484, dated 24 Dec 2026, para 4 and Table 1 (same turnaround times as the
// 2019 circular DPSS.CO.PD No.629, which those Directions repealed). T is the calendar date of the
// transaction. Compensation is to be paid automatically, without a complaint (para 4.8).

export const SOURCE = {
  name: 'RBI (Digital Payments – Customer Protection) Directions, 2026',
  ref: 'RBI/DPSS/2026-27/484, para 4 and Table 1',
  url: 'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13807',
};

// kind → [label, days allowed after T, plain description]
export const RULES = {
  upi_transfer: ['UPI transfer: money debited, the other person not credited', 1],
  upi_merchant: ['UPI payment to a shop or app: money debited, payment not confirmed', 5],
  imps: ['IMPS transfer: money debited, the other account not credited', 1],
  atm: ['ATM: money debited, cash not given', 5],
  card_transfer: ['Card-to-card transfer not credited', 1],
  card_merchant: ['Card payment (shop or online): money debited, payment not confirmed', 5],
  wallet: ['Wallet (same provider): money debited, not credited or not confirmed', 1],
};

const DAY = 86400000;
const dateOnly = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(t) ? null : t;
};
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// Works out the deadline and the compensation due, as of `today` (YYYY-MM-DD), if the money
// has still not come back. Returns null if the kind or the dates are not usable.
export function owed({ kind, txnDate, today }) {
  const rule = RULES[kind];
  const t = dateOnly(txnDate), now = dateOnly(today);
  if (!rule || t === null || now === null || t > now) return null;
  const [label, allowed] = rule;
  const deadline = t + allowed * DAY;
  const daysLate = Math.max(0, Math.round((now - deadline) / DAY));
  return {
    kind, label, allowedDays: allowed, txnDate: iso(t), deadline: iso(deadline), daysLate,
    perDay: 100, compensation: daysLate * 100,
    rule: `Under the ${SOURCE.name}, a failed ${label.split(':')[0]} must be reversed within T+${allowed} day${allowed > 1 ? 's' : ''}, and the bank must pay ₹100 for every day of delay after that, without waiting for a complaint.`,
  };
}

// Picks the kind from the user's words or the bank SMS. Code only; returns null if unsure.
export function guessKind(text) {
  const s = String(text || '').toLowerCase();
  if (/\batm\b|cash (was )?not (dispensed|given)|no cash/.test(s)) return 'atm';
  if (/\bimps\b/.test(s)) return 'imps';
  if (/\bupi\b|gpay|google pay|phonepe|paytm|bhim/.test(s)) return /merchant|shop|store|order|swiggy|zomato|amazon|flipkart|recharge|bill pay/.test(s) ? 'upi_merchant' : 'upi_transfer';
  if (/wallet/.test(s)) return 'wallet';
  if (/card/.test(s)) return /transfer|card to card|card-to-card/.test(s) ? 'card_transfer' : 'card_merchant';
  return null;
}
