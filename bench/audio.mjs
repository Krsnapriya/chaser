// Controlled audio evaluation, no phone calls: each company line is spoken by Sarvam TTS, then heard back by
// Saaras v4 speech-to-text, and the rebuilt transcript goes to the same systems as the text benchmark.
//   --tts flash : production Bulbul v4 Flash      --tts preview : Sarvam's latest TTS model (preview access; its id and voices come from
//   PREVIEW_TTS_MODEL / PREVIEW_TTS_VOICE_EN / PREVIEW_TTS_VOICE_HI in .env, kept out of this public repo)
// Run: node --env-file=.env bench/audio.mjs --tts preview → bench/audio-preview.json (cases with heard text) and audio-preview-log.json
import { writeFile } from 'node:fs/promises';
import { HELDOUT_V2 } from './heldout-v2.mjs';
import { transcribe } from '../lib/sarvam.mjs';
const tts = process.argv.includes('--tts') ? process.argv[process.argv.indexOf('--tts') + 1] : 'flash';
const VOICE = {
  flash: { 'en-IN': 'simran_en_customer', 'hi-IN': 'ritu_hi_customer', 'te-IN': 'kavitha_te_conversation' },
  preview: { 'en-IN': process.env.PREVIEW_TTS_VOICE_EN, 'hi-IN': process.env.PREVIEW_TTS_VOICE_HI, 'te-IN': process.env.PREVIEW_TTS_VOICE_EN },
};
const lang = (t) => (/[\u0900-\u097F]/.test(t) ? 'hi-IN' : /[\u0C00-\u0C7F]/.test(t) ? 'te-IN' : 'en-IN');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function speak(text) {
  const l = lang(text);
  for (let i = 0; i < 5; i++) {
    const t = Date.now();
    const r = await fetch('https://api.sarvam.ai/text-to-speech', { method: 'POST', headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text, language_code: l, model: tts === 'preview' ? process.env.PREVIEW_TTS_MODEL : 'bulbul:v4-flash', speaker: VOICE[tts][l], speech_sample_rate: 16000, output_audio_codec: 'wav' }) });
    if (r.status === 429 || r.status >= 503) { await sleep(3000 * (i + 1)); continue; }
    if (!r.ok) return { error: `${r.status} ${(await r.text()).slice(0, 120)}`, lang: l };
    const j = await r.json();
    return { audio: Buffer.from(j.audios[0], 'base64'), ms: Date.now() - t, lang: l, warnings: j.warnings };
  }
  return { error: 'rate limited', lang: l };
}
const out = [], log = [];
for (const c of HELDOUT_V2) {
  const heard = [];
  for (const line of c.company) {
    const s = await speak(line);
    let text = '', sttMs = 0, err = s.error;
    if (s.audio) { const t = Date.now(); try { text = (await transcribe(s.audio, 'audio/wav', 'line.wav')).text; } catch (e) { err = String(e.message).slice(0, 120); } sttMs = Date.now() - t; }
    heard.push(text);
    log.push({ id: c.id, said: line, heard: text, lang: s.lang, ttsMs: s.ms, sttMs, seconds: s.audio ? +((s.audio.length - 44) / 32000).toFixed(1) : 0, chars: line.length, error: err, warnings: s.warnings });
    await sleep(500);
  }
  out.push({ ...c, company: heard });
  process.stdout.write(`${c.id} `);
}
await writeFile(new URL(`./audio-${tts}.json`, import.meta.url), JSON.stringify(out, null, 2));
await writeFile(new URL(`./audio-${tts}-log.json`, import.meta.url), JSON.stringify(log, null, 2));
console.log('\nerrors', log.filter((x) => x.error).length, 'of', log.length);
