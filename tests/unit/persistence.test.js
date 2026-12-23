/* Progress, undo and recovery when storage fails, data is damaged or newer, and tabs cross. Real modules, invented saves. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../js/storage.js');
const C = require('../../js/challenges.js');
const { browser, random } = require('./tabs.js');
const { cacheName } = require('../../tools/cache-name.js');
const K = S.KEY, PREV = K + '.previous', OLD = K + '.unreadable';
const done = (plays = 1) => ({ done: true, bonus: [false, false], plays });
const disk = (m) => JSON.parse(m.getItem(K));
const ids = (state) => Object.keys(state.challenges).sort().join();
const fresh = (m) => S.createStore(m).load();
function wrap(m, over) { return Object.defineProperties({ getItem: (k) => m.getItem(k), setItem: (k, v) => m.setItem(k, v), removeItem: (k) => m.removeItem(k), key: (i) => m.key(i), get length() { return m.length; } }, Object.getOwnPropertyDescriptors(over || {})); }
function quota(m) { const o = wrap(m, { full: false, setItem(k, v) { if (o.full) throw new Error('QuotaExceededError'); m.setItem(k, v); } }); return o; }
function seed(m, change) { const s = S.defaultState(); s.challenges.C1 = done(); if (change) change(s); m.setItem(K, JSON.stringify(s)); return m.getItem(K); }
const notes = (m) => Array.from({ length: m.length }, (_, i) => m.key(i)).filter((k) => k.startsWith(S.NOTE_PREFIX));
function crossing(m) { const o = wrap(m, { hook: null, setItem(k, v) { if (k === K && o.hook) { const h = o.hook; o.hook = null; h(); } m.setItem(k, v); } }); return o; }

test('the offline copy has a name of its own for these exact files, so installed games get the update', () => {
  const sw = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'sw.js'), 'utf8');
  assert.ok(sw.includes("'" + cacheName(sw) + ":'"), 'run npm run build: a game file changed after sw.js was stamped');
});

/* ---------- Knowing what is not stored ---------- */
test('storage full at the start: progress is shown, new progress is known to be only here, then stored when there is room', () => {
  const m = S.memoryStorage(), before = seed(m), q = quota(m); q.full = true;
  const s = S.createStore(q), st = s.load();
  assert.equal(s.isFull(), true); assert.equal(s.atRisk(st), false, 'nothing new yet: closing is safe');
  st.challenges.R1 = done();
  assert.equal(s.atRisk(st), true); assert.equal(s.save(st), false); assert.equal(s.onlyInThisTab(), true); assert.equal(s.atRisk(st), true);
  assert.equal(s.save(st), false, 'still not stored, however often it is asked'); assert.equal(m.getItem(K), before);
  q.full = false; assert.equal(s.save(st), true); assert.equal(s.onlyInThisTab(), false); assert.equal(s.atRisk(st), false);
  assert.equal(ids(fresh(m)), 'C1,R1');
});
test('a write that silently does nothing is noticed', () => {
  const m = S.memoryStorage(); seed(m); const w = wrap(m, { drop: true, setItem(k, v) { if (!(w.drop && k === K)) m.setItem(k, v); } });
  const s = S.createStore(w), st = s.load(); st.challenges.R1 = done();
  assert.equal(s.save(st), false); assert.equal(s.onlyInThisTab(), true); assert.equal(s.atRisk(st), true);
  w.drop = false; assert.equal(s.save(st), true); assert.equal(ids(fresh(m)), 'C1,R1');
});
test('closing is safe or not, as the player would expect', () => {
  const m = S.memoryStorage(); let s = S.createStore(m), st = s.load();
  assert.equal(s.atRisk(st), false, 'new player'); st.stats.notesPlayed = 3; assert.equal(s.atRisk(st), true); s.save(st); assert.equal(s.atRisk(st), false);
  st.sandbox.tempo = 140; assert.equal(s.atRisk(st), true, 'a chosen setting counts'); s.save(st);
  const other = S.createStore(m), so = other.load(); so.challenges.R1 = done(); other.save(so); other.reset();
  assert.equal(s.wasReplaced(), true); assert.equal(s.atRisk(st), false, 'reset elsewhere, all of it in the undo copy');
  s = S.createStore(m); st = s.load(); const b = S.createStore(m); b.load(); b.reset(); st.challenges.E1 = done();
  assert.equal(s.atRisk(st), true, 'progress made after a reset elsewhere is stored nowhere');
  m.setItem(K, '{"schema":7}'); s = S.createStore(m); st = s.load(); assert.equal(s.atRisk(st), false); st.challenges.E1 = done(); assert.equal(s.atRisk(st), true);
  s = S.createStore(null); st = s.load(); st.challenges.E1 = done(); assert.equal(s.atRisk(st), false, 'no storage at all: said at the start');
});
test('a cut-off tab hears about a reset or a newer version, and still offers undo', () => {
  const m = S.memoryStorage(); seed(m); const first = S.createStore(m); first.load(); first.reset();
  const q = quota(m), a = S.createStore(q), st = a.load(); q.full = true; st.challenges.R1 = done(); a.save(st);
  assert.equal(a.wasReplaced(), false); assert.equal(ids(a.kept().state), 'C1');
  const b = S.createStore(m); b.load(); b.reset(); assert.equal(a.wasReplaced(), true); assert.equal(a.peek(), null);
  m.setItem(K, '{"schema":7}'); assert.equal(a.newerSaveText(), '{"schema":7}');
});

/* ---------- Undo ---------- */
for (const [name, text] of [['newer', JSON.stringify({ savedAt: 'x', data: { schema: 2, challenges: { Z9: done() } } })], ['damaged', '{"savedAt":1,"data":"half'], ['wrong shape', '{"savedAt":123,"data":"not a state"}']]) {
  for (const how of ['keep', 'replace', 'reset', 'dropKept', 'cut off']) test('a ' + name + ' undo copy survives: ' + how, () => {
    const m = S.memoryStorage(); seed(m); m.setItem(PREV, text);
    const q = quota(m), s = S.createStore(q), st = s.load();
    assert.equal(s.kept(), null, 'never offered as real progress');
    assert.ok(s.unreadableCopies().includes(text), 'can be seen and downloaded at once');
    if (how === 'replace') assert.equal(s.replace(S.defaultState(), st), true);
    else if (how === 'cut off') { q.full = true; s.save(Object.assign(st, { seenIntro: true })); const e = s.reset(); q.full = false; assert.equal(s.save(e), true); } else s[how](st);
    assert.ok(S.createStore(m).unreadableCopies().includes(text));
  });
}
test('no room to set a newer undo copy aside: nothing is replaced', () => {
  const m = S.memoryStorage(), text = '{"savedAt":"x","data":{"schema":2,"challenges":{}}}', main = seed(m); m.setItem(PREV, text);
  const s = S.createStore(wrap(m, { setItem(k, v) { if (k.startsWith(OLD)) throw new Error('full'); m.setItem(k, v); } })), st = s.load();
  assert.equal(s.keep(st), false); assert.equal(s.replace(S.defaultState(), st), false); assert.equal(s.reset(), null); s.dropKept();
  assert.equal(m.getItem(PREV), text); assert.equal(m.getItem(K), main); assert.equal(notes(m).length, 0);
});
test('reset while cut off, after another tab saved: the reset stands and undo holds both tabs\' progress', () => {
  const m = S.memoryStorage(); seed(m, (s) => { s.stats.notesPlayed = 10; });
  const q = quota(m), a = S.createStore(q), sa = a.load(); q.full = true; sa.challenges.C2 = done(); a.save(sa);
  const b = S.createStore(m), sb = b.load(); sb.challenges.R2 = done(); sb.stats.notesPlayed = 99; b.save(sb);
  const empty = a.reset(); assert.ok(empty); assert.equal(a.atRisk(empty), true, 'the reset is not stored yet');
  q.full = false; assert.equal(a.save(empty), true);
  assert.equal(ids(fresh(m)), ''); assert.equal(a.tookOtherProgress(), true); assert.equal(a.tookOtherProgress(), false, 'said once');
  const undo = a.kept().state; assert.equal(ids(undo), 'C1,C2,R2'); assert.equal(undo.stats.notesPlayed, 99);
  assert.equal(b.wasReplaced(), true); assert.equal(b.save(sb), false); assert.equal(ids(fresh(m)), '');
  assert.equal(a.replace(undo, empty), true); assert.equal(ids(fresh(m)), 'C1,C2,R2');
});
test('a reset that cannot be written puts the older undo copy back and leaves no note', () => {
  const m = S.memoryStorage(); seed(m); const s = S.createStore(m), st = s.load(); s.keep(st); const undo = m.getItem(PREV), main = m.getItem(K);
  const t = S.createStore(wrap(m, { setItem(k, v) { if (k === K) throw new Error('full'); m.setItem(k, v); } })); t.load();
  assert.equal(t.reset(), null); assert.equal(m.getItem(PREV), undo); assert.equal(m.getItem(K), main); assert.equal(notes(m).length, 0);
});

/* ---------- Unknown and damaged parts ---------- */
const LATER = (s) => { s.futureField = { a: [1] }; s.challenges.NEW1 = { done: true, medal: 'gold' }; s.challenges.C1.medal = 'silver'; s.stats.newCount = 4; s.settings.theme = 'dark'; };
test('parts from a later version of the same format are carried through saves, backups, undo and restore', () => {
  const m = S.memoryStorage(); seed(m, LATER);
  const has = (d) => assert.deepEqual([d.futureField, d.challenges.NEW1, d.challenges.C1.medal, d.stats.newCount, d.settings.theme], [{ a: [1] }, { done: true, medal: 'gold' }, 'silver', 4, 'dark']);
  const s = S.createStore(m), st = s.load(); st.challenges.R1 = done(); for (let i = 0; i < 3; i++) assert.equal(s.save(st), true);
  has(disk(m)); assert.equal(s.unreadableCopies().length, 0, 'no pile of copies');
  const file = S.exportBackup(st); has(JSON.parse(file).data);
  const empty = s.reset(); assert.equal('futureField' in disk(m), false, 'a reset is a reset'); assert.equal('NEW1' in disk(m).challenges, false);
  has(JSON.parse(m.getItem(PREV)).data); assert.equal(s.replace(s.kept().state, empty), true); has(disk(m));
  const n = S.memoryStorage(), t = S.createStore(n), u = t.load(), back = S.parseBackup(file); assert.equal(back.damaged, false); assert.equal(t.replace(back.state, u), true); has(disk(n));
});
const HARM = {
  'a count as text': (s) => { s.challenges.C1.plays = 'many'; }, 'a challenge that is not a record': (s) => { s.challenges.R1 = 'done'; }, 'part of a groove': (s) => { s.sandbox.pattern = { kick: [true] }; },
  'a bad achievement': (s) => { s.achievements['BAD KEY'] = 5; s.achievements.x = 'soon'; }, 'an impossible date': (s) => { s.daily = { lastDate: '9999-99-99', streak: 100000, bestScore: 1, lastScore: 1 }; }, 'stats as a list': (s) => { s.stats = [1]; },
};
for (const [name, harm] of Object.entries(HARM)) test('damaged part (' + name + '): the exact original is kept once, the rest is used', () => {
  const m = S.memoryStorage(), raw = seed(m, harm), s = S.createStore(m), st = s.load();
  assert.equal(s.status(), 'loaded'); assert.equal(s.hasDamagedParts(), true); assert.equal(st.challenges.C1.done, true); assert.deepEqual(s.unreadableCopies(), [raw]);
  for (let i = 0; i < 3; i++) { st.stats.notesPlayed++; assert.equal(s.save(st), true); }
  assert.deepEqual(S.createStore(m).unreadableCopies(), [raw]); assert.equal(S.createStore(m).hasDamagedParts(), false);
  const r = S.parseBackup(raw); assert.equal(r.ok, true); assert.equal(r.damaged, true);
});
test('older saves with fewer fields, and everything this version writes, count as whole', () => {
  for (const old of [{ schema: 1, challenges: {} }, { schema: 1, version: '1.0.0', challenges: { R1: { done: true, bonus: [true, false], plays: 2 } }, achievements: {}, stats: { notesPlayed: 5 }, settings: { volume: 0.35 } }]) {
    const m = S.memoryStorage(); m.setItem(K, JSON.stringify(old)); const s = S.createStore(m), st = s.load();
    assert.equal(s.hasDamagedParts(), false); s.save(st); assert.equal(s.unreadableCopies().length, 0); assert.equal(st.settings.volume, old.settings ? 0.35 : 0.8);
  }
  const s = S.defaultState(); s.settings.tapOffset = 0.0301; s.sandbox.pattern = Object.fromEntries(C.GRID_ROWS.map((r) => [r.id, [true, false, false, true]])); s.daily = { lastDate: '2026-02-28', streak: 2, bestScore: 4, lastScore: 3 };
  assert.equal(S.parseBackup(JSON.stringify(s)).damaged, false);
});
test('a version number written as text, or endless, is treated as newer and left alone', () => {
  for (const text of ['{"schema":"2","challenges":{"C1":{"done":true}}}', '{"schema":1e400,"challenges":{}}']) {
    const m = S.memoryStorage(); m.setItem(K, text); const s = S.createStore(m), st = s.load(); st.challenges.R1 = done();
    assert.equal(s.status(), 'future'); assert.equal(s.save(st), false); assert.equal(s.reset(), null); assert.equal(m.getItem(K), text);
  }
});
test('damaged recovery history is kept, and a new one starts beside it', () => {
  const m = S.memoryStorage(); m.setItem(K, 'bad main'); m.setItem(OLD, 'bad history'); m.setItem(OLD + '.2', '{"not":"a list"}');
  const s = S.createStore(m), st = s.load(); assert.equal(s.save(st), true);
  assert.equal(m.getItem(OLD), 'bad history'); assert.equal(m.getItem(OLD + '.2'), '{"not":"a list"}'); assert.deepEqual(S.createStore(m).unreadableCopies(), ['bad history', '{"not":"a list"}', 'bad main']);
});
test('a blocked recovery copy stays known while this tab keeps progress to itself', () => {
  const m = S.memoryStorage(); seed(m); const q = quota(m), s = S.createStore(q), st = s.load(); q.full = true; st.challenges.R1 = done(); s.save(st);
  m.setItem(K, 'broken'); const w = q.setItem; q.setItem = (k, v) => { if (k.startsWith(OLD)) throw new Error('full'); m.setItem(k, v); };
  assert.equal(s.save(st), false); assert.equal(s.recoveryBlocked(), true); assert.equal(m.getItem(K), 'broken');
  q.setItem = w; q.full = false; assert.equal(s.save(st), true); assert.equal(s.recoveryBlocked(), false); assert.deepEqual(s.unreadableCopies(), ['broken']);
});

/* ---------- Bad input ---------- */
test('backups with the wrong structure are refused; dates and numbers must be real', () => {
  const bad = (text, re) => { const r = S.parseBackup(text); assert.equal(r.ok, false, text); assert.match(r.error, re); };
  bad('{"schema":1,"challenges":[]}', /no challenge progress/); bad('{"schema":1e400,"challenges":{}}', /newer version/); bad('{"schema":1.5,"challenges":{}}', /newer version/); bad('{"schema":"2","challenges":{}}', /newer version/);
  bad(JSON.stringify({ kind: S.BACKUP_KIND, schema: 1, data: { schema: '3', challenges: {} } }), /newer version/);
  const r = S.parseBackup(JSON.stringify({ kind: S.BACKUP_KIND, schema: 1, exportedAt: 'yesterday-ish', data: { schema: 1, challenges: {}, daily: { lastDate: '2026-02-30', streak: 3 } } }).replace('"challenges":{}', '"challenges":{},"achievements":{"a":1e999}'));
  assert.equal(r.ok, true); assert.equal(r.damaged, true); assert.equal(r.exportedAt, null); assert.equal(r.state.daily.lastDate, ''); assert.deepEqual(r.state.achievements, {});
});
test('a shape that could not be read back is never written', () => {
  const m = S.memoryStorage(), before = seed(m), s = S.createStore(m), st = s.load();
  for (const x of [null, {}, { hello: 1 }, { schema: 2, challenges: {} }, { schema: 1, challenges: [] }]) { assert.equal(s.save(x), false); assert.equal(s.keep(x), false); assert.equal(s.replace(x, st), false); assert.equal(s.replace(st, x), false); }
  assert.equal(m.getItem(K), before); assert.equal(m.getItem(PREV), null);
  assert.equal(JSON.parse(S.exportBackup({ schema: 2, challenges: {} })).schema, 2);
});

/* ---------- Two tabs ---------- */
test('one tab after the other: all progress, and a setting stays as last chosen', () => {
  const m = S.memoryStorage(); seed(m); const a = S.createStore(m), b = S.createStore(m), x = a.load(), y = b.load();
  y.challenges.R2 = done(); y.settings.bigText = true; y.settings.calm = true; y.sandbox.tempo = 77; b.save(y);
  x.challenges.R1 = done(); x.settings.volume = 0.2; a.save(x); a.save(x);
  const now = fresh(m); assert.equal(ids(now), 'C1,R1,R2'); assert.deepEqual([now.settings.bigText, now.settings.calm, now.settings.volume, now.sandbox.tempo], [true, true, 0.2, 77]);
  x.settings.bigText = true; a.save(x); x.settings.bigText = false; a.save(x); assert.equal(fresh(m).settings.bigText, false, 'a real change here still counts');
});
test('a write that lands inside another tab\'s write is repaired by either tab, or by the next visit', () => {
  for (const who of ['a', 'b', 'next']) {
    const m = S.memoryStorage(); seed(m); const w = crossing(m), a = S.createStore(w), b = S.createStore(m), x = a.load(), y = b.load();
    x.challenges.R1 = done(); y.challenges.R2 = done(); w.hook = () => assert.equal(b.save(y), true); assert.equal(a.save(x), true);
    assert.equal(Object.keys(disk(m).challenges).sort().join(), 'C1,R1', 'they really crossed');
    if (who === 'next') { assert.equal(ids(fresh(m)), 'C1,R1,R2'); S.createStore(m).tidy(); } else assert.equal({ a, b }[who].sync(), true);
    assert.equal(Object.keys(disk(m).challenges).sort().join(), 'C1,R1,R2'); assert.equal(a.sync(), false, 'nothing left to repair');
  }
});
test('a save that crosses a reset does not bring the old progress back', () => {
  const m = S.memoryStorage(); seed(m, LATER); const w = crossing(m), a = S.createStore(m), b = S.createStore(w); a.load(); const y = b.load();
  y.challenges.R2 = done(); w.hook = () => assert.ok(a.reset()); b.save(y);
  assert.ok(disk(m).challenges.C1, 'they really crossed');
  assert.equal(ids(fresh(m)), ''); assert.equal(b.wasReplaced(), true); assert.equal(b.save(y), false); assert.equal(a.sync(), true);
  assert.deepEqual(Object.keys(disk(m).challenges), []); assert.equal('futureField' in disk(m), false);
  assert.equal(ids(a.kept().state), 'C1,R2', 'what the crossing save held goes into the undo copy too');
});
test('notes go after a few seconds; strange notes are ignored; a deleted save is not rebuilt from them', (t) => {
  let clock = Date.now(); const real = Date.now; Date.now = () => clock; t.after(() => { Date.now = real; });
  const m = S.memoryStorage(), s = S.createStore(m), st = s.load(); let asked = 0; s.onNote = () => { asked++; };
  st.challenges.C1 = done(); s.save(st); assert.equal(asked, 1); assert.equal(notes(m).length, 1);
  m.setItem(S.NOTE_PREFIX + 'x', '{half'); m.setItem(S.NOTE_PREFIX + 'y', '{"at":1,"data":{"schema":9,"challenges":{"Z":1}}}'); assert.equal(ids(fresh(m)), 'C1');
  assert.equal(s.tidy(), 1); clock += S.NOTE_MS + 1; assert.equal(s.tidy(), 0); assert.equal(notes(m).length, 2, 'only its own kind is removed');
  s.save(st); m.removeItem(K); assert.equal(ids(fresh(m)), '');
});
for (const [tabs, runs] of [[2, +process.env.RUNS || 200], [3, (+process.env.RUNS || 200) / 2]]) test(tabs + ' tabs, ' + runs + ' random orderings: nothing saved is lost, no reset is undone', (t) => {
  let clock = 1.7e12; const real = Date.now; Date.now = () => clock; t.after(() => { Date.now = real; });
  for (let seedNo = 1; seedNo <= runs; seedNo++) {
    const r = random(seedNo), br = browser(); let n = 0, resets = 0; const earned = new Map(); // achievement id -> resets so far when it was saved
    const open = () => { const x = br.open(); x.lib = S.createStore(x.storage); x.state = x.lib.load(); x.onEvent = (e) => { if (e.key === K || e.key.startsWith(S.NOTE_PREFIX)) { x.lib.sync(); const p = !x.lib.wasReplaced() && x.lib.peek(); if (p) S.mergeInto(x.state, p); } }; return x; };
    const team = Array.from({ length: tabs }, open), withReset = seedNo % 2 === 0; let resetAt = -1;
    for (let step = 0; step < 40; step++) {
      clock += Math.floor(r() * 20); const at = Math.floor(r() * tabs), x = team[at], what = r();
      if (what < 0.32) { const id = 'a' + n++; x.state.achievements[id] = 1000 + n; if (x.lib.save(x.state)) earned.set(id, step); }
      else if (what < 0.34 && withReset && resetAt < 0) { br.settle(); const e = x.lib.wasReplaced() ? null : x.lib.reset(); if (e) { x.state = e; resetAt = step; resets++; } }
      else if (what < 0.38) { x.closed = true; team[at] = open(); }
      else if (what < 0.68) br.commit(); else x.hear();
    }
    br.settle(); clock += 9000; const last = open(); last.lib.tidy(); br.settle(); last.lib.tidy(); br.settle();
    const end = JSON.parse(br.disk[K] || '{"achievements":{}}');
    for (const [id, step] of earned) {
      if (resetAt < 0) assert.ok(id in end.achievements, id + ' lost, seed ' + seedNo);
      else if (step < resetAt) assert.equal(id in end.achievements, false, id + ' came back after a reset, seed ' + seedNo);
    }
    assert.deepEqual(Object.keys(br.disk).filter((k) => k.startsWith(S.NOTE_PREFIX)), [], 'notes left, seed ' + seedNo);
  }
});

/* ---------- A note left behind, and an older version of the game ---------- */
test('a reset note left by a closed tab never costs progress that an older version of the game stores later', () => {
  // The older version writes the whole record, with no generation id and no note, and may do so days after the reset.
  function scene() {
    const m = S.memoryStorage(); seed(m);                        // C1, stored by the older version
    const a = S.createStore(m); a.load(); assert.ok(a.reset());   // reset, then the tab closes before its note is cleared
    assert.equal(notes(m).length, 1);
    const later = S.defaultState(); later.challenges.R1 = done(); later.challenges.E1 = done();
    m.setItem(K, JSON.stringify(later));                         // the older copy of the game stores new progress
    return m;
  }
  let m = scene(), b = S.createStore(m), st = b.load();
  assert.equal(ids(st), '', 'the reset still stands');
  b.tidy();                                                      // the save is repaired from the note
  assert.equal(ids(fresh(m)), '', 'and stands once repaired');
  assert.equal(ids(b.kept().state), 'C1,E1,R1', 'what was stored before and after the reset is all in the undo copy');
  assert.equal(b.tookOtherProgress(), true, 'and the player is told');
  assert.equal(JSON.stringify(disk(m).challenges), '{}', 'the stored record is the reset one');

  m = scene(); b = S.createStore(m); st = b.load();              // the same when the first thing the new visit does is save
  st.challenges.M1 = done(); assert.equal(b.save(st), true);
  assert.equal(ids(fresh(m)), 'M1'); assert.equal(ids(b.kept().state), 'C1,E1,R1');

  m = scene(); const q = quota(m); b = S.createStore(q); st = b.load(); // no room for the undo copy: nothing is replaced
  const before = m.getItem(K); q.full = true; b.tidy(); st.challenges.M1 = done(); assert.equal(b.save(st), false);
  assert.equal(m.getItem(K), before, 'the older copy\'s progress is still stored');
  q.full = false; assert.equal(b.save(st), true); assert.equal(ids(b.kept().state), 'C1,E1,R1'); assert.equal(ids(fresh(m)), 'M1');
});
