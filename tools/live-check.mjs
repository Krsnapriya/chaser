// Calls each Sarvam API once with your key. Uses a few credits.
// Run: node --env-file=.env tools/live-check.mjs [bill.pdf|bill.jpg]
import { readFile } from 'node:fs/promises';
import * as s from '../lib/sarvam.mjs';
import { buildCase } from '../lib/case.mjs';

const step = async (name, fn) => {
  const t = Date.now();
  try { const out = await fn(); console.log(`✔ ${name} (${Date.now() - t} ms)`, out ?? ''); return out; }
  catch (e) { console.log(`✖ ${name}: ${e.code || ''} ${e.message}`); }
};

const said = 'Mere bijli bill mein ₹800 zyada kaat liya, refund chahiye';
await step('Mayura translate hi→en', () => s.translate(said, 'en-IN', 'hi-IN'));
const audio = await step('Bulbul speak (hi)', async () => { const b = await s.speak('Namaste, main Chaser hoon.', 'hi-IN'); return b.length + ' bytes'; });
await step('Saaras transcribe (Bulbul audio back)', async () => (await s.transcribe(await s.speak('Mere bill mein aath sau rupaye zyada kaate gaye', 'hi-IN'), 'audio/mpeg', 'x.mp3')));
const billFile = process.argv[2];
const billText = billFile
  ? await step('Document AI read bill', async () => s.readDocument(await readFile(billFile), billFile.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg', billFile.split('/').pop()))
  : 'Sunrise Power\nConsumer No: 1102345678\nArrears Rs. 800.00\nTotal Rs. 2,250.00';
await step('105B build case', () => buildCase({ said, billText }, s));
console.log(process.env.SARVAM_APP_ID ? 'Voice agent configured — test a call from the page.' : 'Voice agent not configured yet (see docs/AGENT.md).');
