// Checks every language end to end on real Sarvam: translate the plan, speak it, hear it back.
// Run: node --env-file=.env tools/lang-check.mjs
import * as s from '../lib/sarvam.mjs';
const plan = "I'll call the company, ask for a refund of ₹800, and follow up in 3 days.";
for (const l of s.LANGUAGES.filter((x) => x !== 'en-IN')) {
  try {
    const t = await s.translate(plan, l, 'en-IN');
    const audio = await s.speak(t, l);
    const heard = await s.transcribe(audio, 'audio/mpeg', 'x.mp3');
    console.log(`✔ ${l} tts ${audio.length}B | heard as ${heard.language}: ${heard.text.slice(0, 60)}`);
  } catch (e) { console.log(`✖ ${l}: ${e.code} ${e.message.slice(0, 120)}`); }
}
