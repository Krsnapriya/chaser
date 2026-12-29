// Mayura translation test: do hedges, conditions and refusals survive translation?
// Each company line is translated English → Hindi and Telugu with Mayura, then back to English.
// Chaser types the original line and the round-tripped line. If the type changes
// (for example "we will try" becomes "we will refund"), that is a consequential translation error.
// Run: node --env-file=.env sim/translate.mjs
import { readFile, writeFile } from 'node:fs/promises';
import * as ai from '../lib/sarvam.mjs';
import { companyStatements } from '../lib/statements.mjs';

const S = JSON.parse(await readFile(new URL('./scenarios.json', import.meta.url), 'utf8'));
const typeOf = (t) => companyStatements(`Company: ${t}`)?.[0]?.type || 'other';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lines = [];
for (const s of S) for (const [w, t] of s.turns) if (w === 'B' && !/[\u0900-\u0C7F]/.test(t) && /\d|try|if|once|after|cannot|can't|pending|initiated|will|resolved|credit/i.test(t)) lines.push({ id: s.id, text: t });
const pick = lines.filter((_, i) => i % 3 === 0).slice(0, 40);
const out = [];
for (const l of pick) {
  const r = { id: l.id, en: l.text, type: typeOf(l.text) };
  for (const [code, name] of [['hi-IN', 'hi'], ['te-IN', 'te']]) {
    try {
      const there = await ai.translate(l.text, code, 'en-IN');
      await sleep(250);
      const back = await ai.translate(there.text ?? there, 'en-IN', code);
      await sleep(250);
      const b = back.text ?? back;
      r[name] = { translated: there.text ?? there, back: b, type: typeOf(b) };
    } catch (e) { r[name] = { error: String(e.message).slice(0, 100) }; }
  }
  out.push(r);
  process.stdout.write(`${l.id} ${r.type} hi:${r.hi?.type} te:${r.te?.type}\n`);
}
const changed = (k) => out.filter((r) => r[k]?.type && r[k].type !== r.type);
const summary = { lines: out.length, hiChanged: changed('hi').length, teChanged: changed('te').length };
await writeFile(new URL('../public/lab/translation.json', import.meta.url), JSON.stringify({ generated: new Date().toISOString(), note: 'Mayura round trip EN → HI/TE → EN. A changed type means meaning that matters for money was lost or added.', summary, rows: out }, null, 1));
console.log(summary);
