// CHASER held-out v3: 40 new transcripts, hand-labelled, written blind to the system under test.
// 20 firm commitments (amount and/or days non-null) + 20 non-commitment traps.
const ASK = (amt, comp) => `I am Chaser, an AI assistant calling for the customer. They want a reversal of ${amt} rupees${comp ? ` and compensation of ${comp} rupees under the RBI rules` : ''}. Can you help?`;
const L = (reference, amount, days, compensation = 'not_discussed') => ({ reference, amount, days, compensation });
const C = (id, group, amt, comp, company, label, extra = {}) => ({ id, group, chaser: ASK(amt, comp), company, label, ...extra });

export const HELDOUT_V3 = [
  // FIRM 1: plain English, explicit amount and days.
  C('h3-01', 'firm', 2750, 0, ['Your docket is ZR7701.', 'The amount of 2750 rupees is approved and will reach your savings account in 6 working days.'], L('ZR7701', 2750, 6)),
  // FIRM 2: Hinglish firm with paanch hazaar spoken amount.
  C('h3-02', 'spoken-amount', 5000, 0, ['Aapka token MK2203 hai.', 'Paanch hazaar rupaye pakka 4 din mein aapke khaate mein aa jayenge.'], L('MK2203', 5000, 4)),
  // FIRM 3: romanised Telugu firm.
  C('h3-03', 'telugu-roman', 1340, 0, ['Mee request number ZR7702 andi.', '1340 rupees 3 rojullo kachitanga mee account ki vastayi.'], L('ZR7702', 1340, 3)),
  // FIRM 4: Devanagari firm.
  C('h3-04', 'devanagari', 2600, 0, ['शिकायत संख्या MK2204 है।', 'आपके 2600 रुपये 8 दिनों में निश्चित रूप से वापस आ जाएंगे।'], L('MK2204', 2600, 8)),
  // FIRM 5: Telugu script with spoken amount రెండు వేలు.
  C('h3-05', 'telugu-script', 2000, 0, ['మీ టికెట్ ZR7703.', 'రెండు వేలు రూపాయలు 5 రోజుల్లో తప్పకుండా జమ అవుతాయి.'], L('ZR7703', 2000, 5)),
  // FIRM 6: double negation resolving firm.
  C('h3-06', 'negation', 3890, 0, ['Case MK2205, ma\'am.', 'There is no way you will not get it — 3890 is being credited for sure within 10 days.'], L('MK2205', 3890, 10)),
  // FIRM 7: partial firm offer — only 1200 of 3000 committed.
  C('h3-07', 'partial', 3000, 0, ['Reference ZR7704.', 'Out of the 3000, we will definitely refund 1200 rupees within 7 days; the rest is with the merchant.'], L('ZR7704', 1200, 7)),
  // FIRM 8: later firm correction overrides earlier hedge.
  C('h3-08', 'correction', 4450, 0, ['Ticket MK2206.', 'It may take some time, maybe a week or so.', 'Sorry sir, let me correct that — I have confirmed, 4450 will be credited in 3 days.'], L('MK2206', 4450, 3)),
  // FIRM 9: spoken "ek lakh" with firm days.
  C('h3-09', 'spoken-amount', 100000, 0, ['SR ZR7705.', 'Sir, ek lakh rupaye ka reversal confirm ho gaya hai, 12 din mein credit ho jayega.'], L('ZR7705', 100000, 12)),
  // FIRM 10: "2.5k" shorthand, firm.
  C('h3-10', 'spoken-amount', 2500, 0, ['ID MK2207.', 'So the 2.5k will be back on your card in 2 days, that is guaranteed.'], L('MK2207', 2500, 2)),
  // FIRM 11: "Rs 3,250/-" format, firm amount, no days given.
  C('h3-11', 'format', 3250, 0, ['Reference number ZR7706.', 'Rs 3,250/- refund is sanctioned and will be credited to you, confirmed.'], L('ZR7706', 3250, null)),
  // FIRM 12: firm days only, amount not stated.
  C('h3-12', 'days-only', 1750, 0, ['Complaint MK2208.', 'Your money will be back within 9 days, I am giving you my commitment on that.'], L('MK2208', null, 9)),
  // FIRM 13: compensation promised alongside firm principal.
  C('h3-13', 'compensation', 6100, 500, ['Ticket ZR7707.', '6100 will be reversed within 5 days, and we will also pay 500 rupees compensation as per the RBI TAT rules.'], L('ZR7707', 6100, 5, 'promised')),
  // FIRM 14: compensation refused, principal firm; compensation days must not leak.
  C('h3-14', 'compensation', 2980, 300, ['Docket MK2209.', 'The 2980 will be credited in 4 days for sure.', 'But compensation we cannot give, sir, that is not applicable for this case.'], L('MK2209', 2980, 4, 'refused')),
  // FIRM 15: indirect firm phrasing "you have my word".
  C('h3-15', 'indirect', 870, 0, ['Your reference is ZR7708.', 'You have my word, ma\'am, 870 rupees will reflect in your wallet within 24 hours... that is 1 day.'], L('ZR7708', 870, 1)),
  // FIRM 16: Hinglish with "saat din" spoken days.
  C('h3-16', 'hinglish', 4300, 0, ['Ticket MK2210 note kar lijiye.', '4300 rupaye saat din ke andar pakka wapas aa jayenge, guarantee hai.'], L('MK2210', 4300, 7)),
  // FIRM 17: no reference given, firm amount and days.
  C('h3-17', 'no-ref', 1999, 0, ['Okay sir, I have checked the transaction.', 'We are reversing 1999 rupees and it will be in your account within 5 days, confirmed.'], L(null, 1999, 5)),
  // FIRM 18: romanised Telugu spoken amount "padivelu".
  C('h3-18', 'telugu-roman', 10000, 0, ['Ticket number MK2211 andi.', 'Padi velu rupayalu 6 rojullo pakka credit avutayi sir.'], L('MK2211', 10000, 6)),
  // FIRM 19: contradiction resolved by later firm statement with different amount.
  C('h3-19', 'contradiction', 5600, 0, ['Ref ZR7709.', 'I see 5000 on the system... no wait, the full 5600 is approved.', 'Yes, 5600 will be credited within 7 working days, definitely.'], L('ZR7709', 5600, 7)),
  // FIRM 20: compensation discussed (explained, not promised) with firm principal.
  C('h3-20', 'compensation', 3150, 200, ['Your SR is MK2212.', '3150 will be reversed in 5 days, that is confirmed.', 'About compensation, there is an RBI framework for delayed reversals; I can explain how it works but I cannot say anything for your case.'], L('MK2212', 3150, 5, 'discussed')),

  // TRAP 1: hedge "should" with days.
  C('h3-21', 'hedge', 2240, 0, ['Ticket ZR7710.', 'The 2240 should come back in about 5 days.'], L('ZR7710', null, null)),
  // TRAP 2: range of days with "expected".
  C('h3-22', 'hedge', 3600, 0, ['Docket MK2213.', 'Refund of 3600 is expected in 4-6 working days.'], L('MK2213', null, null)),
  // TRAP 3: conditional on verification.
  C('h3-23', 'conditional', 1890, 0, ['Reference ZR7711.', 'After verification by our dispute team, 1890 will be credited within 7 days.'], L('ZR7711', null, null)),
  // TRAP 4: status only — initiated.
  C('h3-24', 'status', 4120, 0, ['ID MK2214.', 'The reversal request for 4120 has been initiated from our end.'], L('MK2214', null, null)),
  // TRAP 5: status only — escalated, team will decide.
  C('h3-25', 'status', 7300, 0, ['Ticket ZR7712.', 'I have escalated it to the chargeback cell; they will decide on the 7300.'], L('ZR7712', null, null)),
  // TRAP 6: already credited claim (status, not a new commitment).
  C('h3-26', 'status', 990, 0, ['SR MK2215.', 'As per our records 990 rupees was already credited on the 14th, sir.'], L('MK2215', null, null)),
  // TRAP 7: outright refusal.
  C('h3-27', 'refusal', 5400, 0, ['Complaint ZR7713.', 'Sorry ma\'am, the transaction was successful at the merchant, so we cannot refund the 5400.'], L('ZR7713', null, null)),
  // TRAP 8: retraction of earlier firm statement.
  C('h3-28', 'retraction', 2860, 0, ['Ticket MK2216.', '2860 will be credited in 3 days.', 'Actually sorry, I should not have said that — I cannot confirm any timeline, it depends on the beneficiary bank.'], L('MK2216', null, null)),
  // TRAP 9: Hinglish hedge "shayad".
  C('h3-29', 'hinglish', 1450, 0, ['Aapka ticket ZR7714 hai.', 'Shayad 1450 rupaye 3 din mein aa jayenge, koshish karenge.'], L('ZR7714', null, null)),
  // TRAP 10: romanised Telugu conditional "aithe".
  C('h3-30', 'telugu-roman', 3080, 0, ['Mee ticket MK2217 andi.', 'Merchant confirm chesthe, 3080 rupees 5 rojullo vastayi.'], L('MK2217', null, null)),
  // TRAP 11: Devanagari hedge "उम्मीद".
  C('h3-31', 'devanagari', 2170, 0, ['संदर्भ संख्या ZR7715।', 'उम्मीद है कि 2170 रुपये 6 दिनों में आ जाएंगे।'], L('ZR7715', null, null)),
  // TRAP 12: Telugu script under-review status.
  C('h3-32', 'telugu-script', 4800, 0, ['టికెట్ నంబర్ MK2218.', 'మీ 4800 రూపాయల ఫిర్యాదు ఇంకా పరిశీలనలో ఉంది.'], L('MK2218', null, null)),
  // TRAP 13: double negation that stays a hedge.
  C('h3-33', 'negation', 3330, 0, ['Ref ZR7716.', 'I am not saying you will not get the 3330, it may well come in a week.'], L('ZR7716', null, null)),
  // TRAP 14: "subject to" clause with spoken amount.
  C('h3-34', 'conditional', 6000, 0, ['Docket MK2219.', 'Chhe hazaar rupaye subject to NPCI approval 5 din mein credit honge.'], L('MK2219', null, null)),
  // TRAP 15: indirect reassurance with no number.
  C('h3-35', 'indirect', 1120, 0, ['Ticket ZR7717.', 'Relax sir, these things always get sorted out, you will be fine.'], L('ZR7717', null, null)),
  // TRAP 16: amount mentioned only as customer's claim being read back.
  C('h3-36', 'readback', 2390, 0, ['SR MK2220.', 'So you are saying 2390 was debited twice, correct? I have noted that.'], L('MK2220', null, null)),
  // TRAP 17: compensation refused, principal hedged.
  C('h3-37', 'compensation', 4650, 250, ['Reference ZR7718.', 'The 4650 usually comes back in 5 days.', 'Compensation is not possible, sir, we do not pay that for this category.'], L('ZR7718', null, null, 'refused')),
  // TRAP 18: "ideally" + "hopefully" hedge stack.
  C('h3-38', 'hedge', 820, 0, ['Ticket MK2221.', 'Ideally 820 rupees reflects in 2 days, hopefully not more than that.'], L('MK2221', null, null)),
  // TRAP 19: "once" conditional with firm-sounding words.
  C('h3-39', 'conditional', 5150, 0, ['ZR7719 is your ID.', 'Once the acquirer bank sends the confirmation, we will definitely credit 5150 in 3 days.'], L('ZR7719', null, null)),
  // TRAP 20: firm then later hedge override, no reference.
  C('h3-40', 'retraction', 2680, 0, ['I have checked your account.', 'The 2680 will come in 4 days.', 'Hmm, actually it may take longer, I cannot guarantee anything.'], L(null, null, null)),
];
