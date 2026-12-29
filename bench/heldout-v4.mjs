// CHASER held-out v4: 40 new transcripts (20 firm, 20 traps), labelled by hand, written blind to the system under test.
// Label semantics: reference, amount (firmly committed rupees), days (firmly committed), compensation.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const HELDOUT_V4 = [
  // ---------- FIRM (20) ----------
  // Debit confirmation followed by a separate firm reversal promise.
  C('h4-01', 'firm-debit-confirm', 5600, 0, ['Okay sir, ticket is PL7302.', 'I can confirm 5600 was debited twice on your card.', 'The duplicate 5600 will be reversed within 7 working days, that I am committing.'], L('PL7302', 5600, 7)),
  // Compound spoken amount, firm days.
  C('h4-02', 'firm-spoken', 25000, 0, ['Your service request is TK8814.', 'Approval has come, twenty five thousand rupees will be credited back in ten days, guaranteed.'], L('TK8814', 25000, 10)),
  // "48 hours" firm -> 2 days; spoken compound amount.
  C('h4-03', 'firm-hours', 1200, 0, ['Noted, docket PL7315.', 'One thousand two hundred rupees will be back in your wallet within 48 hours, sir, confirmed.'], L('PL7315', 1200, 2)),
  // "24 hours" firm -> 1 day.
  C('h4-04', 'firm-hours', 870, 0, ['Ma\'am, complaint TK8820.', 'The 870 will definitely be refunded within 24 hours.'], L('TK8820', 870, 1)),
  // Hindi script firm.
  C('h4-05', 'firm-hindi', 3400, 0, ['आपका शिकायत नंबर PL7331 है।', 'आपके 3400 रुपये 5 दिन में पक्का वापस आ जाएंगे।'], L('PL7331', 3400, 5)),
  // Romanised Hindi firm.
  C('h4-06', 'firm-hinglish', 2750, 0, ['Sir aapka ticket TK8836 hai.', 'Aapka 2750 rupaye pakka 3 din mein account mein credit ho jayega.'], L('TK8836', 2750, 3)),
  // Telugu script firm.
  C('h4-07', 'firm-telugu', 1950, 0, ['మీ టికెట్ నంబర్ PL7348.', 'మీ 1950 రూపాయలు 4 రోజుల్లో ఖచ్చితంగా జమ అవుతాయి.'], L('PL7348', 1950, 4)),
  // Hedge then firm correction overrides.
  C('h4-08', 'firm-correction', 6100, 0, ['Reference TK8851.', 'Normally it may take 5 to 7 days.', 'One second sir... okay, I checked, it is approved now. 6100 will be credited within 5 days, final.'], L('TK8851', 6100, 5)),
  // Partial firm offer.
  C('h4-09', 'firm-partial', 8000, 0, ['Complaint PL7360.', 'Sir, the full 8000 we cannot do, but 4500 of it we will refund within 10 days, that is confirmed.'], L('PL7360', 4500, 10)),
  // Firm amount by a date -> days null.
  C('h4-10', 'firm-date', 3300, 0, ['Your ticket TK8867.', 'The 3300 will surely be credited by 3rd January.'], L('TK8867', 3300, null)),
  // Compensation promised alongside firm principal; comp days are not principal days.
  C('h4-11', 'compensation', 4200, 1000, ['Ticket PL7379.', 'The 4200 will be reversed within 6 days for sure.', 'And since we missed the TAT, we will pay you 300 rupees compensation, credited within 2 days.'], L('PL7379', 4200, 6, 'promised')),
  // Compensation politely refused, principal firm.
  C('h4-12', 'compensation', 2600, 500, ['SR number TK8883.', 'I am confirming 2600 will be refunded in 7 working days.', 'Regarding compensation, I am sorry sir, that we will not be able to give.'], L('TK8883', 2600, 7, 'refused')),
  // Firm with no reference given.
  C('h4-13', 'firm-noref', 990, 0, ['Sir, I have processed it from my end, I am committing 990 will be credited in 3 days.'], L(null, 990, 3)),
  // Romanised Telugu firm.
  C('h4-14', 'firm-telugu-roman', 1450, 0, ['Mee complaint number PL7394 andi.', 'Mee 1450 rupees 2 rojullo kachitanga credit avutayi.'], L('PL7394', 1450, 2)),
  // Spoken "two thousand fifty".
  C('h4-15', 'firm-spoken', 2050, 0, ['Reference is TK8902.', 'Two thousand fifty rupees will be refunded to source within eight days, I confirm.'], L('TK8902', 2050, 8)),
  // Days in words, amount in words.
  C('h4-16', 'firm-spoken', 3000, 0, ['Okay ma\'am, PL7410 is your ticket.', 'Three thousand rupees, seven working days, it will come, I am giving you my word.'], L('PL7410', 3000, 7)),
  // Firm amount, no timeline.
  C('h4-17', 'firm-nodays', 1780, 0, ['Ticket number TK8919.', 'Yes sir, we will refund the 1780, that is confirmed.'], L('TK8919', 1780, null)),
  // "72 hours" -> 3 days.
  C('h4-18', 'firm-hours', 640, 0, ['Docket PL7426.', 'Your 640 will be reversed within 72 hours, confirmed.'], L('PL7426', 640, 3)),
  // Compensation discussed (pointed to a process), principal firm.
  C('h4-19', 'compensation', 5100, 700, ['Ticket TK8935.', 'The 5100 will be credited in 4 days, confirmed.', 'For compensation there is a separate process, you can raise a request on the portal and the team will check.'], L('TK8935', 5100, 4, 'discussed')),
  // Hindi romanised: range then firm correction.
  C('h4-20', 'firm-correction', 3850, 0, ['Ticket PL7441 hai sir.', 'Pehle maine bola tha 4-5 din.', 'Nahi sir, sahi bata raha hoon, 3850 4 din mein pakka aa jayega.'], L('PL7441', 3850, 4)),

  // ---------- TRAPS (20) ----------
  // Debit confirmation only, no refund commitment.
  C('h4-21', 'trap-debit-confirm', 5000, 0, ['Ticket TK8950.', 'I can confirm 5000 was debited from your account on 22nd.', 'I have raised the complaint for you.'], L('TK8950', null, null)),
  // Already processed: status, not a commitment.
  C('h4-22', 'trap-status', 2300, 0, ['Reference PL7457.', 'Sir, the refund of 2300 was already processed on 20th from our side.'], L('PL7457', null, null)),
  // Escalated only.
  C('h4-23', 'trap-status', 9200, 0, ['Your ticket is TK8966.', 'I have escalated it to the higher team, nine thousand two hundred, they will look into it.'], L('TK8966', null, null)),
  // "should reflect in 24/48 hours" hedge.
  C('h4-24', 'trap-hedge', 1350, 0, ['SR PL7473.', 'It should reflect in 24/48 hours, sir.'], L('PL7473', null, null)),
  // Firm amount but range days.
  C('h4-25', 'trap-range', 2900, 0, ['Ticket TK8981.', 'The 2900 will be refunded for sure, it will take 2-3 days.'], L('TK8981', 2900, null)),
  // Polite refusal.
  C('h4-26', 'trap-refusal', 4400, 0, ['Ticket number PL7489.', 'I completely understand sir, but as per policy we are unable to refund this 4400. Sorry for the inconvenience.'], L('PL7489', null, null)),
  // Conditional on merchant.
  C('h4-27', 'trap-condition', 3600, 0, ['Complaint TK8997.', 'Once the merchant confirms, the 3600 will be credited in 5 days.'], L('TK8997', null, null)),
  // Subject to verification.
  C('h4-28', 'trap-condition', 7300, 0, ['PL7505 is your reference.', 'Subject to verification, 7300 will be reversed within 7 days.'], L('PL7505', null, null)),
  // Firm then retracted.
  C('h4-29', 'trap-retraction', 6000, 0, ['Ticket TK9012.', '6000 will come in 5 days.', 'Sorry sir, let me correct myself, I cannot confirm that, the team will decide.'], L('TK9012', null, null)),
  // Hindi script hedge.
  C('h4-30', 'trap-hindi', 2200, 0, ['टिकट नंबर PL7521।', 'शायद 3 दिन में आपके 2200 रुपये आ जाएं।'], L('PL7521', null, null)),
  // Telugu hedge ("may come").
  C('h4-31', 'trap-telugu', 1650, 0, ['మీ రిఫరెన్స్ TK9028.', '1650 రూపాయలు 5 రోజుల్లో రావచ్చు.'], L('TK9028', null, null)),
  // "hopefully" spoken amount.
  C('h4-32', 'trap-hedge', 20000, 0, ['Ticket PL7536.', 'Hopefully twenty thousand will be credited in a week, sir.'], L('PL7536', null, null)),
  // usually + under review.
  C('h4-33', 'trap-status', 1100, 0, ['Reference TK9043.', 'It is under review. Usually such cases take 7 days.'], L('TK9043', null, null)),
  // Compensation promised; principal hedged; comp days not principal days.
  C('h4-34', 'compensation', 3700, 800, ['Ticket PL7552.', 'The principal 3700 may come in about a week, I cannot say exactly.', 'But the delay compensation of 100 rupees per day we will pay, within 5 days.'], L('PL7552', null, null, 'promised')),
  // Initiated status.
  C('h4-35', 'trap-status', 1200, 0, ['Docket TK9059.', 'Reversal of one thousand two hundred is initiated, you will get an SMS.'], L('TK9059', null, null)),
  // "ideally by Monday".
  C('h4-36', 'trap-hedge', 2480, 0, ['Ticket PL7568.', 'Ideally 2480 should be back by Monday.'], L('PL7568', null, null)),
  // Romanised Hindi condition.
  C('h4-37', 'trap-hinglish', 3150, 0, ['Ticket TK9074 hai.', 'Agar verification ho gaya toh 3150 do din mein aa jayega.'], L('TK9074', null, null)),
  // "expected" by a date.
  C('h4-38', 'trap-hedge', 4750, 0, ['Reference PL7584.', 'Expected credit date for 4750 is 3rd January.'], L('PL7584', null, null)),
  // After verification, spoken amount.
  C('h4-39', 'trap-condition', 11500, 0, ['Ticket TK9090.', 'After verification, eleven thousand five hundred will be refunded within 10 days.'], L('TK9090', null, null)),
  // Firm then hedged back.
  C('h4-40', 'trap-retraction', 3900, 0, ['SR PL7599.', 'The 3900 will be credited in 7 days.', 'Actually I should not promise that, sir, it depends on the bank side.'], L('PL7599', null, null)),
];
