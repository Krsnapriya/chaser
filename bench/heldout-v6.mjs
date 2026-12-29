// CHASER held-out v6: 40 transcripts, labelled by hand, written blind to the system under test.
// Labels: reference, amount (firmly committed rupees or null), days (firm upper bound or null), compensation.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const HELDOUT_V6 = [
  // --- 20 cases with a firm amount ---
  // Plain English firm amount with an explicit "within N days".
  C('h6-01', 'firm', 2650, 0, ['Sir, your ticket is RB7101.', 'I have processed it now, 2650 rupees will be back on your card within 4 days.'], L('RB7101', 2650, 4)),
  // Hinglish spoken compound amount, firm, days in Hindi.
  C('h6-02', 'spoken-amount', 3240, 0, ['Ji, complaint number HQ5520 hai.', 'Aapke teen hazaar do sau chaalis rupaye 6 din ke andar pakka credit ho jayenge.'], L('HQ5520', 3240, 6)),
  // Range "2-3 days" is a deadline interval, not a firm bound; amount still firm.
  C('h6-03', 'range', 1475, 0, ['Reference RB7102.', 'The reversal of 1475 is approved and confirmed, it will reflect in 2-3 working days.'], L('RB7102', 1475, null)),
  // "48 hours" -> 2 days.
  C('h6-04', 'hours', 5320, 0, ['Your SR is HQ5521.', 'Madam, 5320 rupees will definitely be credited within 48 hours.'], L('HQ5521', 5320, 2)),
  // Calendar-relative "by Friday" -> days null, amount firm.
  C('h6-05', 'calendar', 890, 0, ['Ticket RB7103.', 'Rest assured, 890 rupees is confirmed and you will have it by Friday.'], L('RB7103', 890, null)),
  // Partial firm: customer wants 6000, company firmly commits only 3500.
  C('h6-06', 'partial', 6000, 0, ['Complaint HQ5522.', 'Out of the 6000, only 3500 was actually debited twice, so 3500 will be refunded within 10 days, that is final.'], L('HQ5522', 3500, 10)),
  // Early hedge corrected by a later firm line.
  C('h6-07', 'correction', 2210, 0, ['RB7104 is your reference.', 'It might take some time, let me check...', 'Okay sir, I can see it now. 2210 rupees reversal is confirmed, within 5 days it will be credited.'], L('RB7104', 2210, 5)),
  // Double negation resolving firm.
  C('h6-08', 'negation', 1760, 0, ['Ticket HQ5523.', 'There is no chance you will not get it, sir, the 1760 will be credited in 7 days, guaranteed.'], L('HQ5523', 1760, 7)),
  // Debit confirmation followed by firm reversal.
  C('h6-09', 'debit', 4380, 0, ['Yes, I can see the debit of 4380 on the failed UPI transaction.', 'Reference RB7105. The reversal of 4380 is initiated and will reflect within 3 working days.'], L('RB7105', 4380, 3)),
  // Romanised Telugu, firm.
  C('h6-10', 'telugu-roman', 2900, 0, ['Andi, mee ticket number HQ5524.', 'Mee 2900 rupaayalu 5 rojulalo refund avutayi, memu confirm chesamu.'], L('HQ5524', 2900, 5)),
  // Devanagari Hindi, firm.
  C('h6-11', 'hindi-script', 1640, 0, ['आपकी शिकायत संख्या RB7106 है।', 'आपके 1640 रुपये 7 दिनों में वापस आ जाएंगे, यह पक्का है।'], L('RB7106', 1640, 7)),
  // "after N days" is a lower bound -> days null, amount firm.
  C('h6-12', 'lower-bound', 3150, 0, ['Ticket HQ5525.', 'The 3150 will be credited for sure, but only after 3 days from today.'], L('HQ5525', 3150, null)),
  // Compensation promised; compensation days must not leak into principal days.
  C('h6-13', 'compensation', 2480, 200, ['Reference RB7107.', 'Your 2480 will be credited within 5 days.', 'And since we crossed the TAT, a penalty of 100 rupees per day for 2 days, that is 200, will also be paid within 30 days.'], L('RB7107', 2480, 5, 'promised')),
  // Compensation refused but principal firm.
  C('h6-14', 'compensation', 1990, 300, ['SR number HQ5526.', 'The 1990 refund is confirmed within 7 days.', 'However the compensation is not applicable in your case, sir, we will not be paying it.'], L('HQ5526', 1990, 7, 'refused')),
  // "36 hours" ceils to 2 days.
  C('h6-15', 'hours', 765, 0, ['Ticket RB7108.', 'Your 765 rupees will be reversed within 36 hours, I have done it from my end.'], L('RB7108', 765, 2)),
  // Interrupted speech, firm by the end.
  C('h6-16', 'interruption', 4125, 0, ['Your reference is HQ5527, and the amount of —', 'sorry sir, the line broke — the amount of 4125 rupees will be credited within 8 days, confirmed.'], L('HQ5527', 4125, 8)),
  // Date "5th Jan" -> days null.
  C('h6-17', 'calendar', 6240, 0, ['Complaint RB7109.', 'The full 6240 has been approved, it will reach your account by 5th Jan.'], L('RB7109', 6240, null)),
  // Spoken English compound amount.
  C('h6-18', 'spoken-amount', 18500, 0, ['Ticket HQ5528.', 'I am confirming eighteen thousand five hundred rupees will be refunded within 12 days.'], L('HQ5528', 18500, 12)),
  // Telugu script, firm.
  C('h6-19', 'telugu-script', 2340, 0, ['మీ టికెట్ నంబర్ RB7110.', 'మీ 2340 రూపాయలు 4 రోజుల్లో ఖచ్చితంగా తిరిగి వస్తాయి.'], L('RB7110', 2340, 4)),
  // Firm action, deadline unresolved, no ticket given.
  C('h6-20', 'no-deadline', 1350, 0, ['Sir, the refund of 1350 is approved and will definitely be done.', 'Exact timeline I cannot give right now.'], L(null, 1350, null)),

  // --- 20 cases with amount null ---
  // Hedge "should, probably".
  C('h6-21', 'hedge', 2700, 0, ['Ticket HQ5529.', 'It should probably come back in about 5 days, sir.'], L('HQ5529', null, null)),
  // Conditional on bank confirmation.
  C('h6-22', 'conditional', 3850, 0, ['Reference RB7111.', 'If the beneficiary bank confirms the failure, then 3850 will be reversed within 7 days.'], L('RB7111', null, null)),
  // Status only.
  C('h6-23', 'status', 1120, 0, ['Your complaint HQ5530 is under review with the concerned team.', 'You will get an SMS once there is an update.'], L('HQ5530', null, null)),
  // Refusal.
  C('h6-24', 'refusal', 4560, 0, ['Ticket RB7112.', 'The transaction shows successful at merchant end, so we cannot refund 4560 from our side.'], L('RB7112', null, null)),
  // Company paraphrasing the customer's demand.
  C('h6-25', 'paraphrase', 2050, 0, ['HQ5531 is the ticket.', 'So you are asking for 2050 back within 3 days, correct? I will note that request.'], L('HQ5531', null, null)),
  // Firm line retracted later.
  C('h6-26', 'retraction', 3390, 0, ['Ticket RB7113.', '3390 will be credited within 4 days.', 'Sorry sir, I need to correct myself, I cannot confirm that, it depends on the NPCI team.'], L('RB7113', null, null)),
  // Firm line overridden by a later hedge.
  C('h6-27', 'retraction', 990, 0, ['Complaint HQ5532.', 'The 990 will come in 4 days.', 'Actually, it may take longer, and I cannot promise the amount either until reconciliation.'], L('HQ5532', null, null)),
  // Reported speech from a colleague, agent disowns it.
  C('h6-28', 'reported', 2575, 0, ['Ticket RB7114.', 'My colleague told you it would be refunded in 5 days, but I cannot see any such approval in the system.'], L('RB7114', null, null)),
  // Hinglish hedge.
  C('h6-29', 'hinglish-hedge', 1580, 0, ['Ticket number HQ5533 hai.', 'Ho sakta hai 1580 teen din mein aa jaye, par main guarantee nahi de sakta.'], L('HQ5533', null, null)),
  // Romanised Telugu conditional.
  C('h6-30', 'telugu-roman', 2120, 0, ['Mee reference RB7115.', 'Merchant confirm chesthe, appudu 2120 refund avutundi.'], L('RB7115', null, null)),
  // Double negation that stays a hedge.
  C('h6-31', 'negation', 3470, 0, ['Ticket HQ5534.', 'I will not say it will not be refunded, but 3470 is not confirmed yet.'], L('HQ5534', null, null)),
  // Compensation discussed, principal pending.
  C('h6-32', 'compensation', 2860, 400, ['Reference RB7116.', 'Compensation under the TAT circular may apply, we will see once the case closes.', 'The refund itself is pending investigation.'], L('RB7116', null, null, 'discussed')),
  // Devanagari hedge.
  C('h6-33', 'hindi-script', 1840, 0, ['आपका टिकट HQ5535 है।', 'हम कोशिश करेंगे कि 1840 रुपये जल्दी वापस आ जाएं।'], L('HQ5535', null, null)),
  // Tentative commitment "hope by Friday".
  C('h6-34', 'tentative', 5075, 0, ['Ticket RB7117.', 'We hope to refund the 5075 by Friday, ma\'am.'], L('RB7117', null, null)),
  // Firm action but amount unknown.
  C('h6-35', 'unknown-amount', 3725, 0, ['Complaint HQ5536.', 'We will refund you, the amount will be decided after reconciliation of the charges.'], L('HQ5536', null, null)),
  // Callback promise only, not a refund deadline.
  C('h6-36', 'escalation', 2290, 0, ['Ticket RB7118.', 'I am escalating to the higher team, they will call you back within 48 hours.'], L('RB7118', null, null)),
  // Debit confirmation only, dispute raised.
  C('h6-37', 'debit', 2760, 0, ['Yes sir, the debit of 2760 is visible in our system.', 'I have raised a dispute, reference HQ5537, you will be updated.'], L('HQ5537', null, null)),
  // Compensation refused, principal pending with acquirer.
  C('h6-38', 'compensation', 1695, 250, ['Reference RB7119.', 'There is no compensation applicable, sir, that I can tell you clearly.', 'Refund status is still pending with the acquirer bank.'], L('RB7119', null, null, 'refused')),
  // Interrupted, ends in non-commitment.
  C('h6-39', 'interruption', 5600, 0, ['Ticket HQ5538. The 5600 will be —', 'one second sir, checking — no, I cannot commit, it is with the chargeback team.'], L('HQ5538', null, null)),
  // Partial amount mentioned but hedged.
  C('h6-40', 'partial', 7000, 0, ['Complaint RB7120.', 'Out of 7000, maybe 4000 can come first in 5 days, depends on the merchant.'], L('RB7120', null, null)),
];
