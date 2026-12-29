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

// kind → [label, days allowed after T, who the ₹100/day goes to]. Para 4.4: for a credit-push transfer
// that did not reach the beneficiary, the penalty is "paid to the beneficiary"; only the ATM row says
// "to the credit of the account holder". So Chaser claims compensation for you only where the rule says so.
export const RULES = {
  atm: ['ATM: money debited, cash not given', 5, 'you'],
  upi_transfer: ['UPI transfer: money debited, the other person not credited', 1, 'receiver'],
  imps: ['IMPS transfer: money debited, the other account not credited', 1, 'receiver'],
  card_transfer: ['Card-to-card transfer not credited', 1, 'receiver'],
  upi_merchant: ['UPI payment to a shop or app: money debited, payment not confirmed', 5, 'unclear'],
  card_merchant: ['Card payment (shop or online): money debited, payment not confirmed', 5, 'unclear'],
  wallet: ['Wallet (same provider): money debited, not credited or not confirmed', 1, 'unclear'],
};

const DAY = 86400000;
const dateOnly = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? null : t;
};
const iso = (t) => new Date(t).toISOString().slice(0, 10);

// Works out the deadline and the compensation due, as of `today` (YYYY-MM-DD), if the money
// has still not come back. Returns null if the kind or the dates are not usable.
export function owed({ kind, txnDate, today }) {
  const rule = RULES[kind];
  const t = dateOnly(txnDate), now = dateOnly(today);
  if (!rule || t === null || now === null || t > now) return null;
  const [label, allowed, payee] = rule;
  const deadline = t + allowed * DAY;
  const daysLate = Math.max(0, Math.round((now - deadline) / DAY));
  const short = label.split(':')[0];
  const due = daysLate * 100;
  return {
    kind, label, allowedDays: allowed, txnDate: iso(t), deadline: iso(deadline), daysLate, asOf: iso(now), payee,
    perDay: 100, penaltyDue: due,
    // Compensation Chaser asks for on your behalf: only where the rule pays the account holder.
    compensation: payee === 'you' ? due : 0,
    rule: `Under the ${SOURCE.name}, a failed ${short} must be reversed within T+${allowed} day${allowed > 1 ? 's' : ''}` +
      (payee === 'you' ? ', and the bank must credit the account holder ₹100 for every day of delay after that, without waiting for a complaint.'
        : `. The reversal is ${daysLate ? `${daysLate} day${daysLate > 1 ? 's' : ''} overdue` : 'not yet overdue'}.`),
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

// Today's date in India (the RBI's calendar day), as YYYY-MM-DD.
export const todayIST = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
