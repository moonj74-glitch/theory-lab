/* Queue 13: read-vs-write availability at startup, recovery when quota clears,
   and keep() readback. Real modules, synthetic storage only. Signed: Vibe Computer Code. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/storage.js');

// getItem works, setItem always throws (quota full from the very start, probe included)
function fullFromStart(mem) {
  return { m: mem, getItem: (k) => mem.getItem(k), removeItem: (k) => mem.removeItem(k),
           setItem() { throw new Error('QuotaExceededError'); } };
}
// quota can clear later
function clearableFull(mem) {
  const o = { full: true, m: mem, getItem: (k) => mem.getItem(k), removeItem: (k) => mem.removeItem(k),
              setItem(k, v) { if (o.full) throw new Error('QuotaExceededError'); mem.setItem(k, v); } };
  return o;
}
// silently drops writes (no throw, nothing stored)
function dropWrites(mem) {
  return { m: mem, getItem: (k) => mem.getItem(k), removeItem: (k) => mem.removeItem(k), setItem() {} };
}
const done = () => ({ done: true, bonus: [false, false], plays: 1 });

function seedProgress(mem) {
  const st = S.defaultState();
  st.challenges.C1 = done(); st.stats.notesPlayed = 42;
  mem.setItem(S.KEY, JSON.stringify(st));
  return st;
}

test('startup with full quota still loads real stored progress instead of defaults', () => {
  const mem = S.memoryStorage(); const saved = seedProgress(mem);
  const originalBytes = mem.getItem(S.KEY);
  const f = fullFromStart(mem);
  const store = S.createStore(f);
  assert.equal(store.isPersistent(), false, 'writes are unavailable right now');
  const st = store.load();
  assert.equal(store.status(), 'loaded');
  assert.equal(st.challenges.C1.done, true, 'real progress, not defaults');
  assert.equal(st.stats.notesPlayed, 42);
  // a save while full refuses and never shows a false durable save
  st.challenges.C2 = done();
  assert.equal(store.save(st), false);
  assert.equal(mem.getItem(S.KEY), originalBytes, 'original bytes untouched while full');
});

test('saves retry the real storage and recover when the quota clears', () => {
  const mem = S.memoryStorage(); seedProgress(mem);
  const f = clearableFull(mem);
  const store = S.createStore(f);
  const st = store.load();
  assert.equal(st.challenges.C1.done, true, 'readable backend served the save');
  st.challenges.C2 = done();
  assert.equal(store.save(st), false, 'still full');
  assert.equal(store.onlyInThisTab(), true, 'the app must know, so it can ask before closing');
  f.full = false;
  assert.equal(store.save(st), true, 'recovered to real storage once there is room');
  assert.equal(store.isPersistent(), true);
  const reloaded = S.createStore(mem).load();
  assert.equal(reloaded.challenges.C1.done, true);
  assert.equal(reloaded.challenges.C2.done, true);
});

test('startup full + unreadable stored bytes: save refuses and never overwrites them', () => {
  const mem = S.memoryStorage(); mem.setItem(S.KEY, '{not json');
  const f = fullFromStart(mem);
  const store = S.createStore(f);
  const st = store.load();
  assert.equal(store.status(), 'corrupt');
  assert.equal(store.save(st), false);
  assert.equal(mem.getItem(S.KEY), '{not json', 'unreadable bytes preserved');
  assert.equal(store.recoveryBlocked(), true);
});

test('startup full + newer-schema save: refused and left exact', () => {
  const mem = S.memoryStorage();
  const future = JSON.stringify({ schema: S.SCHEMA + 1, challenges: { X9: { done: true } } });
  mem.setItem(S.KEY, future);
  const f = fullFromStart(mem);
  const store = S.createStore(f);
  const st = store.load();
  assert.equal(store.status(), 'future');
  assert.equal(store.save(st), false);
  assert.equal(store.replace(S.defaultState(), st), false);
  assert.equal(store.keep(st), false);
  assert.equal(mem.getItem(S.KEY), future);
  assert.equal(store.newerSaveText(), future);
});

test('reset from another tab while this tab was full: never written back', () => {
  const mem = S.memoryStorage(); seedProgress(mem);
  const f = clearableFull(mem);
  const store = S.createStore(f);
  const st = store.load(); st.challenges.C2 = done();
  assert.equal(store.save(st), false);
  // another tab performs a real reset (new replacement id), then quota clears for us
  const other = S.createStore(mem); other.load(); assert.equal(other.reset() !== null, true);
  f.full = false;
  assert.equal(store.save(st), false, 'stale tab is refused after the reset');
  assert.deepEqual(JSON.parse(mem.getItem(S.KEY)).challenges, {}, 'the reset stands');
});

test('keep() verifies readback: a silently dropped undo copy reports false', () => {
  const mem = S.memoryStorage();
  const store = S.createStore(mem);
  const st = store.load();
  st.challenges.C1 = done();
  assert.equal(store.save(st), true);
  assert.equal(store.keep(st), true, 'normal keep persists');
  assert.equal(store.kept().state.challenges.C1.done, true);
  // now a backend that silently drops writes; mutate so a dropped write would differ
  st.challenges.C2 = done();
  const dropping = S.createStore(dropWrites(mem));
  dropping.load();
  assert.equal(dropping.keep(st), false, 'dropped write is not reported as kept');
  assert.equal(dropping.save(st), false, 'dropped save is not reported as saved');
  assert.equal(dropping.kept().state.challenges.C2, undefined, 'nothing new was actually kept');
});

test('previous accepted saves still round-trip after the availability change', () => {
  const mem = S.memoryStorage();
  const a = S.createStore(mem);
  const st = a.load();
  st.challenges.R1 = done(); st.settings.volume = 0.25;
  assert.equal(a.save(st), true);
  assert.equal(a.isPersistent(), true);
  const b = S.createStore(mem).load();
  assert.equal(b.challenges.R1.done, true);
  assert.equal(b.settings.volume, 0.25);
});
