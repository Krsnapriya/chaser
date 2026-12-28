import test from 'node:test';
import assert from 'node:assert/strict';
import { Ledger } from '../lib/ledger.mjs';

// A store that behaves like Vercel Blob: writes carry the version they were based on,
// and a write based on an old version is refused.
function versionedStore() {
  let doc = null, version = 0;
  return {
    kind: 'test',
    async read() { return doc && structuredClone(doc); },
    async readVersioned() { await new Promise((r) => setTimeout(r, Math.random() * 5)); return { data: doc && structuredClone(doc), version }; },
    async write(data, v) {
      await new Promise((r) => setTimeout(r, Math.random() * 5));
      if (v !== version) throw Object.assign(new Error('changed'), { conflict: true });
      doc = structuredClone(data); version++;
    },
  };
}

test('simultaneous changes are all kept', async () => {
  const l = new Ledger(versionedStore());
  const c = await l.create({ said: 'x', status: 'reading' });
  await Promise.all(['A', 'B', 'C', 'D'].map((n) => l.change((d) => { d.cases[c.id].events.push({ what: 'note', note: n }); })));
  const notes = (await l.get(c.id)).events.filter((e) => e.what === 'note').map((e) => e.note).sort();
  assert.deepEqual(notes, ['A', 'B', 'C', 'D']);
});
