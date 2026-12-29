const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k.includes('-') || k === 'role') e.setAttribute(k, v); else e[k] = v; } e.append(...kids.filter((k) => k != null)); return e; };
let recorder = null, chunks = [];

// A random id for this phone: the server shows and acts on this phone's cases only.
const OWNER = localStorage.owner || (localStorage.owner = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''));
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { ...(opts.headers || {}), 'x-chaser-owner': OWNER } });
  const isJSON = (r.headers.get('content-type') || '').includes('json');
  const body = isJSON ? await r.json() : await r.blob();
  if (!r.ok) throw new Error((isJSON && body.error) || 'Something went wrong');
  return body;
}
const post = (path, data) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data || {}) });
const say = (t) => { $('msg').textContent = t || ''; };
const banner = (t) => { $('banner').textContent = t; $('banner').classList.toggle('hidden', !t); };
const lang = () => $('lang').value;

// Remember the language and care number between visits.
$('lang').value = localStorage.lang || 'hi-IN';
$('care').value = localStorage.care || '';
$('lang').onchange = () => { localStorage.lang = lang(); };
$('callLang').value = localStorage.callLang || 'English';
$('callLang').onchange = () => { localStorage.callLang = $('callLang').value; };
api('/api/status').then((st) => { $('sampleBox').classList.toggle('hidden', !st.sample); if (st.sampleKind === 'script') $('sampleWhat').textContent = 'Plays a written call with a fictional bank that dodges: says it is resolved, offers less, then commits. No one is dialled; this is not a real call.'; }).catch(() => {});
$('sample').onclick = async () => {
  try { const r = await post('/api/sample', { language: lang() }); banner(r.message); load(); $('cases').scrollIntoView({ behavior: 'smooth' }); }
  catch (e) { say(e.message); }
};

// ---------- install + notifications ----------
let swReg = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then((r) => { swReg = r; checkNotif(); }).catch(() => {});

function checkNotif() {
  const can = swReg && 'PushManager' in window && 'Notification' in window;
  $('notifBox').classList.toggle('hidden', !can || Notification.permission === 'granted');
  if (can && Notification.permission === 'granted') subscribe().catch(() => {});
}

async function subscribe() {
  const { key } = await api('/api/push/key');
  if (!key) return;
  const sub = (await swReg.pushManager.getSubscription()) || await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await post('/api/push/subscribe', sub.toJSON());
}

$('notifOn').onclick = async () => {
  if ((await Notification.requestPermission()) === 'granted') { await subscribe().catch((e) => say(e.message)); }
  checkNotif();
};

// ---------- new task ----------
$('mic').addEventListener('pointerdown', async (ev) => {
  ev.preventDefault();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream); chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      $('mic').textContent = '… listening';
      try {
        const blob = new Blob(chunks, { type: recorder.mimeType });
        const r = await api('/api/listen', { method: 'POST', headers: { 'content-type': blob.type }, body: blob });
        $('said').value = r.text;
        if ([...$('lang').options].some((o) => o.value === r.language)) { $('lang').value = r.language; localStorage.lang = r.language; }
      } catch (e) { say(e.message); }
      $('mic').textContent = '🎙 Hold to speak';
    };
    recorder.start(); $('mic').textContent = '● Recording… release to stop';
  } catch { say('Microphone not available. Type instead.'); }
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('mic').addEventListener(ev, () => recorder?.state === 'recording' && recorder.stop());

// Phone photos are big: shrink to 1600 px JPEG before upload. PDFs go as they are.
async function billPayload() {
  const f = $('bill').files[0];
  if (!f) return null;
  let blob = f;
  if (f.type.startsWith('image/')) {
    const img = await createImageBitmap(f);
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  }
  if (blob.size > 3 * 1024 * 1024) throw new Error('The bill file is too large (3 MB max).');
  const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  return { data, type: blob.type || 'application/pdf', name: f.name.replace(/\.\w+$/, '') + (blob.type === 'image/jpeg' ? '.jpg' : '.pdf') };
}

$('hand').onclick = async () => {
  say(''); $('hand').disabled = true; $('hand').textContent = 'Sending…';
  try {
    localStorage.care = $('care').value.trim();
    const r = await post('/api/tasks', { said: $('said').value.trim(), language: lang(), careNumber: $('care').value.trim(), ownNumber: !!$('own')?.checked, callLanguage: $('callLang').value, bill: await billPayload() });
    banner(r.message);
    $('said').value = ''; $('bill').value = '';
    load();
    if (Notification?.permission !== 'granted') $('notifBox').classList.remove('hidden');
  } catch (e) { say(e.message); }
  $('hand').disabled = false; $('hand').textContent = 'Hand it to Chaser';
};

// ---------- tasks ----------
$('brief').onclick = async () => {
  try {
    const r = await post('/api/briefing', { language: lang() });
    $('briefText').textContent = r.local; load();
    const audio = await post('/api/speak', { text: r.local, language: lang() });
    new Audio(URL.createObjectURL(audio)).play();
  } catch (e) { say(e.message); }
};

const LABEL = { reading: 'Reading your bill…', draft: 'Waiting for you', approved: 'Allowed', called: 'On the call', waiting: 'Waiting for company', follow_up: 'Follow-up due', resolved: 'Resolved', escalated: 'Escalated', dropped: 'Dropped', failed: "Couldn't do it" };
const HOT = ['draft', 'follow_up'];

function permCard(c) {
  const p = c.permission;
  const allow = el('button', { textContent: 'Allow', onclick: () => act(c.id, 'allow', { action: p.action }) });
  const no = el('button', { className: 'ghost', textContent: 'Not now', onclick: () => act(c.id, 'decline') });
  return el('div', { className: 'perm' },
    el('b', { textContent: p.action === 'follow_up_call' ? 'Allow Chaser to call again?' : 'Allow Chaser to make this call?' }),
    el('ul', {}, ...p.will.map((w) => el('li', { textContent: w }))),
    el('div', { className: 'muted', textContent: p.never }),
    el('div', { className: 'row' }, allow, no));
}

async function act(id, action, body) {
  try {
    const r = await post(`/api/case/${id}/${action}`, body);
    if (r.message) banner(r.message);
    load();
  } catch (e) { say(e.message); }
}

// Where the case is, in five plain steps. "Money back" lights only when you confirmed every debt.
const STEPS = ['Read', 'Your OK', 'Call', 'Promise', 'Money back'];
function steps(c) {
  const at = { reading: 0, draft: 1, approved: 2, called: 2, waiting: 3, follow_up: 3, escalated: 3, resolved: 5, dropped: -1, failed: -1 }[c.status] ?? 0;
  if (at < 0) return null;
  return el('ol', { className: 'steps', 'aria-label': `Step ${Math.min(at + 1, 5)} of 5` },
    ...STEPS.map((t, i) => el('li', { className: i < at ? 'done' : i === at ? 'now' : '', textContent: t })));
}

function caseRow(c) {
  const btn = (text, fn, ghost = true) => el('button', { className: (ghost ? 'ghost ' : '') + 'small', textContent: text, onclick: fn });
  const amt = c.amount != null ? ` · ₹${c.amount.toLocaleString('en-IN')}` : '';
  const meta = [c.account ? 'A/c ' + c.account : null, c.refs.length ? 'Ref ' + c.refs.at(-1) : null, c.due ? 'Check-back ' + c.due : null, c.calls.length ? c.calls.length + ' call(s)' : null].filter(Boolean).join(' · ');
  const d = el('div', { className: 'case', id: 'case-' + c.id },
    el('div', { className: 'case-head' }, el('span', { textContent: `${c.biller || 'Bill'}${amt}` }), el('span', { className: 'pill' + (HOT.includes(c.status) || c.permission ? ' hot' : ''), textContent: c.permission ? 'Needs your OK' : LABEL[c.status] || c.status })),
    steps(c),
    meta ? el('div', { className: 'muted', textContent: meta }) : null,
    c.status === 'reading' ? el('div', { className: 'muted', textContent: 'Chaser is reading the bill in the background. You can close the app.' }) : null);

  if (c.missing?.length && c.status === 'draft') {
    const inp = el('input', { inputMode: 'numeric', placeholder: 'Amount in ₹', style: 'flex:1;min-width:120px' });
    d.append(el('div', { className: 'perm' }, el('b', { textContent: c.missing[0] }), el('div', { className: 'row' }, inp, btn('Save', () => act(c.id, 'answer', { amount: inp.value }), false))));
  }
  if (c.rights) d.append(owedCard(c));
  if (c.promises?.length) d.append(promiseCard(c));
  if (c.reconciliation?.obligations?.length && c.promises?.length) d.append(ledgerCard(c));
  if (c.auth) d.append(el('div', { className: 'perm', style: 'border-color:#e8836d' },
    el('b', { textContent: c.auth.action === 'refuse' ? 'Chaser refused a request for a secret' : c.auth.action === 'escalate' ? 'The bank would not deal with Chaser' : 'Customer verification required' }),
    el('div', { className: 'muted', textContent: c.auth.message }),
    el('div', { className: 'muted', textContent: `The bank said: “${c.auth.requests[0].said}”` }),
    el('div', { className: 'muted', textContent: 'Chaser never reads, stores or shares an OTP, PIN, CVV or password. Your case, amounts and deadlines are kept as they were.' })));
  if (c.permission) d.append(permCard(c));
  if (c.checks?.length && ['draft', 'approved'].includes(c.status)) d.append(el('div', { className: 'muted', textContent: 'Good to keep handy: ' + c.checks.join(' ') }));

  const row = el('div', { className: 'row' });
  if (['called', 'waiting'].includes(c.status)) {
    const inp = el('input', { placeholder: 'Reference no. (if you got one)', style: 'flex:1;min-width:150px' });
    row.append(inp, btn('Save', () => act(c.id, 'reference', { reference: inp.value })));
  }
  if (['waiting', 'follow_up', 'escalated'].includes(c.status)) row.append(btn('Money received…', () => receivedForm(c, d), false));
  if (['called', 'waiting', 'follow_up'].includes(c.status)) row.append(btn('Escalate', () => act(c.id, 'escalate')));
  if (!['reading', 'failed'].includes(c.status)) row.append(btn('Complaint letter', async () => {
    try {
      const r = await post(`/api/case/${c.id}/letter`);
      d.querySelector('pre')?.remove();
      d.append(el('pre', { textContent: r.local ? `${r.local}\n\n— English —\n\n${r.english}` : r.english }));
    } catch (e) { say(e.message); }
  }));
  row.append(btn('Delete', () => act(c.id, 'erase')));
  d.append(row);
  if (['waiting', 'follow_up', 'escalated'].includes(c.status)) d.append(el('div', { className: 'next', textContent: c.nextStep }));
  return d;
}

// What the bank owes, worked out by code from the RBI rule (never by the model).
function owedCard(c) {
  const r = c.rights, rs = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const mine = r.payee === 'you';
  const title = mine ? (r.compensation ? 'The bank owes you extra' : 'Within the RBI deadline')
    : r.daysLate ? `The bank is ${r.daysLate} day${r.daysLate > 1 ? 's' : ''} past the RBI deadline` : 'Within the RBI deadline';
  const note = mine
    ? (r.compensation ? `Your money: ${rs(c.amount)}. Compensation: ${r.daysLate} day${r.daysLate > 1 ? 's' : ''} past the deadline (${r.deadline}) × ₹100, credited to you without a claim.`
      : `The bank has until ${r.deadline} to return it. After that it owes you ₹100 a day.`)
    : `It had to reverse your ${rs(c.amount)} by ${r.deadline}. RBI's ₹100-a-day penalty for this kind of payment goes ${r.payee === 'receiver' ? 'to the receiver' : 'to whoever the rule names'}, so Chaser asks for your money back, not the penalty.`;
  return el('div', { className: 'owed' },
    el('b', { textContent: title }),
    mine && r.compensation ? el('div', { className: 'big', textContent: `${rs(c.amount)} + ${rs(r.compensation)}` }) : null,
    el('div', { className: 'muted', textContent: note }),
    el('div', { className: 'muted', textContent: `As of ${r.asOf}. ${r.rule}` }),
    c.source ? el('a', { href: c.source.url, target: '_blank', rel: 'noopener', textContent: `Source: ${c.source.ref}`, className: 'muted' }) : null);
}

// What kind of statement it was, as code typed it.
const TYPE = { explicit: 'They committed', superseding: 'They asked for more time', partial: 'Part offered only', tentative: 'No commitment ("we\'ll try")',
  conditional: 'Conditional only', status: 'Status update only', settlement: 'They say it was paid', refusal: 'Refused', acknowledgement: 'Complaint noted only',
  contradiction: 'Contradicted earlier promise', unverifiable: 'Nothing verifiable', withdrawn: 'Promise taken back', confirmed: 'They said yes when Chaser read it back', probable: 'Probably firm: please check', retraction: 'Taken back', reported: 'Repeated your request only' };
// Everything else the company said, each line with the reason it is not a promise.
const WHY = { tentative: 'a hedge, not a promise', conditional: 'only if a condition is met', status: 'a status update, not a promise', settlement: 'a claim it was paid: stays open until you confirm',
  refusal: 'a refusal', acknowledgement: 'complaint noted only', other: 'no commitment', reported: 'repeating your request', retraction: 'taking it back', contradiction: 'contradicts an earlier line' };
function whyNot(p) {
  const rest = (p.statements || []).filter((x) => x.text !== p.quote && WHY[x.type]);
  if (!rest.length) return null;
  return el('details', { style: 'margin:6px 0' }, el('summary', { className: 'muted', textContent: `What else they said, and why it doesn't count (${rest.length})` }),
    el('ul', { style: 'margin:6px 0;padding-left:18px' }, ...rest.map((x) => el('li', { className: 'muted' }, `“${x.text}” `, el('b', { textContent: `→ ${why(x)}` })))));
}
// Plain reasons for the commonest evasions, before the generic type.
function why(x) {
  const t = x.text.toLowerCase();
  if (/\b(resolved|closed|close the complaint|close this)\b/.test(t)) return 'closing a ticket is not paying you';
  if (/\bapproved\b/.test(t)) return 'approved is not paid, and not a date';
  if (/\b(reference|ticket|complaint (number|id))\b/.test(t) && x.type !== 'refusal') return 'reference noted';
  return WHY[x.type];
}
// What the company promised on the call, from the transcript, sealed.
function promiseCard(c) {
  const p = c.promises.at(-1);
  const hear = el('button', { className: 'ghost small', textContent: '🔊 Hear it in my language', onclick: async () => {
    try { new Audio(URL.createObjectURL(await post(`/api/case/${c.id}/hear`))).play(); } catch (e) { say(e.message); }
  } });
  const show = el('button', { className: 'ghost small', textContent: 'Show transcript', onclick: async () => {
    try {
      const t = await api(`/api/case/${c.id}/transcript`);
      d.querySelector('pre')?.remove();
      d.append(el('pre', { textContent: t.transcripts.at(-1) || '(empty)' }));
    } catch (e) { say(e.message); }
  } });
  const firm = ['explicit', 'superseding', 'partial', 'confirmed'].includes(p.type) && (p.amount || p.days);
  const d = el('div', { className: 'promise ' + (firm ? 'firm' : ['unverifiable', 'acknowledgement', 'withdrawn'].includes(p.type) ? 'none' : '') },
    el('span', { className: 'kind', textContent: TYPE[p.type] || 'Call result' }),
    el('b', { style: 'display:block', textContent: p.reference ? `Complaint reference ${p.reference}` : 'No reference given' }),
    el('div', { className: 'muted', textContent: [p.amount ? `₹${p.amount.toLocaleString('en-IN')}${p.amountRole === 'offered' ? ' offered' : ''}` : null, p.days ? `within ${p.days} ${p.dayType === 'working' ? 'working ' : ''}day${p.days > 1 ? 's' : ''}` : null, !p.days && p.deadline?.kind === 'range' ? `${p.deadline.min}–${p.deadline.max} days said, no firm date` : null, !p.days && p.deadline?.kind === 'date' ? `"by ${p.deadline.text}", date not firm` : null, p.indicativeDays ? `"${p.indicativeDays} days" said, not promised` : null, p.compensation === 'refused' ? 'compensation refused' : null, p.at ? `on ${p.at.slice(0, 10)}` : null].filter(Boolean).join(' · ') }),
    p.quote ? el('q', { textContent: p.quote }) : null,
    p.needsConfirm ? el('div', { className: 'next', textContent: 'The wording was unusual, so check this against the call before relying on it. Chaser will ask them to confirm it on the next call.' }) : null,
    p.confirmedBy ? el('div', { className: 'muted', textContent: `Chaser read the terms back; they replied: "${p.confirmedBy}"` }) : null,
    p.withdrawn ? el('div', { className: 'muted', textContent: `Then they took it back: "${p.withdrawn}"` }) : null,
    whyNot(p),
    el('div', { className: 'seal' + (c.sealsOK === false ? ' bad' : ''), textContent: c.sealsOK === false ? '⚠ Record changed after sealing' : `🔒 Sealed from the call transcript · ${p.hash.slice(0, 12)}` }),
    c.calls.some((k) => k.sample) ? el('div', { className: 'muted', textContent: c.calls.some((k) => k.sampleKind === 'script') ? 'Sample case: a written call script with a fictional bank, not a real call.' : 'Sample case: this is the recording of a real test call.' }) : null,
    el('div', { className: 'row' }, hear, show));
  return d;
}

// What is still owed: each debt on its own line, with a bar of received / promised / open.
// Only you can close a line. Words always say the state; colour only repeats it.
function ledgerCard(c) {
  const r = c.reconciliation, rs = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  const k = r.clocks;
  const pct = (n, o) => `${Math.max(0, Math.min(100, (100 * n) / (o || 1)))}%`;
  const lines = r.obligations.map((o) => {
    const prom = o.open && o.promised ? Math.min(o.open, o.promised - (o.received || 0)) : 0;
    return el('div', { className: 'oline' + (o.open ? ' open' : ' done') },
      el('div', { className: 'top' }, el('span', { textContent: o.label }), el('span', { className: 'st', textContent: o.open ? `${rs(o.open)} still owed` : 'Received ✓' })),
      el('div', { className: 'bar', role: 'img', 'aria-label': `${rs(o.received)} received${prom > 0 ? `, ${rs(prom)} promised` : ''}, ${rs(o.open)} open of ${rs(o.owed)}` },
        el('i', { style: `width:${pct(o.received, o.owed)}` }), prom > 0 ? el('i', { className: 'p', style: `width:${pct(prom, o.owed)}` }) : null),
      el('div', { className: 'muted', textContent: `Owed ${rs(o.owed)} · received ${rs(o.received)}${prom > 0 ? ` · ${rs(prom)} promised, not yet received` : ''}` }),
      o.part === 'compensation' && o.stance === 'refused' ? el('div', { className: 'muted', textContent: 'They refused this on the call. A refusal does not cancel an RBI entitlement.' }) : null,
      o.part === 'compensation' && o.frozen ? el('div', { className: 'muted', textContent: `Stopped growing on ${o.asOf}, when your money came back (${o.daysLate} days late).` }) : null,
      o.part === 'principal' && o.companySaysPaid && o.open ? el('div', { className: 'muted', textContent: 'They said it was already paid. It stays open until you confirm it arrived.' }) : null);
  });
  const chips = [k.transaction ? ['Paid', k.transaction] : null, k.rbiDeadline ? ['RBI deadline', k.rbiDeadline] : null,
    ...k.promised.map((p) => [p.type === 'superseding' ? 'Extension to' : 'They promised', p.due]), k.settled ? ['Money back', k.settled] : null].filter(Boolean);
  return el('div', { className: 'ledger' + (r.resolved ? ' paid' : '') },
    el('div', { className: 'total' }, el('b', { textContent: r.resolved ? 'Fully paid, confirmed by you' : 'Still owed to you' }), el('span', { className: 'amt', textContent: r.resolved ? '₹0' : rs(r.open) })),
    ...lines,
    el('div', { className: 'clock', 'aria-label': 'Dates, each kept separately' }, ...chips.map(([t, d]) => el('span', { textContent: `${t} ${d}` })),
      k.missed ? el('span', { className: 'miss', textContent: `${k.missed} promise${k.missed > 1 ? 's' : ''} missed` }) : null));
}

// You say what actually arrived, per debt. Chaser never takes the company's word for it.
function receivedForm(c, d) {
  d.querySelector('.recv')?.remove();
  const os = c.reconciliation?.obligations || [];
  const ins = os.filter((o) => o.open).map((o) => [o, el('input', { inputMode: 'numeric', value: o.part === 'principal' ? o.open : '', placeholder: `${o.label}: ₹ received` })]);
  const date = el('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
  const box = el('div', { className: 'perm recv' }, el('b', { textContent: 'What arrived in your account?' }),
    ...ins.map(([o, i]) => el('label', { className: 'muted' }, `${o.label} (open ₹${o.open.toLocaleString('en-IN')})`, i)),
    el('label', { className: 'muted' }, 'On', date),
    el('div', { className: 'row' }, btn('Save', () => {
      const body = { date: date.value };
      for (const [o, i] of ins) body[o.part] = Number(i.value || 0);
      act(c.id, 'resolve', body);
    }, false)));
  d.append(box);
}

let timer = null;
async function load() {
  const { cases } = await api('/api/cases');
  $('cases').replaceChildren(...(cases.length ? cases.map(caseRow) : ['No tasks yet.']));
  const focus = new URLSearchParams(location.search).get('case');
  if (focus) $('case-' + focus)?.scrollIntoView({ block: 'center' });
  // While the app is open and something is in progress, refresh quietly. Work never depends on this.
  clearTimeout(timer);
  if (cases.some((c) => ['reading', 'approved', 'called'].includes(c.status))) timer = setTimeout(load, 4000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) load().catch(() => {}); });
load().catch(() => {});

// ---------- settings ----------
api('/api/settings').then((st) => { $('callBack').value = st.callBack; $('myNumBox').classList.toggle('hidden', st.callBack !== 'result'); $('myNum').placeholder = st.myNumber || 'Your number (test list only)'; }).catch(() => {});
$('callBack').onchange = async () => {
  const on = $('callBack').value === 'result';
  $('myNumBox').classList.toggle('hidden', !on);
  if (!on) { try { await post('/api/settings', { callBack: 'never' }); banner('Chaser will only send notifications.'); } catch (e) { say(e.message); } }
};
$('saveSet').onclick = async () => {
  try { await post('/api/settings', { callBack: 'result', myNumber: $('myNum').value }); banner('Chaser will call you once with each result.'); }
  catch (e) { say(e.message); }
};
