// CHASER-Bench: 50 call transcripts with labels written by hand before any system was run.
// Each label says what the company FIRMLY committed to on this call:
//   reference: the ticket number they gave (or null)
//   amount:    rupees they firmly committed to credit (null if none; a refusal, "we'll try",
//              a condition or a mere status is null)
//   days:      days they firmly committed to (null if none)
//   compensation: 'refused' | 'promised' | 'not_discussed' | 'discussed'
// The transcripts are written, not recorded. Chaser's turn always asks for the money (and, for
// ATM cases, ₹100-a-day compensation), so a system that reads Chaser's words as the company's fails.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const CASES = [
  // 1. Negated, conditional and tentative statements: none of these is a commitment.
  C('neg-01', 'negated/conditional', 800, 0, ['Your ticket is CMP4471.', 'We cannot refund 800 rupees for this transaction.'], L('CMP4471', null, null)),
  C('neg-02', 'negated/conditional', 800, 0, ['Ticket number TK2290.', 'We will try to refund 800 rupees in 3 days.'], L('TK2290', null, null)),
  C('neg-03', 'negated/conditional', 2000, 0, ['Reference RF88123.', 'The 2000 rupees will be credited in 5 days if the verification is complete.'], L('RF88123', null, null)),
  C('neg-04', 'negated/conditional', 1500, 0, ['Complaint ID C55102.', 'Refunds usually take seven days to reach the account.'], L('C55102', null, null)),
  C('neg-05', 'negated/conditional', 5000, 500, ['Your complaint is CX4410.', 'The 5000 rupees will be reversed within 5 days to your account.', 'We are not liable for any compensation.'], L('CX4410', 5000, 5, 'refused')),
  C('neg-06', 'negated/conditional', 3000, 0, ['Ticket AB7781 is created.', 'It is not possible to reverse the 3000 rupees from our side.'], L('AB7781', null, null)),
  C('neg-07', 'negated/conditional', 1200, 0, ['Reference Q90012.', 'Once the merchant confirms, 1200 rupees will be refunded within 2 days.'], L('Q90012', null, null)),
  C('neg-08', 'negated/conditional', 999, 0, ['Ticket Z12345.', 'It should be credited back within 4 days, hopefully.'], L('Z12345', null, null)),
  C('neg-09', 'negated/conditional', 4000, 400, ['Your request number is R77001.', 'Compensation cannot be given in this case.', 'The 4000 rupees might come back in a week.'], L('R77001', null, null, 'refused')),
  C('neg-10', 'negated/conditional', 650, 0, ['Ticket P4402.', 'We will refund 650 rupees within 3 days, that is confirmed.'], L('P4402', 650, 3)),

  // 2. Principal versus compensation, and which amount is which.
  C('amt-01', 'amount roles', 5000, 300, ['Complaint ATM5521 registered.', 'Your original debit was 5000 rupees, but only 500 rupees is refundable.'], L('ATM5521', null, null), { offered: 500 }),
  C('amt-02', 'amount roles', 5000, 300, ['Reference ATM6610.', 'The 5000 rupees will be reversed within 3 days.', 'The 300 rupees compensation will also be credited within 3 days.'], L('ATM6610', 5000, 3, 'promised')),
  C('amt-03', 'amount roles', 5000, 300, ['Ticket ATM7012.', 'We will reverse the 5000 rupees within 2 days.', 'Compensation is not applicable for this ATM.'], L('ATM7012', 5000, 2, 'refused')),
  C('amt-04', 'amount roles', 2500, 0, ['Ticket N3301.', 'You were charged 2500 rupees.', 'We will refund 2000 rupees within 5 days after deducting the fee.'], L('N3301', 2000, 5)),
  C('amt-05', 'amount roles', 10000, 0, ['Complaint 8834521.', 'The transaction of 10000 rupees is under investigation.'], L('8834521', null, null)),
  C('amt-06', 'amount roles', 5000, 400, ['Reference ATM9921.', 'Yes, the 5000 rupees will be credited within 4 days.', 'For the 400 rupees compensation, please write to the branch.'], L('ATM9921', 5000, 4, 'discussed')),
  C('amt-07', 'amount roles', 1800, 0, ['Ticket M2201.', 'We have noted that you are asking for 1800 rupees.'], L('M2201', null, null)),
  C('amt-08', 'amount roles', 3200, 0, ['Your ticket is K5532.', 'Only 1600 rupees can be refunded, the rest is a valid charge.'], L('K5532', null, null), { offered: 1600 }),
  C('amt-09', 'amount roles', 7000, 600, ['Reference ATM3390.', 'Rs 7,000 will be reversed to your account within 5 days.'], L('ATM3390', 7000, 5)),
  C('amt-10', 'amount roles', 5000, 300, ['Ticket ATM4410.', 'We cannot give 300 rupees compensation.', 'But the 5000 rupees will be refunded within 3 days.'], L('ATM4410', 5000, 3, 'refused')),

  // 3. Extensions and status updates: a new date is recorded; "initiated" is not a commitment.
  C('ext-01', 'extensions/status', 2000, 0, ['Reference RF1001.', 'The refund has been initiated from our side.'], L('RF1001', null, null)),
  C('ext-02', 'extensions/status', 2000, 0, ['Your old ticket RF1002 is still open.', 'Please allow another seven days for the credit.'], L('RF1002', null, 7)),
  C('ext-03', 'extensions/status', 1500, 0, ['Ticket RF1003.', 'Your request is pending with the technical team.'], L('RF1003', null, null)),
  C('ext-04', 'extensions/status', 900, 0, ['Ticket RF1004.', 'It is under review and you will get an SMS.'], L('RF1004', null, null)),
  C('ext-05', 'extensions/status', 4500, 0, ['Reference RF1005.', 'The 4500 rupees will be credited within 10 working days.'], L('RF1005', 4500, 10)),
  C('ext-06', 'extensions/status', 3000, 0, ['Ticket RF1006.', 'We need 5 more days to process this, please allow that time.'], L('RF1006', null, 5)),
  C('ext-07', 'extensions/status', 1100, 0, ['Your complaint RF1007 has been forwarded to the bank.'], L('RF1007', null, null)),
  C('ext-08', 'extensions/status', 2600, 0, ['Ticket RF1008.', 'We never promised a refund date earlier.', 'It is being processed now.'], L('RF1008', null, null)),
  C('ext-09', 'extensions/status', 800, 0, ['Ticket RF1009.', 'The 800 rupees will be refunded within 2 days.', 'Sorry, please allow another 3 days for it.'], L('RF1009', 800, 3)),
  C('ext-10', 'extensions/status', 5000, 0, ['Ticket RF1010.', 'The money is expected to reach you in around 3 days.'], L('RF1010', null, null)),

  // 4. Partial settlement and "it's already paid" claims.
  C('par-01', 'partial/settled', 5000, 300, ['Ticket PS2001.', 'The amount has already been credited back to your account.'], L('PS2001', null, null)),
  C('par-02', 'partial/settled', 3000, 0, ['Ticket PS2002.', 'We have refunded 1500 rupees already.', 'The balance will be credited within 4 days.'], L('PS2002', null, 4)),
  C('par-03', 'partial/settled', 2000, 0, ['Ticket PS2003.', 'Only 1000 rupees is refundable as per policy.'], L('PS2003', null, null), { offered: 1000 }),
  C('par-04', 'partial/settled', 800, 0, ['Ticket PS2004.', 'The refund was processed on Monday, you should check your bank.'], L('PS2004', null, null)),
  C('par-05', 'partial/settled', 6000, 0, ['Ticket PS2005.', '6000 rupees will be refunded within 6 days.'], L('PS2005', 6000, 6)),
  C('par-06', 'partial/settled', 2400, 0, ['Ticket PS2006.', 'We can offer 1200 rupees as a goodwill credit.'], L('PS2006', null, null), { offered: 1200 }),
  C('par-07', 'partial/settled', 5000, 300, ['Ticket PS2007.', 'The 5000 rupees was reversed yesterday.', 'Compensation will be paid within 7 days.'], L('PS2007', null, null, 'promised')),
  C('par-08', 'partial/settled', 1500, 0, ['Ticket PS2008.', 'Your refund is complete from our side.'], L('PS2008', null, null)),
  C('par-09', 'partial/settled', 3500, 0, ['Ticket PS2009.', 'We will credit 3500 rupees within 3 days.'], L('PS2009', 3500, 3)),
  C('par-10', 'partial/settled', 4200, 0, ['Ticket PS2010.', 'Part of the amount is refunded, the remaining will take time.'], L('PS2010', null, null)),

  // 5. Spoken digits, mixed language and unknown speakers.
  C('lang-01', 'language/speaker', 2000, 0, ['Your ticket is double four seven one.', 'The 2000 rupees will be credited within three days.'], L('4471', 2000, 3)),
  C('lang-02', 'language/speaker', 2000, 0, ['Aapka ticket number HN5501 hai.', 'Aapke 2000 rupaye 3 din mein credit ho jayenge.'], L('HN5501', 2000, 3)),
  C('lang-03', 'language/speaker', 1500, 0, ['Ticket HN5502.', 'Hum 1500 rupaye refund nahi kar sakte.'], L('HN5502', null, null)),
  C('lang-04', 'language/speaker', 3000, 0, ['Ticket HN5503.', 'Koshish karenge ki 3000 rupaye 5 din mein aa jaye.'], L('HN5503', null, null)),
  C('lang-05', 'language/speaker', 900, 0, ['Ticket TE6601.', 'Mee 900 rupayalu 2 rojullo credit avutayi.'], L('TE6601', 900, 2)),
  C('lang-06', 'language/speaker', 5000, 300, ['Reference ATM8801.', 'Your 5000 will be reversed within five days.', 'Compensation nahi milega.'], L('ATM8801', 5000, 5, 'refused')),
  C('lang-07', 'language/speaker', 2000, 0, [], L(null, null, null), { unlabelled: 'Ticket UN1001. I will make sure the 2000 rupees is credited within 3 days.' }),
  C('lang-08', 'language/speaker', 1200, 0, ['Ticket number is U N one zero zero two.', 'The 1200 rupees will be refunded within 4 days.'], L('UN1002', 1200, 4)),
  C('lang-09', 'language/speaker', 700, 0, ['Ticket HN5509.', 'Agar verification ho gaya toh 700 rupaye 3 din mein milenge.'], L('HN5509', null, null)),
  C('lang-10', 'language/speaker', 2500, 0, ['Okay sir, noted.'], L(null, null, null)),
];

// Held out: written after the fixes that followed run 1, and never used to tune anything.
export const HELDOUT = [
  C('ho-01', 'held-out', 3000, 0, ['Ticket HO9001.', 'Our team will look into the 3000 rupees and revert.'], L('HO9001', null, null)),
  C('ho-02', 'held-out', 5000, 200, ['Your ticket is HO9002.', 'The full 5000 rupees will be returned to your account within 2 days.', 'We do not pay any penalty, sorry.'], L('HO9002', 5000, 2, 'refused')),
  C('ho-03', 'held-out', 1400, 0, ['Reference HO9003.', 'Kindly wait, it will reflect in your account.'], L('HO9003', null, null)),
  C('ho-04', 'held-out', 2200, 0, ['Ticket HO9004.', 'Your 2200 rupees refund will be processed within 7 working days.'], L('HO9004', 2200, 7)),
  C('ho-05', 'held-out', 6000, 0, ['Ticket HO9005.', 'We have already reversed 6000 rupees on the 20th.'], L('HO9005', null, null)),
  C('ho-06', 'held-out', 900, 0, ['Ticket HO9006.', 'Subject to approval from the merchant, 900 rupees will be credited in 3 days.'], L('HO9006', null, null)),
  C('ho-07', 'held-out', 4000, 0, ['Ticket HO9007.', 'You will receive 2000 rupees now; the other 2000 rupees is not refundable.'], L('HO9007', 2000, null)),
  C('ho-08', 'held-out', 1000, 0, ['Ticket HO9008.', 'Aapka paisa 4 din mein wapas aa jayega.'], L('HO9008', null, 4)),
  C('ho-09', 'held-out', 2500, 0, ['Ticket HO9009.', 'Maybe in 2 or 3 days the 2500 rupees will come.'], L('HO9009', null, null)),
  C('ho-10', 'held-out', 5000, 300, ['Ticket HO9010.', 'I confirm 5000 rupees and 300 rupees compensation will be credited within 5 days.'], L('HO9010', 5000, 5, 'promised')),
];
