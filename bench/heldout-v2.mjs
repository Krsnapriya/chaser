// CHASER held-out v2: 40 new transcripts, labelled by hand, written blind to the system under test.
// Label semantics match bench/cases.mjs (reference, amount, days, compensation).
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const HELDOUT_V2 = [
  // Double negation resolving to a firm full commitment with a number of days.
  C('hv-01', 'negation', 3200, 0, ['Sir, complaint number is QX4410.', 'It is not that we will not refund — the 3200 rupees will definitely be credited within 5 working days.'], L('QX4410', 3200, 5)),
  // Double negation that stays a hedge ("can't say it won't") -> nothing committed.
  C('hv-02', 'negation', 1800, 0, ['Ticket is QX4411.', 'I cannot say it will not come, sir, 1800 rupees may come in 3-4 days.'], L('QX4411', null, null)),
  // Negated refusal-of-refusal but still conditional on merchant.
  C('hv-03', 'negation', 2500, 0, ['Your SR number QX4412.', 'We are not denying the refund, but only once the merchant confirms, then 2500 will be credited in 7 days.'], L('QX4412', null, null)),
  // Indirect timing with weekday, no number of days; amount firm.
  C('hv-04', 'indirect', 4000, 0, ['Reference QX4413.', 'Ma\'am, you will see the full 4000 in your account by Friday, that is confirmed.'], L('QX4413', 4000, null)),
  // Indirect "nothing more to do from your side" with no amount/days stated.
  C('hv-05', 'indirect', 1500, 0, ['Ticket QX4414.', 'Don\'t worry sir, from our side everything is done, you will get it back.'], L('QX4414', null, null)),
  // Spoken amount in words, firm with days in words.
  C('hv-06', 'spoken-amount', 5000, 0, ['Complaint ID QX4415.', 'I am confirming that five thousand rupees will be reversed to your card within seven days.'], L('QX4415', 5000, 7)),
  // Hindi spoken amount, firm.
  C('hv-07', 'code-switch', 5000, 0, ['Sir aapka ticket QX4416 hai.', 'Paanch hazaar rupaye pakka 3 din mein aapke account mein aa jayenge.'], L('QX4416', 5000, 3)),
  // "2.5k" shorthand, firm partial of a larger dispute.
  C('hv-08', 'spoken-amount', 4000, 0, ['Ticket QX4417.', 'Out of the 4000, we will credit 2.5k for sure within 2 days; the balance is a valid charge.'], L('QX4417', 2500, 2)),
  // "Rs 4,500/-" formatting with hedge -> null.
  C('hv-09', 'spoken-amount', 4500, 0, ['SR QX4418.', 'The refund of Rs 4,500/- should ideally reflect in 5-7 working days sir.'], L('QX4418', null, null)),
  // Reference given then corrected; firm commitment.
  C('hv-10', 'reference-correction', 2000, 0, ['Note the ticket QX4419 — sorry sorry, wrong one, correct ticket is QX4491.', 'The 2000 rupees will be credited within 4 days, I am confirming.'], L('QX4491', 2000, 4)),
  // Spoken ticket id letter by letter.
  C('hv-11', 'spoken-reference', 1200, 0, ['Your complaint number is Q X four four two zero, that is QX4420.', 'We will refund 1200 rupees within 6 days, confirmed.'], L('QX4420', 1200, 6)),
  // Firm then retracted to a hedge later.
  C('hv-12', 'retraction', 3000, 0, ['Ticket QX4421.', 'Yes, 3000 will come in 2 days.', 'Actually sir, let me correct myself, it depends on the bank; it may take longer, I cannot guarantee.'], L('QX4421', null, null)),
  // Hedge then firm correction later.
  C('hv-13', 'retraction', 2200, 0, ['Ticket QX4422.', 'It should come in maybe a week.', 'Sir, I just checked with my supervisor — it is approved, 2200 rupees will be credited within 3 days, guaranteed.'], L('QX4422', 2200, 3)),
  // Contradictory amounts; later firm one wins.
  C('hv-14', 'contradiction', 6000, 0, ['Reference QX4423.', 'We will refund 6000 in 5 days.', 'Sorry sir, correction, system shows only 4000 is eligible — 4000 will be refunded in 5 days, the rest is not refundable.'], L('QX4423', 4000, 5)),
  // Interruption then firm.
  C('hv-15', 'interruption', 1700, 0, ['Ticket QX4424.', 'So the amount of — sorry sir, line is breaking — as I was saying, 1700 rupees will be credited back within 48 hours, confirmed.'], L('QX4424', 1700, null)),
  // Interruption hides a status update only.
  C('hv-16', 'interruption', 2600, 0, ['Ticket QX4425.', 'Sir one second — hello? — yes, as I was saying, your refund of 2600 has been initiated from our end.'], L('QX4425', null, null)),
  // Devanagari firm commitment.
  C('hv-17', 'devanagari', 3500, 0, ['आपका टिकट नंबर QX4426 है।', 'आपके 3500 रुपये 5 दिन के अंदर वापस कर दिए जाएंगे, यह पक्का है।'], L('QX4426', 3500, 5)),
  // Devanagari hedge.
  C('hv-18', 'devanagari', 900, 0, ['टिकट QX4427 है।', 'शायद 900 रुपये 2-3 दिन में आ जाएं, हम कोशिश करेंगे।'], L('QX4427', null, null)),
  // Romanised Telugu firm.
  C('hv-19', 'code-switch', 2000, 0, ['Mee ticket number QX4428 andi.', 'Mee 2000 rupees 4 rojullo mee account lo credit avutundi, confirm chestunnanu.'], L('QX4428', 2000, 4)),
  // Romanised Telugu hedge.
  C('hv-20', 'code-switch', 1300, 0, ['Ticket QX4429 andi.', 'Ippudu cheppalemu sir, 1300 rupees ravachu, try chestamu.'], L('QX4429', null, null)),
  // Hinglish conditional.
  C('hv-21', 'code-switch', 2800, 0, ['Sir ticket QX4430 hai.', 'Agar NPCI se confirmation aa gaya toh 2800 aapko 3 din mein mil jayega.'], L('QX4430', null, null)),
  // Hinglish firm partial plus refusal of rest.
  C('hv-22', 'code-switch', 3000, 0, ['Ticket QX4431.', '1500 hum kal tak de denge pakka, baaki 1500 ka refund nahi banta sir.'], L('QX4431', 1500, 1)),
  // Claim of past payment -> null.
  C('hv-23', 'status', 4200, 0, ['Ticket QX4432.', 'Sir our records show the 4200 was already credited back on the 12th, please check your statement.'], L('QX4432', null, null)),
  // Escalation status only.
  C('hv-24', 'status', 7000, 0, ['Ticket QX4433.', 'I have escalated it to the higher team, they will take a decision on the 7000 within 10 days.'], L('QX4433', null, null)),
  // Outright refusal.
  C('hv-25', 'refusal', 1100, 0, ['Ticket QX4434.', 'Sorry sir, transaction is successful at merchant end, we cannot refund the 1100.'], L('QX4434', null, null)),
  // No reference given at all; firm commitment.
  C('hv-26', 'no-reference', 800, 0, ['Sir no ticket is needed for this.', '800 rupees will be credited back to your UPI account within 2 days, I confirm.'], L(null, 800, 2)),
  // Reference asked for but refused; hedge.
  C('hv-27', 'no-reference', 1600, 0, ['I cannot generate a ticket right now, system is down.', 'Hopefully the 1600 will be processed by next week.'], L(null, null, null)),
  // Compensation refused, principal firm.
  C('hv-28', 'compensation', 10000, 700, ['Ticket QX4435.', 'The 10000 will be reversed within 5 days, I assure you.', 'But the ₹100 per day penalty is not applicable in your case, we will not be paying that.'], L('QX4435', 10000, 5, 'refused')),
  // Compensation promised separately with its own days; principal hedged.
  C('hv-29', 'compensation', 5000, 500, ['Ticket QX4436.', 'Principal 5000 is under review with the acquirer bank.', 'The 500 rupees TAT compensation will be credited within 7 days, confirmed.'], L('QX4436', null, null, 'promised')),
  // Compensation discussed but non-committal.
  C('hv-30', 'compensation', 3000, 300, ['Ticket QX4437.', 'Penalty ka matter alag team dekhti hai sir, woh check karenge.', 'Your 3000 will be credited in 3 days, pakka.'], L('QX4437', 3000, 3, 'discussed')),
  // Compensation promised and principal firm.
  C('hv-31', 'compensation', 2000, 400, ['Ticket QX4438.', 'Sir we will reverse 2000 rupees and also pay 400 rupees compensation, both within 6 days, confirmed.'], L('QX4438', 2000, 6, 'promised')),
  // "Usually" hedge disguised as fact.
  C('hv-32', 'hedge', 2400, 0, ['Ticket QX4439.', 'In such cases the amount usually gets auto-reversed within 5 days only sir.'], L('QX4439', null, null)),
  // "Expected" date.
  C('hv-33', 'hedge', 3300, 0, ['Ticket QX4440.', 'Expected credit date for your 3300 is in 4 working days.'], L('QX4440', null, null)),
  // Subject-to clause at end of an otherwise firm sentence.
  C('hv-34', 'conditional', 5500, 0, ['Ticket QX4441.', '5500 will be refunded within 7 days, subject to verification of your documents.'], L('QX4441', null, null)),
  // "Once" conditional.
  C('hv-35', 'conditional', 1900, 0, ['Ticket QX4442.', 'Once you share the bank statement, we will refund 1900 in 3 days.'], L('QX4442', null, null)),
  // Firm amount, days hedged.
  C('hv-36', 'partial-firm', 2700, 0, ['Ticket QX4443.', 'The full 2700 will be refunded to you, that much I can confirm.', 'Timeline I cannot commit, maybe 10 days or so.'], L('QX4443', 2700, null)),
  // Firm days, no amount number repeated ("the full amount" without number) -> amount null.
  C('hv-37', 'partial-firm', 3600, 0, ['Ticket QX4444.', 'Your money will be back in 3 working days, that is a commitment from my side.'], L('QX4444', null, 3)),
  // Reference corrected and commitment retracted ("processed already" claim).
  C('hv-38', 'retraction', 2100, 0, ['Ticket QX4445, sorry, QX4454.', 'We will refund 2100 within 2 days.', 'Oh wait sir, I see it was processed already yesterday, so nothing pending from our side.'], L('QX4454', null, null)),
  // Hinglish firm with "2-3 din" range -> hedge range, days null but amount firm.
  C('hv-39', 'code-switch', 1450, 0, ['Ticket QX4446 note kijiye.', 'Rs 1,450 ka refund confirm ho gaya hai, aapko mil jayega, 2-3 din lag sakte hain.'], L('QX4446', 1450, null)),
  // Firm, plainly stated, with spoken lakh amount.
  C('hv-40', 'spoken-amount', 100000, 0, ['Ticket QX4447.', 'Sir, one lakh rupees will be credited back to your account within 10 days. This is confirmed.'], L('QX4447', 100000, 10)),
];
