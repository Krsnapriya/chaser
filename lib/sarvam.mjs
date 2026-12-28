// Every Sarvam call lives here. Model APIs: https://api.sarvam.ai with api-subscription-key.
// Voice Agents: https://apps.sarvam.ai/api with X-API-Key.
const BASE = 'https://api.sarvam.ai';
const AGENTS = 'https://apps.sarvam.ai/api';
const TIMEOUT_MS = 30000;

function key() {
  const k = process.env.SARVAM_API_KEY;
  if (!k) throw new SarvamError('no_key', 'SARVAM_API_KEY is not set');
  return k;
}

export class SarvamError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}

async function call(url, opts) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let body; try { body = JSON.parse(text); } catch { body = { raw: text }; }
  if (!res.ok) {
    const code = res.status === 402 ? 'no_credits' : (res.status === 401 || res.status === 403) ? 'bad_key' : 'http_' + res.status;
    throw new SarvamError(code, `Sarvam ${res.status}: ${text.slice(0, 300)}`, res.status);
  }
  return body;
}

const json = (body) => ({
  method: 'POST',
  headers: { 'api-subscription-key': key(), 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

// Saaras v4: speech to text, auto language detection. audio = Buffer, mime e.g. 'audio/webm'.
export async function transcribe(audio, mime = 'audio/webm', filename = 'speech.webm') {
  const form = new FormData();
  form.append('file', new Blob([audio], { type: mime }), filename);
  form.append('model', 'saaras:v4');
  form.append('mode', 'transcribe');
  form.append('language_code', 'unknown');
  const r = await call(`${BASE}/speech-to-text`, { method: 'POST', headers: { 'api-subscription-key': key() }, body: form });
  return { text: r.transcript || '', language: r.language_code || 'en-IN' };
}

// Bulbul v4 flash voices tested for these; every other Indian language uses Bulbul v3 (its voices work in all of them).
const VOICES = { 'hi-IN': 'ritu_hi_customer', 'en-IN': 'simran_en_customer', 'te-IN': 'kavitha_te_conversation' };
export const LANGUAGES = ['hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN', 'en-IN'];

// Bulbul: text to speech. Returns a Buffer (mp3).
export async function speak(text, language = 'en-IN') {
  const lang = LANGUAGES.includes(language) ? language : 'en-IN';
  const v4 = !!VOICES[lang];
  const r = await call(`${BASE}/text-to-speech`, json({
    text: text.slice(0, 2500), language_code: lang, model: v4 ? 'bulbul:v4-flash' : 'bulbul:v3',
    speaker: v4 ? VOICES[lang] : 'priya', output_audio_codec: 'mp3',
  }));
  return Buffer.concat((r.audios || []).map((a) => Buffer.from(a, 'base64')));
}

// Sarvam 105B chat; asks for a JSON object back.
export async function chatJSON(system, user) {
  const r = await call(`${BASE}/v2/chat/completions`, json({
    model: 'sarvam-105b',
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.2,
    response_format: { type: 'json_object' },
  }));
  const content = r.choices?.[0]?.message?.content || '{}';
  const m = content.match(/\{[\s\S]*\}/);
  try { return JSON.parse(m ? m[0] : content); } catch { throw new SarvamError('bad_json', '105B did not return JSON'); }
}

// Mayura: translate.
export async function translate(text, target, source = 'auto') {
  if (source === target) return text;
  const r = await call(`${BASE}/translate`, json({
    input: text.slice(0, 1000), source_language_code: source, target_language_code: target, model: 'mayura:v1',
  }));
  return r.translated_text || text;
}

// Document AI (Sarvam Vision): job based. Returns the document's text as markdown.
export async function readDocument(file, mime, filename) {
  const form = new FormData();
  form.append('file', new Blob([file], { type: mime }), filename);
  form.append('output_format', 'md');
  form.append('language', 'en-IN');
  const headers = { 'api-subscription-key': key() };
  const job = await call(`${BASE}/doc-ai/v1/job/parse`, { method: 'POST', headers, body: form });
  const id = job.job_id;
  const deadline = Date.now() + 120000;
  for (;;) {
    const s = await call(`${BASE}/doc-ai/v1/job/${id}/status`, { headers });
    if (s.status === 'completed' || s.status === 'partially_completed') break;
    if (s.status === 'failed' || s.status === 'rejected') throw new SarvamError('doc_failed', `Document job ${s.status}`);
    if (Date.now() > deadline) throw new SarvamError('doc_timeout', 'Document job took too long');
    await new Promise((r) => setTimeout(r, 2000));
  }
  const res = await call(`${BASE}/doc-ai/v1/job/${id}/results`, { headers });
  return resultsToText(res);
}

export function resultsToText(res) {
  if (typeof res === 'string') return res;
  const out = [];
  (function walk(v) {
    if (v == null) return;
    if (typeof v === 'string') return;
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v === 'object') {
      for (const k of ['markdown', 'md', 'text', 'content']) if (typeof v[k] === 'string') { out.push(v[k]); return; }
      Object.values(v).forEach(walk);
    }
  })(res);
  return out.join('\n');
}

// Voice Agents: start one outbound call. Needs workspace key + ids from apps.sarvam.ai.
// Voice Agents: one outbound call. `webhook` gets the outcome and transcript when the call ends;
// `language` (e.g. "Hindi", "English") is the language the agent opens the call in.
export async function startCall({ phone, variables, webhook, language }) {
  const need = ['SARVAM_AGENT_KEY', 'SARVAM_ORG_ID', 'SARVAM_WORKSPACE_ID', 'SARVAM_APP_ID', 'SARVAM_CONNECTION_ID', 'SARVAM_AGENT_NUMBER'];
  const missing = need.filter((n) => !process.env[n]);
  if (missing.length) throw new SarvamError('agent_not_configured', 'Missing ' + missing.join(', '));
  const e = process.env;
  return call(`${AGENTS}/outbounds/v1/orgs/${e.SARVAM_ORG_ID}/workspaces/${e.SARVAM_WORKSPACE_ID}/outbounds`, {
    method: 'POST',
    headers: { 'X-API-Key': e.SARVAM_AGENT_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      app_config: {
        app_id: e.SARVAM_APP_ID, app_version: Number(e.SARVAM_APP_VERSION || 1),
        connection_config: { connection_id: e.SARVAM_CONNECTION_ID, agent_phone_number: e.SARVAM_AGENT_NUMBER },
        agent_variables: variables,
        ...(language ? { app_overrides: { initial_language_name: language } } : {}),
      },
      user_config: { user_phone_number: phone },
      ...(webhook ? { webhook_config: webhook } : {}),
    }),
  });
}
