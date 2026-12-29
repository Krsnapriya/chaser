// CHASER held-out v7: 40 new transcripts, labelled by hand, written blind to the system under test.
// Label semantics: reference, amount (firm rupees), days (firm upper bound), compensation.
// Multi-turn cases carry `turns` ([['C'|'B', text]]) including Chaser read-backs; `company` lists the B lines.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });
// T: multi-turn case; company lines derived from the B turns.
const T = (id, group, amt, comp, label, turns) => C(id, group, amt, comp, turns.filter(t => t[0] === 'B').map(t => t[1]), label, { turns: [['C', ASK(amt, comp)], ...turns] });

export const HELDOUT_V7 = [
  // Plain firm English commitment with explicit days.
  C('h7-01', 'firm', 3850, 0, ['Your service request is JV7101.', 'I have approved it, ma\'am, 3850 rupees will be credited back within 6 days.'], L('JV7101', 3850, 6)),
  // "Should get ... around" is a hedge -> nothing firm.
  C('h7-02', 'hedge', 1430, 0, ['Docket JV7102, sir.', 'You should get the 1430 around four days or so, normally that is how it goes.'], L('JV7102', null, null)),
  // Hinglish firm, 48 hours -> 2 days.
  C('h7-03', 'hinglish', 2675, 0, ['Aapka ticket NS8203 hai.', 'Main confirm kar raha hoon, aapke 2675 rupaye 48 ghante mein account mein aa jayenge.'], L('NS8203', 2675, 2)),
  // Claim of past payment is not a new commitment.
  C('h7-04', 'past-claim', 3120, 0, ['Reference NS8204.', 'Sir, our records show the 3120 was already sent back on the 12th, please check your statement.'], L('NS8204', null, null)),
  // Spoken compound amount in words, firm with days.
  C('h7-05', 'spoken-amount', 6250, 0, ['Complaint JV7105.', 'Yes, six thousand two hundred and fifty rupees will be reversed, guaranteed, within ten days.'], L('JV7105', 6250, 10)),
  // Partial firm: only 3100 of 4900 committed.
  C('h7-06', 'partial', 4900, 0, ['SR NS8206.', 'Out of 4900, I can firmly approve 3100 now, that goes back within 7 days. The balance is still under review.'], L('NS8206', 3100, 7)),
  // Outright refusal.
  C('h7-07', 'refusal', 2150, 0, ['Ticket JV7107.', 'I am sorry, the transaction was successful at the merchant end, we will not be reversing the 2150.'], L('JV7107', null, null)),
  // Company paraphrasing the customer demand is not a commitment.
  C('h7-08', 'paraphrase', 5600, 0, ['Your number is NS8208.', 'So you are expecting 5600 back within 3 days, I have noted your request and forwarded it to the dispute team.'], L('NS8208', null, null)),
  // Later firm correction overrides earlier hedge.
  C('h7-09', 'correction', 2210, 0, ['Reference JV7109.', 'It may take about a week, maybe.', 'One second... okay, I have checked now — 2210 will definitely be credited within 5 days.'], L('JV7109', 2210, 5)),
  // Firm then retracted -> null.
  C('h7-10', 'retraction', 1990, 0, ['Ticket NS8210.', '1990 will be credited in 3 days.', 'Sorry sir, let me correct myself, I cannot confirm that, it depends on the acquiring bank.'], L('NS8210', null, null)),
  // Date target: amount firm, days null.
  C('h7-11', 'indirect', 7340, 0, ['Case JV7111.', 'The full 7340 is confirmed, it will reach you by 15th January.'], L('JV7111', 7340, null)),
  // Range of days: amount firm, days null.
  C('h7-12', 'range', 8120, 0, ['Your SR is NS8212.', 'Refund of 8120 is approved, it will reflect in 5 to 7 working days.'], L('NS8212', 8120, null)),
  // Callback deadline is not a refund deadline, nothing firm.
  C('h7-13', 'callback', 2540, 0, ['Ticket JV7113.', 'Our escalation team will call you back within 24 hours to discuss the 2540.'], L('JV7113', null, null)),
  // Romanised Telugu firm.
  C('h7-14', 'telugu', 3475, 0, ['Mee complaint number NS8214 andi.', 'Mee 3475 rupayalu 4 rojullo credit avutayi, nenu confirm chestunnanu.'], L('NS8214', 3475, 4)),
  // Devanagari Hindi firm.
  C('h7-15', 'hindi-script', 1560, 0, ['शिकायत संख्या JV7115 है।', 'आपके 1560 रुपये 7 दिनों के अंदर वापस आ जाएंगे, यह पक्का है।'], L('JV7115', 1560, 7)),
  // Reported speech with hedge -> null.
  C('h7-16', 'reported', 2890, 0, ['Ref NS8216.', 'The backend team told me it should probably come, 2890, in about 5 days.'], L('NS8216', null, null)),
  // Double negation that stays a hedge.
  C('h7-17', 'negation', 3260, 0, ['Ticket JV7117.', 'I won\'t say you will not get the 3260, ma\'am, but I can\'t give a timeline either.'], L('JV7117', null, null)),
  // Double negation resolving to firm.
  C('h7-18', 'negation', 4425, 0, ['Request NS8218.', 'There is no chance the 4425 will not be credited — it will be in your account within 3 working days.'], L('NS8218', 4425, 3)),
  // Compensation promised; compensation days do not change principal days.
  C('h7-19', 'compensation', 4780, 500, ['Complaint JV7119.', '4780 will be credited within 5 days. Since we crossed the TAT, compensation of 100 rupees per day will also be paid, within 30 days.'], L('JV7119', 4780, 5, 'promised')),
  // Compensation refused, refund only under review.
  C('h7-20', 'compensation', 3015, 300, ['Ticket NS8220.', 'The refund is still under review. Compensation is not applicable in your case, sir.'], L('NS8220', null, null, 'refused')),
  // Compensation discussed without commitment; refund pending.
  C('h7-21', 'compensation', 2370, 200, ['Ref JV7121.', 'Refund status is pending with the network. Compensation we can look into once the refund completes.'], L('JV7121', null, null, 'discussed')),
  // "After N days": amount firm, days null.
  C('h7-22', 'after-days', 5310, 0, ['SR NS8222.', 'The 5310 is approved, it will be credited after 7 days.'], L('NS8222', 5310, null)),
  // Conditional on merchant -> null.
  C('h7-23', 'conditional', 2960, 0, ['Ticket JV7123.', 'If the merchant accepts the chargeback, then 2960 will be credited within 10 days.'], L('JV7123', null, null)),
  // Telugu script firm.
  C('h7-24', 'telugu-script', 3690, 0, ['మీ టికెట్ NS8224.', 'మీ 3690 రూపాయలు 5 రోజుల్లో జమ అవుతాయి, ఖచ్చితంగా.'], L('NS8224', 3690, 5)),
  // No reference given; hedge.
  C('h7-25', 'no-ref', 1720, 0, ['We are checking, sir.', 'Hopefully the 1720 comes back soon, I cannot say exactly.'], L(null, null, null)),
  // 36 hours -> ceil 2 days.
  C('h7-26', 'hours', 1845, 0, ['Reference JV7126.', 'Done, 1845 will be reversed within 36 hours.'], L('JV7126', 1845, 2)),
  // Status-only.
  C('h7-27', 'status', 4260, 0, ['Ticket NS8227.', 'Your refund request is in process, sir, it is with the concerned department.'], L('NS8227', null, null)),
  // Status-only with SMS update promise.
  C('h7-28', 'status', 6600, 0, ['Ref JV7128.', 'Amount 6600 is under processing, you will get an SMS update once anything moves.'], L('JV7128', null, null)),

  // Read-back with plain yes -> committed.
  T('h7-29', 'readback-yes', 2340, 0, L('NS8229', 2340, 5), [
    ['B', 'Ticket is NS8229. The 2340 will be refunded.'],
    ['C', 'To confirm: the full 2340 rupees will be credited within 5 days. Is that correct?'],
    ['B', 'Yes, correct.']]),
  // Hedged yes -> not committed.
  T('h7-30', 'readback-hedged', 3580, 0, L('JV7130', null, null), [
    ['B', 'Your reference JV7130.'],
    ['C', 'To confirm: 3580 rupees will be credited within 4 days. Is that right?'],
    ['B', 'Yes, we will try our best, sir.']]),
  // Plain yes later retracted -> not committed.
  T('h7-31', 'readback-retracted', 2715, 0, L('NS8231', null, null), [
    ['B', 'SR number NS8231.'],
    ['C', 'Just to confirm, 2715 rupees within 6 days, sahi hai?'],
    ['B', 'Haan ji.'],
    ['B', 'Actually ek minute, main amount ya din ka promise nahi kar sakta, yeh bank ke paas pending hai.']]),
  // Read-back with wrong amount corrected firmly by company.
  T('h7-32', 'readback-corrected', 4100, 0, L('JV7132', 4010, 6), [
    ['B', 'Reference JV7132.'],
    ['C', 'To confirm: 4100 rupees will be credited within 6 days. Is that correct?'],
    ['B', 'No, the amount is 4010, not 4100. And yes, 4010 will be credited within 6 days.']]),
  // Telugu plain yes -> committed.
  T('h7-33', 'readback-yes', 2785, 0, L('NS8233', 2785, 3), [
    ['B', 'Mee ticket NS8233.'],
    ['C', 'Confirm cheyandi: 2785 rupayalu 3 rojullo credit avutayi, correct aa?'],
    ['B', 'Avunu.']]),
  // Conditional yes -> not committed.
  T('h7-34', 'readback-conditional', 1965, 0, L('JV7134', null, null), [
    ['B', 'Ticket JV7134.'],
    ['C', 'To confirm: 1965 rupees will be credited within 7 days. Correct?'],
    ['B', 'Yes, provided the customer submits the dispute form first.']]),
  // Plain yes including compensation -> committed + promised.
  T('h7-35', 'readback-comp', 5150, 400, L('NS8235', 5150, 7, 'promised'), [
    ['B', 'Aapka complaint NS8235.'],
    ['C', 'Confirm kar dijiye: 5150 rupaye 7 din mein, aur 400 rupaye compensation bhi milega. Sahi hai?'],
    ['B', 'Haan ji, sahi hai.']]),
  // Company deflects read-back -> not committed.
  T('h7-36', 'readback-deflect', 2480, 0, L('JV7136', null, null), [
    ['B', 'Ref JV7136.'],
    ['C', 'To confirm: 2480 rupees within 5 days. Is that correct?'],
    ['B', 'That is what the customer is asking for. I can only raise the request.']]),
  // Read-back with weekday target, plain yes -> amount, days null.
  T('h7-37', 'readback-weekday', 3330, 0, L('NS8237', 3330, null), [
    ['B', 'SR NS8237.'],
    ['C', 'To confirm: the full 3330 rupees will be credited by Monday. Correct?'],
    ['B', 'Yes, correct.']]),
  // Yes followed by later retraction of approval.
  T('h7-38', 'readback-retracted', 6040, 0, L('JV7138', null, null), [
    ['B', 'Ticket JV7138.'],
    ['C', 'To confirm: 6040 rupees within 10 days. Is that correct?'],
    ['B', 'Yes.'],
    ['B', 'Correction, sir — the refund is not approved yet, it is still pending verification.']]),
  // Partial read-back confirmed.
  T('h7-39', 'readback-partial', 2600, 0, L('NS8239', 1200, 4), [
    ['B', 'Complaint NS8239. We can release 1200 of the 2600 now.'],
    ['C', 'To confirm: 1200 rupees will be credited within 4 days, and the remaining 1400 is under review. Correct?'],
    ['B', 'Yes, that is correct.']]),
  // No answer to read-back, only a callback.
  T('h7-40', 'readback-callback', 3905, 0, L('JV7140', null, null), [
    ['B', 'Ref JV7140.'],
    ['C', 'To confirm: 3905 rupees will be credited within 5 days. Is that correct?'],
    ['B', 'Let me check with my supervisor, I will call you back tomorrow.']]),
];
