import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Ledger, fileStore } from '../lib/ledger.mjs';

const path = () => join(mkdtempSync(join(tmpdir(), 'chaser-')), 'c.json');
const fresh = (now) => new Ledger(fileStore(path()), now);

test('only allowed moves', async () => {
  const l = fresh(); const c = await l.create({ amount: 800 });
  await assert.rejects(l.move(c.id, 'called'), /cannot move draft/);
  await l.move(c.id, 'approved'); await l.move(c.id, 'called'); await l.move(c.id, 'waiting');
  await assert.rejects(l.move(c.id, 'approved'));
});

test('survives restart', async () => {
  const file = path();
  const c = await new Ledger(fileStore(file)).create({ amount: 1 });
  assert.equal((await new Ledger(fileStore(file)).get(c.id)).amount, 1);
});

test('reference moves called → waiting with a due date; wakeDue moves it to follow_up on that day', async () => {
  let t = new Date('2026-12-26T10:00:00Z');
  const l = fresh(() => t); const c = await l.create({});
  await l.move(c.id, 'approved'); await l.move(c.id, 'called');
  const w = await l.addRef(c.id, 'REF123', 3);
  assert.equal(w.status, 'waiting'); assert.equal(w.due, '2026-12-29');
  assert.deepEqual(await l.wakeDue(), []);
  t = new Date('2026-12-29T09:00:00Z');
  assert.deepEqual(await l.wakeDue(), [c.id]);
  assert.equal((await l.get(c.id)).status, 'follow_up');
  await l.move(c.id, 'called'); // follow-up call allowed
});

test('days are clamped; duplicate refs not repeated', async () => {
  const l = fresh(() => new Date('2026-12-26T00:00:00Z')); const c = await l.create({});
  await l.addRef(c.id, 'A', 999); const x = await l.addRef(c.id, 'A', 0);
  assert.deepEqual(x.refs, ['A']); assert.equal(x.due, '2026-12-29');
});

test('update cannot change status, refs or calls', async () => {
  const l = fresh(); const c = await l.create({});
  const u = await l.update(c.id, { status: 'resolved', refs: ['x'], amount: 5 });
  assert.equal(u.status, 'draft'); assert.deepEqual(u.refs, []); assert.equal(u.amount, 5);
});

test('resolved is final; erase removes', async () => {
  const l = fresh(); const c = await l.create({});
  for (const s of ['approved', 'called', 'waiting', 'resolved']) await l.move(c.id, s);
  await assert.rejects(l.move(c.id, 'follow_up'));
  await l.erase(c.id); assert.equal(await l.get(c.id), null);
});
