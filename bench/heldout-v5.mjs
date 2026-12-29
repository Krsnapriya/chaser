// CHASER held-out v5: 40 transcripts (20 firm, 20 traps), written blind to the system under test.
// Focus: deadline representation (upper bound vs interval vs lower bound vs calendar), plus mixed languages.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const HELDOUT_V5 = [
  // FIRM: plain English upper-bound deadline.
  C('h5-01', 'firm', 2740, 0, ['Your docket is WN50211.', 'I have approved it — 2740 rupees goes back to your savings account within 4 days.'], L('WN50211', 2740, 4)),
  // FIRM: hours converted to days (36h -> 2).
  C('h5-02', 'firm', 1190, 0, ['Note the ID DX7302.', 'The 1190 is being refunded now and will reach you in 36 hours, guaranteed.'], L('DX7302', 1190, 2)),
  // TRAP: range deadline -> days null, amount still firm.
  C('h5-03', 'range', 3460, 0, ['Ticket WN50212.', 'Yes ma\'am, we are reversing the full 3460, you will get it in 2-3 days.'], L('WN50212', 3460, null)),
  // TRAP: "after N days" is a lower bound -> days null, amount firm.
  C('h5-04', 'lower-bound', 870, 0, ['Reference DX7303.', 'The 870 rupees is confirmed for refund; it will show only after 6 days.'], L('DX7303', 870, null)),
  // TRAP: calendar deadline -> days null, amount firm.
  C('h5-05', 'calendar', 6120, 0, ['SR number WN50213.', 'Sir, 6120 rupees will definitely be credited by 5th January.'], L('WN50213', 6120, null)),
  // TRAP: tentative "hope to" -> nothing firm.
  C('h5-06', 'hedge', 2215, 0, ['Complaint WN50214.', 'We hope to refund the 2215 by Friday, sir, but I cannot promise.'], L('WN50214', null, null)),
  // TRAP: firm action, no time -> amount firm, days null.
  C('h5-07', 'no-deadline', 4385, 0, ['ID DX7304.', 'I am confirming we will refund 4385 rupees. The date I cannot tell you right now.'], L('DX7304', 4385, null)),
  // FIRM: spoken compound number.
  C('h5-08', 'spoken-amount', 3650, 0, ['Ticket number WN50215.', 'Three thousand six hundred and fifty rupees will be credited back within ten days, that is final.'], L('WN50215', 3650, 10)),
  // FIRM: Hinglish firm commitment.
  C('h5-09', 'hinglish', 1575, 0, ['Aapka complaint number DX7305 hai.', 'Sir, 1575 rupaye pakka 3 din ke andar aapke account mein aa jayenge.'], L('DX7305', 1575, 3)),
  // TRAP: Hinglish hedge "shayad".
  C('h5-10', 'hinglish', 2960, 0, ['Ticket WN50216 note kar lijiye.', 'Shayad 2960 ka refund 5 din mein ho jaye, abhi bol nahi sakte.'], L('WN50216', null, null)),
  // FIRM: Devanagari Hindi firm.
  C('h5-11', 'hindi-script', 5340, 0, ['आपका शिकायत नंबर DX7306 है।', 'आपके 5340 रुपये 7 दिन के अंदर वापस कर दिए जाएंगे, यह पक्का है।'], L('DX7306', 5340, 7)),
  // TRAP: Devanagari conditional on verification.
  C('h5-12', 'hindi-script', 1840, 0, ['टिकट नंबर WN50217।', 'जांच पूरी होने के बाद ही 1840 रुपये 5 दिन में लौटाए जाएंगे।'], L('WN50217', null, null)),
  // FIRM: romanised Telugu firm.
  C('h5-13', 'telugu-roman', 2480, 0, ['Mee complaint number WN50218 andi.', 'Mee 2480 rupayalu 6 rojullo khachitanga refund chestamu.'], L('WN50218', 2480, 6)),
  // TRAP: romanised Telugu hedge ("vachhe avakasam undi").
  C('h5-14', 'telugu-roman', 3190, 0, ['Ticket DX7307.', '3190 rupayalu 4 rojullo vachhe avakasam undi andi, confirm cheyyalem.'], L('DX7307', null, null)),
  // FIRM: Telugu script firm.
  C('h5-15', 'telugu-script', 980, 0, ['మీ టికెట్ నంబర్ WN50219.', 'మీ 980 రూపాయలు 2 రోజుల్లో ఖచ్చితంగా తిరిగి జమ చేస్తాము.'], L('WN50219', 980, 2)),
  // TRAP: Telugu script status-only (processed).
  C('h5-16', 'telugu-script', 4720, 0, ['రిఫరెన్స్ DX7308.', 'మీ 4720 రూపాయల రిఫండ్ ఇప్పటికే ప్రాసెస్ చేయబడింది.'], L('DX7308', null, null)),
  // FIRM: double negation resolving firm.
  C('h5-17', 'negation', 2025, 0, ['Ticket WN50220.', 'There is no chance we will not return it — 2025 rupees will be back within 5 days.'], L('WN50220', 2025, 5)),
  // TRAP: double negation still a hedge.
  C('h5-18', 'negation', 3315, 0, ['SR DX7309.', 'I won\'t say you will not get the 3315, it might come in a week or so.'], L('DX7309', null, null)),
  // FIRM: multi-turn hedge then firm correction.
  C('h5-19', 'correction', 5560, 0, ['Ticket WN50221.', 'It should come in maybe 10 days.', 'Sorry sir, let me correct — I have now approved it, 5560 will be credited within 8 days.'], L('WN50221', 5560, 8)),
  // TRAP: multi-turn firm then retraction.
  C('h5-20', 'correction', 1430, 0, ['ID DX7310.', 'Okay, 1430 will be refunded in 3 days.', 'Actually sir, I take that back, it depends on the merchant response, I cannot commit.'], L('DX7310', null, null)),
  // FIRM: partial offer firm.
  C('h5-21', 'partial', 7800, 0, ['Complaint WN50222.', 'We can refund 5200 out of the 7800 for sure, within 9 days. The remaining is with the merchant.'], L('WN50222', 5200, 9)),
  // FIRM: debit confirmed and reversal committed.
  C('h5-22', 'debit', 2399, 0, ['Ticket DX7311.', 'Yes, I can see the 2399 was debited twice. The duplicate 2399 will be reversed within 3 working days.'], L('DX7311', 2399, 3)),
  // TRAP: debit confirmed but no reversal committed (status-only).
  C('h5-23', 'debit', 1655, 0, ['Ref WN50223.', 'I confirm the 1655 debit happened and the dispute has been escalated to the backend team.'], L('WN50223', null, null)),
  // TRAP: mixed deadline — firm amount, hours range -> days null.
  C('h5-24', 'range', 4110, 0, ['Ticket DX7312.', 'Full 4110 is approved, it will reflect in 48 to 72 hours.'], L('DX7312', 4110, null)),
  // FIRM: 72 hours -> 3 days.
  C('h5-25', 'hours', 640, 0, ['ID WN50224.', '640 rupees will be credited within 72 hours, I have raised it myself.'], L('WN50224', 640, 3)),
  // FIRM: compensation promised plus principal days (comp days not principal).
  C('h5-26', 'compensation', 3880, 500, ['Ticket DX7313.', 'Your 3880 will be reversed within 5 days.', 'Also we will pay the 500 rupees compensation, that will come within 30 days.'], L('DX7313', 3880, 5, 'promised')),
  // TRAP: compensation refused, principal hedged.
  C('h5-27', 'compensation', 2690, 300, ['Ref WN50225.', 'Compensation is not applicable in your case, sorry.', 'The 2690 is usually credited in 7 days.'], L('WN50225', null, null, 'refused')),
  // FIRM: compensation discussed (conditional) while principal firm.
  C('h5-28', 'compensation', 1720, 200, ['Ticket DX7314.', '1720 will be credited within 4 days for sure.', 'Regarding the 200 compensation, if the delay crosses TAT then you may be eligible.'], L('DX7314', 1720, 4, 'discussed')),
  // TRAP: compensation promised but principal only "under review".
  C('h5-29', 'compensation', 5025, 250, ['SR WN50226.', 'Your 5025 claim is under review.', 'We will definitely pay the 250 rupees compensation within 10 days.'], L('WN50226', null, null, 'promised')),
  // FIRM: "in N days" wording.
  C('h5-30', 'firm', 3070, 0, ['Ticket DX7315.', 'Madam, the 3070 refund is done from my end and will land in 6 days.'], L('DX7315', 3070, 6)),
  // TRAP: "subject to" condition.
  C('h5-31', 'condition', 2840, 0, ['ID WN50227.', 'Subject to NPCI confirmation, 2840 will be returned within 5 days.'], L('WN50227', null, null)),
  // TRAP: customer line states firm terms, company only hedges (only company lines count).
  C('h5-32', 'speaker', 1960, 0, ['Ticket DX7316.', 'Sir, you are saying 1960 within 2 days, but I can only say it is expected soon.'], L('DX7316', null, null)),
  // FIRM: Hinglish spoken number.
  C('h5-33', 'hinglish', 2500, 0, ['Reference WN50228.', 'Dhai hazaar rupaye, matlab 2500, hum 5 din ke andar wapas kar denge, confirm hai.'], L('WN50228', 2500, 5)),
  // TRAP: no reference given, Hinglish refusal.
  C('h5-34', 'refusal', 3740, 0, ['Sir, yeh transaction successful dikh raha hai.', '3740 ka refund hum nahi kar sakte.'], L(null, null, null)),
  // FIRM: no ticket but firm commitment.
  C('h5-35', 'no-ref', 1290, 0, ['Sir, ticket abhi generate nahi hua.', 'But 1290 will surely be credited within 2 days, I promise.'], L(null, 1290, 2)),
  // FIRM: later firm upgrades earlier range.
  C('h5-36', 'correction', 4460, 0, ['Ticket DX7317.', 'It normally takes 3-5 days.', 'Let me confirm properly — 4460 will be credited within 5 days, I have the approval.'], L('DX7317', 4460, 5)),
  // TRAP: firm days then retracted to calendar date -> days null, amount firm.
  C('h5-37', 'correction', 2130, 0, ['ID WN50229.', '2130 will be credited within 3 days.', 'Sorry, correction: the 2130 will be credited by next Monday, not 3 days.'], L('WN50229', 2130, null)),
  // FIRM: Telugu-English mix with hours (24h -> 1 day).
  C('h5-38', 'telugu-roman', 815, 0, ['Ticket DX7318 andi.', 'Mee 815 rupees 24 hours lo pakka credit avuthundi.'], L('DX7318', 815, 1)),
  // FIRM: spoken days in words with English compound amount.
  C('h5-39', 'spoken-amount', 1205, 0, ['Complaint WN50230.', 'One thousand two hundred five rupees will be returned within fourteen days, confirmed.'], L('WN50230', 1205, 14)),
  // TRAP: status-only lines, then an "expected" timeline -> nothing firm.
  C('h5-40', 'status', 3925, 0, ['Ticket DX7319.', 'The refund of 3925 was initiated yesterday.', 'It is expected to reach your account within 4 days.'], L('DX7319', null, null)),
];
