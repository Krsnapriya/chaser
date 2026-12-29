// Case ledger. Kept in a local JSON file, or in Upstash Redis when deployed (Vercel's file system is not kept).
// Every change appends an event; only the moves in MOVES are allowed.
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { todayIST } from './rights.mjs';
import { randomUUID } from 'node:crypto';

export const MOVES = {
  reading: ['draft', 'failed', 'dropped'],
  failed: ['dropped'],
  draft: ['approved', 'dropped'],
  approved: ['called', 'dropped'],
  called: ['waiting', 'follow_up', 'escalated', 'approved'], // approved again only to call back after a busy or unanswered line
  waiting: ['follow_up', 'resolved', 'escalated'],
  follow_up: ['called', 'resolved', 'escalated', 'dropped'],
  escalated: ['resolved', 'dropped'],
  resolved: [],
  dropped: [],
};

export function fileStore(file) {
  return {
    kind: 'file',
    async read() { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; } },
    async write(data) {
      await mkdir(dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
      await writeFile(tmp, JSON.stringify(data, null, 2));
      await rename(tmp, file);
    },
  };
}

export function upstashStore(url, token, key = 'chaser:ledger') {
  const run = async (cmd) => {
    const r = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`store ${r.status}`);
    return (await r.json()).result;
  };
  return {
    kind: 'upstash',
    async read() { const v = await run(['GET', key]); return v ? JSON.parse(v) : null; },
    async write(data) { await run(['SET', key, JSON.stringify(data)]); },
  };
}

// Vercel Blob, private store (no SDK: two plain HTTP calls). The ledger is one JSON file.
export function blobStore(token, pathname = 'chaser/ledger.json') {
  const storeId = token.split('_')[3];
  const url = `https://${storeId}.private.blob.vercel-storage.com/${pathname}`;
  // Reads can lag behind writes for a moment. This instance remembers what it last wrote and
  // which versions it replaced: if a read returns one of those, its own copy is newer.
  let mine = null;
  const replaced = new Set();
  return {
    kind: 'blob',
    async read() { return (await this.readVersioned()).data; },
    // Returns the data and its etag, so write() can refuse to overwrite a newer copy.
    async readVersioned() {
      const r = await fetch(`${url}?cache=0&t=${Date.now()}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
      if (r.status === 404) return mine ? structuredClone(mine) : { data: null, version: null };
      if (!r.ok) throw new Error(`store ${r.status}`);
      const version = (r.headers.get('etag') || '').replace(/^W\//, '') || null; // compressed reads give a weak etag
      if (mine && version !== mine.version && replaced.has(version)) return structuredClone(mine);
      return { data: JSON.parse(await r.text()), version };
    },
    async write(data, version) {
      const r = await fetch(`https://vercel.com/api/blob/?pathname=${encodeURIComponent(pathname)}`, {
        method: 'PUT',
        headers: {
          authorization: `Bearer ${token}`, 'x-api-version': '13', 'x-vercel-blob-access': 'private',
          'x-allow-overwrite': '1', 'x-add-random-suffix': '0', 'x-content-type': 'application/json', 'x-cache-control-max-age': '60',
          ...(version ? { 'x-if-match': version } : {}),
        },
        body: JSON.stringify(data),
        signal: AbortSignal.timeout(8000),
      });
      if (r.status === 412) throw Object.assign(new Error('store changed meanwhile'), { conflict: true });
      if (!r.ok) throw new Error(`store ${r.status} ${(await r.text()).slice(0, 120)}`);
      const next = (await r.json().catch(() => ({}))).etag;
      if (version) replaced.add(version);
      mine = next ? { data: structuredClone(data), version: next } : null;
    },
  };
}

export function storeFromEnv(file) {
  if (process.env.BLOB_READ_WRITE_TOKEN) return blobStore(process.env.BLOB_READ_WRITE_TOKEN.trim());
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstashStore(url.trim(), token.trim()) : fileStore(file);
}

export class Ledger {
  constructor(store, now = () => new Date()) { this.store = store; this.now = now; }

  async data() { return (await this.store.read()) || { cases: {} }; }

  // Read, change, write. Throws (and writes nothing) if fn throws.
  // With a versioned store, a write that lost a race is retried on fresh data,
  // so near-simultaneous updates (tool call, call end, webhook) never erase each other.
  // Stores without versions (the local file) are changed one at a time in this process.
  change(fn) {
    if (this.store.readVersioned) return this.changeVersioned(fn);
    const run = (this.queue || Promise.resolve()).then(() => this.changeVersioned(fn));
    this.queue = run.catch(() => {});
    return run;
  }

  async changeVersioned(fn) {
    for (let attempt = 0; ; attempt++) {
      const { data, version } = this.store.readVersioned ? await this.store.readVersioned() : { data: await this.store.read(), version: null };
      const d = data || { cases: {} };
      const out = fn(d);
      try { await this.store.write(d, version); return out; }
      catch (e) { if (!e.conflict || attempt >= 6) throw e; await new Promise((r) => setTimeout(r, 50 + Math.random() * 200)); }
    }
  }

  stamp() { return this.now().toISOString(); }

  create(fields) {
    return this.change((d) => {
      const id = randomUUID().slice(0, 8);
      const at = this.stamp();
      d.cases[id] = { refs: [], calls: [], due: null, ...fields, id, status: 'draft', created: at, events: [{ at, what: 'created' }] };
      return d.cases[id];
    });
  }

  async get(id) { return (await this.data()).cases[id] || null; }
  // All cases, or only one owner's (each phone has its own random owner id).
  async list(owner) {
    return Object.values((await this.data()).cases).filter((c) => owner === undefined || c.owner === owner).sort((a, b) => b.created.localeCompare(a.created));
  }

  move(id, to, note = '') {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c) throw Object.assign(new Error('No such case'), { status: 404 });
      if (!MOVES[c.status].includes(to)) throw Object.assign(new Error(`cannot move ${c.status} → ${to}`), { status: 409 });
      c.status = to;
      c.events.push({ at: this.stamp(), what: to, note });
      return c;
    });
  }

  update(id, fields, what = 'updated') {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c) throw Object.assign(new Error('No such case'), { status: 404 });
      const safe = { ...fields };
      for (const k of ['status', 'id', 'events', 'created', 'refs', 'calls', 'permission', 'granted']) delete safe[k];
      Object.assign(c, safe);
      c.events.push({ at: this.stamp(), what });
      return c;
    });
  }

  addCall(id, call) {
    return this.change((d) => {
      const c = d.cases[id];
      c.calls.push({ at: this.stamp(), ...call });
      return c;
    });
  }

  // Saves a reference number and the follow-up date; moves a called case to waiting.
  addRef(id, ref, days = 3, anchor = null) {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c) throw Object.assign(new Error('No such case'), { status: 404 });
      const n = Math.min(Math.max(Number(days) || 3, 1), 30);
      const due = new Date(Date.parse((anchor || todayIST(this.now())) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
      // Every follow-up date is kept; a later one never hides an earlier one.
      (c.dueLog ||= []).push({ at: this.stamp(), due, ref: ref || null, previous: c.due || null });
      c.due = due;
      if (ref && !c.refs.includes(ref)) c.refs.push(ref);
      c.events.push({ at: this.stamp(), what: 'reference', note: ref || '(none given)' });
      if (c.status === 'called') { c.status = 'waiting'; c.events.push({ at: this.stamp(), what: 'waiting' }); }
      return c;
    });
  }

  // Moves every waiting case whose date has come to follow_up. Returns the moved ids.
  wakeDue() {
    const today = todayIST(this.now());
    return this.change((d) => Object.values(d.cases)
      .filter((c) => c.status === 'waiting' && !c.demo && c.due && c.due <= today)
      .map((c) => { c.status = 'follow_up'; c.events.push({ at: this.stamp(), what: 'follow_up', note: 'follow-up date reached' }); return c.id; }));
  }

  // Settings and push subscriptions belong to one owner (one phone).
  async settings(owner = '') { return { callBack: 'never', myNumber: '', ...(((await this.data()).settingsBy || {})[owner] || {}) }; }
  setSettings(owner, next) { return this.change((d) => { const all = (d.settingsBy ||= {}); all[owner] = { ...(all[owner] || {}), ...next }; return all[owner]; }); }
  async subs(owner = '') { return Object.values(((await this.data()).subsBy || {})[owner] || {}); }
  addSub(owner, sub) { return this.change((d) => { ((d.subsBy ||= {})[owner] ||= {})[sub.endpoint] = sub; return true; }); }
  dropSub(owner, endpoint) { return this.change((d) => { if (d.subsBy?.[owner]) delete d.subsBy[owner][endpoint]; return true; }); }

  // Money the user confirmed, per debt. Only appended.
  addReceipts(id, receipts) {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c) throw Object.assign(new Error('No such case'), { status: 404 });
      (c.receipts ||= []).push(...receipts);
      for (const r of receipts) c.events.push({ at: this.stamp(), what: 'money received', note: `${r.part} ₹${r.amount} on ${r.date} (${r.how})` });
      return c;
    });
  }

  // A sealed promise from a call (see lib/promise.mjs). Kept in order; never edited.
  addPromise(id, promise, transcript) {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c) throw Object.assign(new Error('No such case'), { status: 404 });
      (c.promises ||= []).push(promise);
      (c.transcripts ||= []).push(transcript);
      c.events.push({ at: this.stamp(), what: 'promise sealed', note: promise.reference || promise.outcome });
      return c;
    });
  }

  // Permission the user is being asked for, and the record of what they allowed.
  askPermission(id, request) {
    return this.change((d) => {
      const c = d.cases[id];
      c.permission = { ...request, asked: this.stamp() };
      c.events.push({ at: this.stamp(), what: 'permission asked', note: request.action });
      return c;
    });
  }
  grant(id, action) {
    return this.change((d) => {
      const c = d.cases[id];
      if (!c?.permission || c.permission.action !== action) throw Object.assign(new Error('Nothing is waiting for that permission.'), { status: 409 });
      (c.granted ||= []).push({ ...c.permission, granted: this.stamp() });
      c.permission = null;
      c.events.push({ at: this.stamp(), what: 'permission granted', note: action });
      return c;
    });
  }
  deny(id) {
    return this.change((d) => {
      const c = d.cases[id];
      if (c?.permission) c.events.push({ at: this.stamp(), what: 'permission declined', note: c.permission.action });
      if (c) c.permission = null;
      return c;
    });
  }

  erase(id) { return this.change((d) => { delete d.cases[id]; return true; }); }
}
