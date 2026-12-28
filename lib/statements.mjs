// Reads what customer care said, sentence by sentence, and types each statement with plain rules.
// This is conservative pattern matching, not language understanding: when a sentence carries
// a refusal, a condition or hedging, it is never treated as a commitment, whatever the model says.
// Only lines labelled as the company's count; an unlabelled transcript gives no statements (abstain).

const NUM_WORDS = {
  zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, 'forty five': 45, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const TENS = 'twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety', ONES = 'one|two|three|four|five|six|seven|eight|nine';
// Spoken digits ("four four seven one", "double four") and small number words become digits.
export function spoken(s) {
  return String(s || '').toLowerCase()
    .replace(new RegExp(`\\b(${TENS})[ -](${ONES})\\b`, 'g'), (_, t, o) => String(NUM_WORDS[t] + NUM_WORDS[o]))
    .replace(/\b(double|triple) (zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (_, k, d) => String(NUM_WORDS[d]).repeat(k === 'double' ? 2 : 3))
    .replace(/\b(forty five|zero|oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|twenty|thirty|sixteen|seventeen|eighteen|nineteen|forty|fifty|sixty|seventy|eighty|ninety)\b/g, (w) => String(NUM_WORDS[w]));
}

// The company's lines, or null when speakers are not labelled.
export function companyTurns(text) {
  const lines = String(text || '').split('\n');
  if (!lines.some((l) => /^(Chaser|Company): /.test(l))) return null;
  return lines.map((l, i) => ({ i, l })).filter((x) => x.l.startsWith('Company: ')).map((x) => ({ turn: x.i, text: x.l.slice(9) }));
}

const RX = {
  // Romanised Hindi/Telugu and Devanagari cues are included, conservatively: only common, clear words.
  contradiction: /\bnever (promised|said|agreed|told)\b|\bno such (promise|commitment)\b|\bwe did not (promise|say|agree)\b/,
  refusal: /\b(cannot|can ?not|can't|cant|unable|not possible|won't|will not|not eligible|not applicable|no (refund|compensation|penalty)|rejected|declined|denied|not liable|not responsible|nahi|nahin|nahi milega|nahi kar sakte|nahi hoga|kudaradu|ivvalemu)\b|नहीं|नही|असमर्थ/,
  conditional: /\b(if|once|unless|subject to|provided|only after|after (the )?(verification|investigation|checking|confirmation)|depending on|depends|agar|jab tak|ayite)\b|अगर|यदि/,
  tentative: /\b(try|trying|usually|generally|typically|normally|may|might|maybe|should be|hopefully|probably|expected to|approximately|around|tentative|tentatively|i think|most likely|koshish|shayad|lagbhag|try chestam)\b|कोशिश|शायद/,
  superseding: /\b(another|more|extra|further|additional)\s+\d+\s*(working |business )?(days?|weeks?)\b|\ballow\b.*\b(days?|weeks?|time)\b|\bextend(ed)?\b/,
  settlement: /\b(has been|have been|was|were|already|is) (credited|refunded|reversed|returned|settled|paid)\b|\bwe (have )?(credited|refunded|reversed)\b/,
  status: /\b(initiated|in process|in progress|processing|under (review|investigation|process)|forwarded|escalated to|being (processed|checked|reviewed)|pending)\b/,
  explicit: /\b(will|shall|going to) (be )?(credit|credited|refund|refunded|reverse|reversed|return|returned|process|processed|paid|pay|settle|settled)\b|\bwithin \d+\s*(working |business )?(days?|hours?)\b|\b(ho jayenge|ho jayega|mil jayenge|mil jayega|aa jayenge|de denge|kar denge|lauta denge|avutayi|avutundi|vastayi|vastundi|chestamu|chestam)\b|जाएंगे|जाएँगे|जायेंगे|जाएगा|जाएगी|मिल जाएंगे/,
  // Words that confirm, but only make a statement firm when it also says money will come back.
  confirm: /\b(confirm chestunnanu|that is (a )?(commitment|confirmed)|i (can )?confirm|i am confirming|confirmed|pakka|guaranteed|for sure|definitely)\b|पक्का/,
  creditVerb: /\b(credit(ed)?|refund(ed)?|revers(e|ed)|return(ed)?|back|wapas|vapas|credit avutundi|de denge)\b|वापस/,
  acknowledgement: /\b(registered|noted|raised|logged|complaint (number|id)|ticket|reference)\b/,
};
const ORDER = ['contradiction', 'refusal', 'conditional', 'tentative', 'superseding', 'settlement', 'status', 'explicit', 'acknowledgement'];

export const COMMITMENT_TYPES = ['explicit', 'superseding', 'partial'];

// Money said in words or shorthand becomes digits: "five thousand", "one lakh", "paanch hazaar",
// "2.5k", "four thousand five hundred", "rendu velu". Only units of money words are touched.
const SMALL = { ...NUM_WORDS, fifty: 50, seventy: 70, eighty: 80, ninety: 90, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, dus: 10,
  okati: 1, rendu: 2, moodu: 3, mudu: 3, naalugu: 4, nalugu: 4, aidu: 5, aaru: 6, edu: 7, enimidi: 8, tommidi: 9, padi: 10 };
const UNIT = { thousand: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, velu: 1000, veyyi: 1000, k: 1000, lakh: 100000, lakhs: 100000, lac: 100000, crore: 10000000 };
const W = `(\\d+(?:\\.\\d+)?|${Object.keys(SMALL).sort((a, b) => b.length - a.length).join('|')})`;
const MONEY_RX = new RegExp(`\\b${W}\\s*(${Object.keys(UNIT).join('|')})\\b(?:\\s*(?:and\\s*)?${W}\\s*hundred\\b)?`, 'g');
export function moneyWords(s) {
  const v = (w) => (/^\d/.test(w) ? Number(w) : SMALL[w]);
  return String(s || '').replace(/(?:₹|rs\.?)\s*(\d[\d,]*)\/-/gi, '₹$1').replace(MONEY_RX, (m, a, u, h, off, all) => {
    if (u === 'k' && !/^\d/.test(a)) return m;
    const n = Math.round(v(a.toLowerCase()) * UNIT[u.toLowerCase()] + (h ? v(h.toLowerCase()) * 100 : 0));
    return Number.isFinite(n) ? String(n) : m;
  }).replace(new RegExp(`\\b${W}\\s*hundred\\b`, 'g'), (m, a) => (Number.isFinite(v(a.toLowerCase())) ? String(v(a.toLowerCase()) * 100) : m));
}

// "It is not that we will not refund" is not a refusal; "koi dikkat nahi" is not one either.
export function undoubleNegation(s) {
  return String(s).replace(/\b(it is )?not that (we|i) (will not|won't|cannot|can't|are not going to)\b[^—,;.]*/gi, '').replace(/\b(no (problem|issue|doubt)|koi (dikkat|problem) nahi(n)?)\b/gi, '');
}

// Amounts in a clause, with the role the clause gives them.
function amountsIn(sentence, type) {
  sentence = moneyWords(sentence.toLowerCase());
  const out = [];
  // Split on "but", ";" and "," so "original debit 5000, but only 500 is refundable" gives two roles.
  sentence = undoubleNegation(sentence);
  for (const clause of sentence.split(/\bbut\b|;| — | - |,(?=\s*(?:but|only|and|however|baaki|the rest|remaining|balance)\b)|\bhowever\b|\band also\b/)) {
    const c = clause.toLowerCase();
    const nums = [...c.matchAll(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?\s*(rupees|rupaye|rupayalu|rs|₹|inr|रुपये)?/g)]
      .filter((m) => m[0].match(/₹|rs|inr|rupees|rupaye|rupayalu|रुपये/) || Number(m[1].replace(/,/g, '')) >= 50)
      .filter((m) => !/^\s*(more |extra |additional |further )?(working |business )?(days?|hours?|weeks?|din|rojullo|दिन)/.test(c.slice(m.index + m[0].length)))
      .map((m) => Number(m[1].replace(/,/g, '')));
    let role = 'mentioned';
    if (/\b(debited|deducted|original|charged|you paid|transaction (of|amount)|was taken)\b/.test(c) && !RX.explicit.test(c)) role = 'debited';
    else if (/\b(compensation|penalty|per day|₹ ?100 a day)\b/.test(c)) role = 'compensation';
    else if (RX.refusal.test(c) || (type === 'refusal' && !RX.explicit.test(c))) role = 'refused';
    else if (RX.conditional.test(c) || RX.tentative.test(c)) role = 'mentioned';
    else if (RX.settlement.test(c)) role = 'credited';
    else if (/\bonly\b|\brefundable\b|\bwe can (refund|offer|give)\b|\boffer\b/.test(c)) role = 'offered';
    else if (RX.explicit.test(c) || RX.superseding.test(c) || (RX.confirm.test(c) && RX.creditVerb.test(c))) role = 'promised';
    else if (/\b(you (want|asked|are asking|request)|requested|claim(ed)?)\b/.test(c)) role = 'requested';
    for (const value of nums) out.push({ value, role });
  }
  return out;
}

function daysIn(sentence) {
  const m = sentence.match(/\b(\d{1,2})\s*(?:more |extra |additional |further )?(working |business |calendar )?(days?|weeks?|din|dino|rojullo|rojulu|दिन)(?![a-z])/);
  if (!m) return { days: null, dayType: 'unspecified' };
  const n = Number(m[1]) * (/week/.test(m[3]) ? 7 : 1);
  return { days: n >= 1 && n <= 90 ? n : null, dayType: m[2] && m[2] !== 'calendar ' ? 'working' : 'calendar' };
}

// Every sentence the company said, typed.
export function companyStatements(text) {
  const turns = companyTurns(text);
  if (!turns) return null;
  const out = [];
  for (const t of turns) {
    for (const raw of t.text.split(/(?<=[.!?])\s+/)) {
      const original = raw.trim();
      if (!original) continue;
      const s = undoubleNegation(spoken(original));
      let type = ORDER.find((k) => RX[k].test(s)) || 'other';
      // "Your money will be back in 3 days, that is a commitment" has no "will be credited", but is firm;
      // "I can confirm 5000 was debited" stays not a promise: debit wording and no money-back verb.
      if (['other', 'acknowledgement'].includes(type) && RX.confirm.test(s) && RX.creditVerb.test(s) && !RX.settlement.test(s)) type = 'explicit';
      const amounts = amountsIn(s, type);
      // "only 500 is refundable" or a smaller offer next to the debit: a partial offer, not full settlement.
      if (['explicit', 'other', 'acknowledgement'].includes(type) && amounts.some((a) => a.role === 'offered')) type = 'partial';
      // "1500 we will pay for sure, the other 1500 is not refundable": the firm clause survives the refusal of the rest.
      if (type === 'refusal' && amounts.some((a) => a.role === 'promised') && amounts.some((a) => a.role === 'refused')) type = 'partial';
      out.push({ turn: t.turn, text: original, type, amounts, ...daysIn(s), mentionsCompensation: /\b(compensation|penalty|per day|muavza|harjana)\b|मुआवजा|हर्जाना/.test(s) });
    }
  }
  return out;
}
