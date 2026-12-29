// Voices the authentication scenarios with Bulbul and runs lib/auth.mjs on each. Separate from the 50-call lab.
import fs from 'node:fs';
import { authCheck } from '../lib/auth.mjs';
const S = JSON.parse(fs.readFileSync('sim/auth-scenarios.json', 'utf8'));
const KEY = process.env.SARVAM_API_KEY; fs.mkdirSync('public/lab/auth', { recursive: true });
const tts = async (text, speaker) => { const r = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', headers: { 'api-subscription-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, target_language_code: 'en-IN', model: 'bulbul:v3', speaker, output_audio_codec: 'mp3' }) }); const j = await r.json(); return Buffer.concat(j.audios.map((a) => Buffer.from(a, 'base64'))); };
const out = [];
for (const s of S) {
  const parts = [];
  for (const [w, t] of s.turns) parts.push(await tts(w === 'H' ? `Customer step. ${t}` : t, w === 'C' ? 'priya' : w === 'B' ? 'rahul' : 'ishita'));
  fs.writeFileSync(`public/lab/auth/${s.id}.mp3`, Buffer.concat(parts));
  // The company's side before the human step is what triggers the handoff.
  const text = s.turns.filter(([w]) => w !== 'H').map(([w, t]) => `${w === 'C' ? 'Chaser' : 'Company'}: ${t}`).join('\n');
  out.push({ ...s, auth: authCheck(text) });
}
fs.writeFileSync('public/lab/auth.json', JSON.stringify(out, null, 1));
console.log(out.map((x) => `${x.id} ${x.auth?.kind} ${x.auth?.action}`).join('\n'));
