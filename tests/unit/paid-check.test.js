/* The code check of 2026-12-26: what the save did wrong, made to happen first. Made-up progress only.
   Claude, Opus 5.6 (claude-opus-5-6), 1.2.7. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), S = require('../../js/storage.js');

test('settings and the Sandbox beat changed while storage is full reach the device when there is room', () => {
  const mem = S.memoryStorage(), f = { full: false, getItem: (k) => mem.getItem(k), removeItem: (k) => mem.removeItem(k), setItem(k, v) { if (f.full) throw new Error('QuotaExceededError'); mem.setItem(k, v); } };
  const store = S.createStore(f), st = store.load(); st.stats.notesPlayed = 3; assert.equal(store.save(st), true);
  f.full = true; st.settings.volume = 0.3; assert.equal(store.save(st), false); assert.equal(store.save(st), false); assert.equal(store.atRisk(st), true, 'the page still asks before closing');
  f.full = false; assert.equal(store.save(st), true); assert.equal(S.createStore(mem).load().settings.volume, 0.3); assert.equal(store.atRisk(st), false);
});
test('two tabs never store a meter with the beat of another meter', () => {
  const mem = S.memoryStorage(), one = S.createStore(mem); let s0 = one.load(); const steps = (n) => Object.fromEntries(require('../../js/challenges.js').GRID_ROWS.map((r) => [r.id, Array.from({ length: n }, (_, i) => i === 0)]));
  s0.sandbox.meter = '4/4'; s0.sandbox.pattern = steps(8); one.save(s0);
  const A = S.createStore(mem), a = A.load(), B = S.createStore(mem), b = B.load();
  a.sandbox.meter = '3/4'; a.sandbox.pattern = steps(6); assert.equal(A.save(a), true);
  b.sandbox.pattern = steps(8); const k = Object.keys(b.sandbox.pattern)[0]; b.sandbox.pattern[k][3] = true; assert.equal(B.save(b), true);
  const now = S.createStore(mem).load().sandbox; assert.equal(now.meter, '4/4'); assert.equal(now.pattern[k].length, 8);
});
