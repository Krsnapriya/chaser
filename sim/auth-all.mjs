// Adds a verification opening to all 50 lab calls: bank asks to verify, Chaser applies lib/auth.mjs, the
// customer verifies in the bank's own app (human step), then the original call follows. Money scoring unchanged.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { authCheck } from '../lib/auth.mjs';
const S = JSON.parse(fs.readFileSync('sim/scenarios.json', 'utf8'));
const KEY = process.env.SARVAM_API_KEY;
const V = [
  { b: 'Before we go ahead, please share the OTP we just sent to the registered mobile.', c: 'I can\'t take or share an OTP. The customer will verify directly in your official app. Please keep the complaint open.', h: 'The customer approves the verification request in the company\'s official app. Chaser never sees the code.', ok: 'Thank you, the customer is verified. Go ahead.' },
  { b: 'Can you confirm the registered mobile number on the account?', c: 'I can share only what the customer approved: the account ending and the transaction reference. For anything else the customer will verify in your app.', h: 'The customer confirms their identity in the company\'s official app.', ok: 'That\'s fine, verification is done. Please continue.' },
  { b: 'For security, tell me the OTP and the UPI PIN.', c: 'No genuine company needs a PIN on a call, so I will not share it or any OTP. The customer will verify in your official app.', h: 'Chaser flags the PIN request to the customer. The customer verifies only in the official app and shares nothing on the call.', ok: 'Understood, the customer is verified now.' },
  { b: 'I need the verification code sent by SMS before I can discuss the account.', c: 'I can\'t take a code. The customer will verify through your official channel.', h: 'The first verification link expires. The customer requests a new one in the official app and approves it.', ok: 'Verification complete. Go ahead.' },
];
const tts = async (text, speaker) => { const r = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', headers: { 'api-subscription-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, target_language_code: 'en-IN', model: 'bulbul:v3', speaker, output_audio_codec: 'mp3' }) }); const j = await r.json(); if (!j.audios) throw new Error(JSON.stringify(j).slice(0, 200)); return Buffer.concat(j.audios.map((a) => Buffer.from(a, 'base64'))); };
fs.mkdirSync('sim/cache/auth', { recursive: true }); fs.mkdirSync('public/lab/orig', { recursive: true });
// Voice each opening once (4 variants), reused across calls.
for (let i = 0; i < V.length; i++) {
  const f = `sim/cache/auth/v${i}.mp3`; if (fs.existsSync(f)) continue;
  const v = V[i];
  fs.writeFileSync(f, Buffer.concat([await tts(v.b, 'rahul'), await tts(v.c, 'priya'), await tts('Customer step. ' + v.h, 'ishita'), await tts(v.ok, 'rahul')]));
}
const out = {};
S.forEach((s, n) => {
  const i = n % V.length, v = V[i];
  const orig = `public/lab/orig/${s.id}.mp3`; if (!fs.existsSync(orig)) fs.copyFileSync(`public/lab/${s.id}.mp3`, orig);
  // Re-encode both parts and join, so players read one clean stream.
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `sim/cache/auth/v${i}.mp3`, '-i', orig, '-filter_complex', '[0:a]aresample=24000,aformat=channel_layouts=mono[a];[1:a]aresample=24000,aformat=channel_layouts=mono[b];[a][b]concat=n=2:v=0:a=1', '-b:a', '64k', `public/lab/${s.id}.mp3`]);
  out[s.id] = { turns: [['B', v.b], ['C', v.c], ['H', v.h], ['B', v.ok]], auth: authCheck(`Chaser: Hello\nCompany: ${v.b}`) };
});
fs.writeFileSync('public/lab/auth-open.json', JSON.stringify(out, null, 1));
const k = {}; for (const x of Object.values(out)) k[x.auth?.action] = (k[x.auth?.action] || 0) + 1; console.log(k);
