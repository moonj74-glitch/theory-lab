/* Theory Lab — local save data: defaults, validation, load/save with safe fallbacks. */
(function (root, factory) {
  var C = (typeof module === 'object' && module.exports) ? require('./challenges.js') : root.TL.challenges;
  var mod = factory(C);
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else { root.TL = root.TL || {}; root.TL.storage = mod; }
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  var KEY = 'theoryLab.save.v1';
  var SCHEMA = 1;
  var GAME_VERSION = '1.2.10';
  var METERS = ['2/4', '3/4', '4/4'];
  var INSTRUMENTS = ['keys', 'bell', 'synth', 'pad', 'organ'];
  var KITS = ['lab', 'junk', 'boom', 'hand'];
  var PAD_KEYS = ['C', 'G', 'F', 'D'];

  function defaultState() {
    return {
      schema: SCHEMA,
      version: GAME_VERSION,
      challenges: {},
      achievements: {},
      stats: { notesPlayed: 0, sandboxNotes: 0, sandboxLoops: 0, chordsFound: [], oddChord: false, overflow: false, earBestStreak: 0, flawless: false, composed: false, songwriter: false },
      settings: { volume: 0.8, labels: true, visual: false, counter: true, bigText: false, calm: false, tapOffset: 0 },
      sandbox: { meter: '4/4', tempo: 100, instrument: 'keys', kit: 'lab', pattern: null, padKey: 'C' },
      daily: { lastDate: '', streak: 0, bestScore: 0, lastScore: 0 },
      seenIntro: false
    };
  }

  function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function num(v, lo, hi, dflt) {
    return (typeof v === 'number' && isFinite(v)) ? Math.max(lo, Math.min(hi, v)) : dflt;
  }
  function bool(v, dflt) { return typeof v === 'boolean' ? v : dflt; }
  function oneOf(v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; }

  /** A day that exists, as YYYY-MM-DD. */
  function realDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var t = new Date(v + 'T00:00:00Z');
    return !isNaN(t.getTime()) && t.toISOString().slice(0, 10) === v;
  }

  function sanitizePattern(p) {
    if (!p || typeof p !== 'object') return null;
    var out = {}; var len = null;
    for (var i = 0; i < C.GRID_ROWS.length; i++) {
      var row = p[C.GRID_ROWS[i].id];
      if (!Array.isArray(row) || row.length < 4 || row.length > 8) return null;
      if (len === null) len = row.length; else if (row.length !== len) return null;
      out[C.GRID_ROWS[i].id] = row.map(function (x) { return x === true; });
    }
    return out;
  }

  /** Accepts anything (parsed JSON, garbage) and returns a valid state object. */
  function sanitize(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d;
    if (isObject(raw.challenges)) {
      C.LIST.forEach(function (c) {
        var r = raw.challenges[c.id];
        if (!r || typeof r !== 'object') return;
        var b = Array.isArray(r.bonus) ? r.bonus : [];
        d.challenges[c.id] = { done: r.done === true, bonus: [b[0] === true, b[1] === true], plays: num(r.plays, 0, 1e6, 0) };
      });
    }
    if (raw.achievements && typeof raw.achievements === 'object') {
      Object.keys(raw.achievements).forEach(function (k) {
        if (typeof raw.achievements[k] === 'number' && isFinite(raw.achievements[k]) && /^[a-z0-9-]{1,40}$/.test(k)) d.achievements[k] = raw.achievements[k];
      });
    }
    var s = raw.stats || {};
    d.stats.notesPlayed = num(s.notesPlayed, 0, 1e9, 0);
    d.stats.sandboxNotes = num(s.sandboxNotes, 0, 1e9, 0);
    d.stats.sandboxLoops = num(s.sandboxLoops, 0, 1e9, 0);
    d.stats.earBestStreak = num(s.earBestStreak, 0, 1e6, 0);
    d.stats.oddChord = bool(s.oddChord, false);
    d.stats.overflow = bool(s.overflow, false);
    d.stats.flawless = bool(s.flawless, false);
    d.stats.composed = bool(s.composed, false);
    d.stats.songwriter = bool(s.songwriter, false);
    if (Array.isArray(s.chordsFound)) {
      d.stats.chordsFound = s.chordsFound.filter(function (x) { return typeof x === 'string' && x.length < 40; }).slice(0, 64);
    }
    var st = raw.settings || {};
    d.settings.volume = num(st.volume, 0, 1, 0.8);
    d.settings.labels = bool(st.labels, true);
    d.settings.visual = bool(st.visual, false);
    d.settings.counter = bool(st.counter, true);
    d.settings.bigText = bool(st.bigText, false);
    d.settings.calm = bool(st.calm, false);
    d.settings.tapOffset = Math.round(num(st.tapOffset, -0.2, 0.2, 0) * 1000) / 1000;
    var sb = raw.sandbox || {};
    d.sandbox.meter = oneOf(sb.meter, METERS, '4/4');
    d.sandbox.tempo = Math.round(num(sb.tempo, 60, 180, 100));
    d.sandbox.instrument = oneOf(sb.instrument, INSTRUMENTS, 'keys');
    d.sandbox.kit = oneOf(sb.kit, KITS, 'lab');
    d.sandbox.pattern = sanitizePattern(sb.pattern);
    d.sandbox.padKey = oneOf(sb.padKey, PAD_KEYS, 'C');
    var dy = raw.daily || {};
    d.daily.lastDate = realDate(dy.lastDate) ? dy.lastDate : '';
    d.daily.streak = Math.round(num(dy.streak, 0, 1e5, 0));
    d.daily.bestScore = Math.round(num(dy.bestScore, 0, 6, 0));
    d.daily.lastScore = Math.round(num(dy.lastScore, 0, 6, 0));
    d.seenIntro = bool(raw.seenIntro, false);
    return d;
  }

  // ---------------------------------------------------------------- parts this version does not know, or cannot read
  /** Newer than this version, also when the number was written as text ("2"). */
  function newerSchema(schema) { return (typeof schema === 'number' || typeof schema === 'string') && Number(schema) > SCHEMA; }
  function isCurrent(data) { return isObject(data) && data.schema === SCHEMA && isObject(data.challenges); }
  /** Stable text, so two values can be compared whatever order their fields were written in. */
  function stable(v) {
    return JSON.stringify(v, function (k, x) {
      if (!isObject(x)) return x;
      var out = {}; Object.keys(x).sort().forEach(function (n) { out[n] = x[n]; }); return out;
    });
  }
  function same(a, b) { return stable(a) === stable(b); }
  var PREFS = ['settings', 'sandbox'];
  function prefsOf(state) { return JSON.parse(JSON.stringify({ settings: state.settings, sandbox: state.sandbox })); }
  /** Everything that only ever grows, for comparing two copies. Leaves out the last daily score: it is not a record. */
  function progressKey(s) {
    var stats = Object.assign({}, s.stats);
    stats.chordsFound = stats.chordsFound.length >= 64 ? 'all that fit' : stats.chordsFound.slice().sort();
    return stable([s.challenges, s.achievements, stats, s.daily.lastDate, s.daily.streak, s.daily.bestScore, s.seenIntro]);
  }
  var extras = new WeakMap(); // the stored record a state came from, for the fields only that record knows
  function carryExtras(to, from) { if (extras.has(from)) extras.set(to, extras.get(from)); }
  /** Adds fields and challenges that only `raws` have. A later version may understand them. */
  function withUnknown(out, raws) {
    raws.forEach(function (raw) {
      if (!isObject(raw)) return;
      Object.keys(raw).forEach(function (k) {
        if (k === '_replacementId' || k === '__proto__') return;
        if (!Object.prototype.hasOwnProperty.call(out, k)) { out[k] = raw[k]; return; }
        // Achievements have one known shape, so anything else there is damage, not news.
        if (k === 'achievements' || !isObject(out[k]) || !isObject(raw[k])) return;
        Object.keys(raw[k]).forEach(function (n) {
          var theirs = raw[k][n], ours = out[k][n];
          if (n === '__proto__') return;
          if (k === 'challenges' && C.LIST.some(function (c) { return c.id === n; })) {
            if (isObject(theirs) && ours) Object.keys(theirs).forEach(function (f) { if (!Object.prototype.hasOwnProperty.call(ours, f) && f !== '__proto__') ours[f] = theirs[f]; });
          } else if (!Object.prototype.hasOwnProperty.call(out[k], n)) out[k][n] = theirs;
        });
      });
    });
    return out;
  }
  /** True when a part this version does know is damaged, so sanitize() had to change it. */
  function damaged(raw) {
    var clean = sanitize(raw);
    function differs(a, b) { // a: stored, b: cleaned
      if (a === undefined) return false; // older saves have fewer fields
      if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) > 0.5 && a !== b || (Math.abs(a) <= 1 && Math.abs(a - b) > 0.001);
      return !same(a, b);
    }
    return ['achievements', 'stats', 'settings', 'sandbox', 'daily'].some(function (part) {
      if (raw[part] === undefined) return false;
      if (!isObject(raw[part])) return true;
      return Object.keys(clean[part]).some(function (k) { return differs(raw[part][k], clean[part][k]); }) ||
        (part === 'achievements' && Object.keys(raw[part]).some(function (k) { return clean[part][k] === undefined; }));
    }) || C.LIST.some(function (c) {
      var r = raw.challenges[c.id], k = clean.challenges[c.id];
      if (r === undefined) return false;
      if (!isObject(r) || !k) return true;
      return differs(r.done, k.done) || differs(r.bonus, k.bonus) || differs(r.plays, k.plays);
    }) || (raw.seenIntro !== undefined && typeof raw.seenIntro !== 'boolean');
  }

  /** Memory-backed stand-in for when localStorage is blocked (private mode, sandboxed frames). */
  function memoryStorage() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      key: function (i) { var keys = Object.keys(data); return i < keys.length ? keys[i] : null; },
      get length() { return Object.keys(data).length; }
    };
  }

  /** Read probe: can this storage serve getItem? Stored progress may still be readable. */
  function probeRead(storage) {
    try {
      if (!storage || typeof storage.getItem !== 'function') return null;
      storage.getItem('__theoryLab_probe__');
      return storage;
    } catch (e) { return null; }
  }
  /** Write probe: can setItem persist right now? (A full quota fails here first.) */
  function probeWrite(storage) {
    try {
      if (!storage || typeof storage.setItem !== 'function') return false;
      var k = '__theoryLab_probe__';
      storage.setItem(k, '1');
      var ok = storage.getItem(k) === '1';
      storage.removeItem(k);
      return ok;
    } catch (e) { return false; }
  }

  // ---------------------------------------------------------------- merging two copies of progress
  /** Combines progress from two copies (for example two open tabs). Progress only ever grows:
   *  completions, bonus stars, achievements and records are united; settings and the Sandbox
   *  come from `newer`. Both inputs should already be sanitized. */
  function mergeStates(older, newer) {
    return mergeInto(sanitize(JSON.parse(JSON.stringify(newer))), older);
  }
  /** Same union, applied in place to `out` (keeps its settings, Sandbox and object identity). */
  function mergeInto(out, older) {
    Object.keys(older.challenges).forEach(function (id) {
      var a = older.challenges[id]; var b = out.challenges[id];
      if (!b) { out.challenges[id] = JSON.parse(JSON.stringify(a)); return; }
      b.done = a.done || b.done;
      b.bonus = [a.bonus[0] || b.bonus[0], a.bonus[1] || b.bonus[1]];
      b.plays = Math.max(a.plays, b.plays);
    });
    Object.keys(older.achievements).forEach(function (k) {
      out.achievements[k] = out.achievements[k] ? Math.min(out.achievements[k], older.achievements[k]) : older.achievements[k];
    });
    var sa = older.stats; var sb = out.stats;
    ['notesPlayed', 'sandboxNotes', 'sandboxLoops', 'earBestStreak'].forEach(function (k) { sb[k] = Math.max(sa[k], sb[k]); });
    ['oddChord', 'overflow', 'flawless', 'composed', 'songwriter'].forEach(function (k) { sb[k] = !!(sa[k] || sb[k]); });
    sa.chordsFound.forEach(function (n) { if (sb.chordsFound.indexOf(n) < 0 && sb.chordsFound.length < 64) sb.chordsFound.push(n); });
    var da = older.daily; var db = out.daily;
    if (da.lastDate > db.lastDate) out.daily = JSON.parse(JSON.stringify(da));
    else if (da.lastDate === db.lastDate) db.streak = Math.max(da.streak, db.streak);
    out.daily.bestScore = Math.max(da.bestScore, db.bestScore);
    out.seenIntro = older.seenIntro || out.seenIntro;
    return out;
  }

  // ---------------------------------------------------------------- backups
  var BACKUP_KIND = 'theory-lab-backup';
  var MAX_BACKUP_CHARS = 200000;
  /** Serialises progress as a self-describing backup file. */
  function exportBackup(state, now) {
    var data = isCurrent(state) ? withUnknown(sanitize(state), [extras.get(state)]) : state;
    return JSON.stringify({ kind: BACKUP_KIND, schema: state && newerSchema(state.schema) ? state.schema : SCHEMA, gameVersion: GAME_VERSION, exportedAt: (now || new Date()).toISOString(), data: data }, null, 1);
  }

  /** Validates a backup completely before anything is replaced.
   *  Accepts a backup file or a raw save. Returns {ok, state, exportedAt, damaged} or {ok:false, error}.
   *  damaged: some parts could not be read and are left out of `state`. */
  function parseBackup(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'Nothing to restore yet. Choose a backup file or paste a backup code.' };
    if (text.length > MAX_BACKUP_CHARS) return { ok: false, error: 'That is far too large to be a Theory Lab backup.' };
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: 'That is not a Theory Lab backup: the text could not be read. Check that the whole code was copied.' }; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'That is not a Theory Lab backup.' };
    var data = raw; var exportedAt = null;
    if (raw.kind !== undefined) {
      if (raw.kind !== BACKUP_KIND) return { ok: false, error: 'That backup belongs to a different app.' };
      data = raw.data; exportedAt = typeof raw.exportedAt === 'string' && !isNaN(new Date(raw.exportedAt).getTime()) ? raw.exportedAt : null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'That backup has no progress inside it.' };
    var schema = raw.kind !== undefined ? raw.schema : data.schema;
    if (newerSchema(schema) || newerSchema(data.schema)) return { ok: false, error: 'This backup comes from a newer version of Theory Lab. Update the game, then restore it.' };
    if (typeof schema !== 'number' || schema < 1 || !Number.isInteger(schema)) return { ok: false, error: 'That is not a Theory Lab backup (no version number).' };
    if (!isObject(data.challenges)) return { ok: false, error: 'That backup has no challenge progress inside it.' };
    var state = sanitize(data); extras.set(state, data);
    return { ok: true, state: state, exportedAt: exportedAt, damaged: damaged(data) };
  }

  /* ---------------------------------------------------------------- the store
   * Safety rules (see tests/unit/persistence.test.js):
   *  - Within one generation of progress (between resets and restores) every write unites what is
   *    stored with what this tab has. A setting is written only when it was changed in this tab.
   *  - A reset or restore starts a new generation. Older progress never joins it again; it goes into
   *    the undo copy, including progress another tab stored meanwhile.
   *  - Text this version cannot fully read (damaged, or from a newer version) is copied exactly before
   *    anything replaces it. If that copy cannot be made, nothing is replaced. Unknown fields are
   *    carried along.
   *  - A write counts only when it can be read back. Otherwise this tab knows it holds the only copy.
   *  - Two tabs can write in the same instant, and browsers have no lock that also works while a page
   *    is closing. So each write leaves a short-lived note under this tab's own key, which another
   *    tab's write cannot erase. sync() and load() unite the notes with the main record.
   */
  var NOTE_PREFIX = KEY + '.note.';
  var NOTE_MS = 3000;

  function createStore(storage) {
    // Read and write availability are separate: a full quota can make every setItem
    // fail while getItem still serves valid stored progress. Keep the real backend
    // for reading in that case, and let later saves retry it once space clears.
    var real = probeRead(storage);
    var backend = real || memoryStorage();
    var persistent = !!real && probeWrite(real);
    var lastStatus = 'new';
    var activeReplacement = null;
    var previousKey = KEY + '.previous';
    var unreadableKey = KEY + '.unreadable';
    var recoveryBlocked = false;
    var detached = null; // set while a storage failure has this tab keeping progress in memory: { replacement }
    var seenPrefs = prefsOf(defaultState()); // settings and Sandbox as this tab last loaded or stored them
    var started = null; // the last reset or restore made here: { after, at }
    var setAside = false; // a reset or restore put another tab's newer progress into the undo copy
    var me = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

    function readStored(storage) {
      var text = (storage || backend).getItem(KEY);
      var data;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      return { text: text, data: data };
    }
    function isUnreadable(stored) {
      return stored.text !== null && !isCurrent(stored.data) && !(stored.data && newerSchema(stored.data.schema));
    }
    function replacementOf(data) {
      return data && typeof data._replacementId === 'string' ? data._replacementId : null;
    }

    // ---- notes: { at, by, after (the generation a reset or restore replaced), data }
    function readNotes(storage) {
      var notes = [], keys = [];
      if (typeof storage.key !== 'function') return notes;
      try {
        for (var i = 0; i < storage.length; i++) keys.push(storage.key(i));
        keys.forEach(function (k) {
          if (typeof k !== 'string' || k.indexOf(NOTE_PREFIX) !== 0) return;
          var n; try { n = JSON.parse(storage.getItem(k)); } catch (e) { return; }
          if (!n || typeof n.at !== 'number' || !isCurrent(n.data)) return;
          n.key = k; notes.push(n);
        });
      } catch (e) { return []; }
      return notes;
    }
    function writeNote(storage, text, after) {
      if (storage !== real || typeof storage.key !== 'function') return;
      var note = { at: Date.now(), by: me, data: JSON.parse(text) };
      // Later saves replace this tab's note, so they repeat the news of a reset while it is fresh.
      if (after !== undefined) started = { after: after, at: note.at };
      if (started && note.at - started.at < NOTE_MS) note.after = started.after;
      try { storage.setItem(NOTE_PREFIX + me, JSON.stringify(note)); } catch (e) { /* no room: the progress itself is stored */ }
      if (api.onNote) api.onNote();
    }
    /* The main record together with the notes: what the save really is right now. */
    function look(storage) {
      var s = readStored(storage);
      s.replacement = replacementOf(s.data);
      s.current = isCurrent(s.data);
      if (!s.current) return s;
      s.state = sanitize(s.data); s.changed = false; s.raws = [s.data];
      var notes = readNotes(storage);
      // A reset or restore that an older tab's write covered still counts.
      for (var i = 0; i < notes.length; i++) {
        var next = notes.filter(function (n) { return n.after !== undefined && n.after === s.replacement && replacementOf(n.data) !== s.replacement; })[0];
        if (!next) break;
        (s.covered = s.covered || []).push({ state: s.state, raw: s.raws[0] }); // what the reset replaces: see keepCovered()
        s.replacement = replacementOf(next.data); s.state = sanitize(next.data); s.changed = true; s.raws = [next.data];
      }
      notes.forEach(function (n) {
        if (replacementOf(n.data) !== s.replacement) return;
        var both = mergeStates(sanitize(n.data), s.state);
        if (progressKey(both) !== progressKey(s.state)) s.changed = true;
        s.state = both; s.raws.push(n.data);
      });
      return s;
    }

    // ---- exact copies of text this version cannot fully read
    /* Damaged history is never written over: the next key starts a new one. */
    function readRecovery(storage) {
      var copies = [], key = unreadableKey, usable = null;
      for (var i = 2; i < 12 && !usable; i++) {
        var text = storage.getItem(key), list = [];
        if (text !== null) {
          try { list = JSON.parse(text); } catch (e) { list = null; }
          if (!Array.isArray(list) || !list.every(function (copy) { return typeof copy === 'string'; })) { copies.push(text); list = null; }
        }
        if (list) { usable = { key: key, list: list }; copies = copies.concat(list); }
        key = unreadableKey + '.' + i;
      }
      return { copies: copies, usable: usable };
    }
    function setAsideExactly(storage, text) {
      var ok = false;
      try {
        var history = readRecovery(storage);
        if (history.copies.indexOf(text) >= 0) ok = true;
        else if (history.usable) {
          var next = JSON.stringify(history.usable.list.concat([text]));
          storage.setItem(history.usable.key, next);
          ok = storage.getItem(history.usable.key) === next;
        }
      } catch (e) { ok = false; }
      if (storage === real || !real) recoveryBlocked = !ok;
      return ok;
    }
    // Preserve the exact raw text before an ordinary save, reset or restore replaces unreadable
    // progress, or progress with damaged parts. A failed recovery write blocks replacement.
    function preserveMain(storage, stored) {
      if (isUnreadable(stored) || (stored.current && damaged(stored.data))) return setAsideExactly(storage, stored.text);
      if (storage === real || !real) recoveryBlocked = false;
      return true;
    }
    /* An undo copy that is damaged or from a newer version may be the only one there is. */
    function preservePrevious(storage) {
      var text = storage.getItem(previousKey);
      return text === null || !!readCopy(text) || setAsideExactly(storage, text);
    }
    function readCopy(text) {
      var o; try { o = JSON.parse(text); } catch (e) { return null; }
      return o && isCurrent(o.data) && !damaged(o.data) ? o : null;
    }
    /* A reset or restore that a later write covered still counts (see look()), so the record it replaces is
       dropped. That record can hold progress stored after the reset: an older version of the game leaves no
       notes and may write days later, while a closed tab's note is still there. That progress goes into the
       undo copy first. If it cannot be stored there, nothing is replaced. */
    function keepCovered(storage, stored) {
      if (!stored.covered) return true;
      var undo = readCopy(storage.getItem(previousKey));
      var had = undo ? sanitize(undo.data) : null, all = had;
      stored.covered.forEach(function (c) { all = all ? mergeStates(c.state, all) : sanitize(c.state); });
      if (progressKey(all) === progressKey(had || defaultState())) return true; // nothing the undo copy lacks
      if (!preservePrevious(storage)) return false;
      if (undo) extras.set(all, undo.data);
      var text = safetyCopy(all, stored.covered.map(function (c) { return c.raw; }));
      storage.setItem(previousKey, text);
      if (storage.getItem(previousKey) !== text) return false;
      setAside = true;
      return true;
    }
    function unreadableCopies() {
      var storage = real || backend, copies = [];
      function add(text) { if (copies.indexOf(text) < 0) copies.push(text); }
      try {
        copies = readRecovery(storage).copies;
        var stored = look(storage);
        if (isUnreadable(stored) || (stored.current && damaged(stored.data))) add(stored.text);
        var previous = storage.getItem(previousKey);
        if (previous !== null && !readCopy(previous)) add(previous);
      } catch (e) { /* storage is unavailable */ }
      return copies;
    }

    // ---- writing
    function encode(state, replacement, others) {
      var out = withUnknown(sanitize(state), [extras.get(state)].concat(others || []));
      if (replacement !== null) out._replacementId = replacement;
      return JSON.stringify(out);
    }
    function safetyCopy(state, others) {
      return JSON.stringify({ savedAt: new Date().toISOString(), data: withUnknown(sanitize(state), [extras.get(state)].concat(others || [])) });
    }
    /* Was this setting left alone in this tab? The meter and the beat pattern belong together: a pattern has as many steps
       as its meter, so a change to either counts for both. */
    function kept(part, k, state) {
      if (part === 'sandbox' && (k === 'meter' || k === 'pattern')) return same(state.sandbox.meter, seenPrefs.sandbox.meter) && same(state.sandbox.pattern, seenPrefs.sandbox.pattern);
      return same(state[part][k], seenPrefs[part][k]);
    }
    /** Unites `state` with the save and stores both. True, false (refused, nothing written), or throws when storage failed. */
    function writeInto(storage, state, generation) {
      for (var tries = 0; tries < 4; tries++) {
        var stored = look(storage);
        if (stored.data && newerSchema(stored.data.schema)) return false;
        if (stored.replacement !== generation || !preserveMain(storage, stored)) return false;
        if (!keepCovered(storage, stored)) throw new Error('Undo copy unavailable');
        var next = state;
        if (stored.current) {
          next = mergeStates(stored.state, state);
          // A preference save from another tab must not replace the scored run.
          if (stored.state.daily.lastDate && stored.state.daily.lastDate === next.daily.lastDate) {
            next.daily.lastScore = stored.state.daily.lastScore;
          }
          PREFS.forEach(function (part) { // a setting nobody changed here keeps the stored value
            Object.keys(next[part]).forEach(function (k) {
              if (kept(part, k, state)) next[part][k] = stored.state[part][k];
            });
          });
          carryExtras(next, state);
        }
        var text = encode(next, generation, stored.raws);
        if (storage.getItem(KEY) !== stored.text) continue; // another tab wrote meanwhile: look again
        storage.setItem(KEY, text);
        var now = storage.getItem(KEY);
        if (now !== text) {
          if (now === stored.text) throw new Error('The write was dropped');
          continue;
        }
        if (storage === real) { persistent = true; writeNote(storage, text); }
        if (stored.current) {
          mergeInto(state, stored.state);
          state.daily.lastScore = next.daily.lastScore;
        }
        // Only a real save counts as stored: what went to this tab's own memory still has to reach the device later.
        if (storage === real || !real) seenPrefs = prefsOf(state);
        return true;
      }
      throw new Error('Storage is busy');
    }
    /** Starts generation `id` with `state`; `previous`, united with what is stored, becomes the undo copy. */
    function replaceIn(storage, state, previous, id, generation) {
      var oldBackup; var writtenBackup;
      try {
        var stored = look(storage);
        if (stored.data && newerSchema(stored.data.schema)) return false;
        if (stored.replacement !== generation || !preserveMain(storage, stored) || !preservePrevious(storage)) return false;
        var merged = stored.current ? mergeStates(stored.state, previous) : previous;
        (stored.covered || []).forEach(function (c) { merged = mergeStates(c.state, merged); }); // see keepCovered()
        carryExtras(merged, previous);
        var text = encode(state, id);
        oldBackup = storage.getItem(previousKey);
        var backup = safetyCopy(merged, stored.raws);
        storage.setItem(previousKey, backup);
        writtenBackup = backup;
        if (storage.getItem(previousKey) !== backup) throw new Error('Undo copy unavailable');
        if (storage.getItem(KEY) !== stored.text) throw new Error('Progress changed while replacing it');
        storage.setItem(KEY, text);
        if (storage.getItem(KEY) !== text) throw new Error('Replacement unconfirmed');
        // Only now: a note about a replacement that failed would start it anyway.
        if (storage === real) { persistent = true; writeNote(storage, text, generation); }
        if (stored.current && progressKey(merged) !== progressKey(sanitize(previous))) setAside = true;
        activeReplacement = id;
        seenPrefs = prefsOf(state);
        return true;
      } catch (e) {
        // Restore undo if our write is still the latest copy and the new progress could not be saved.
        try {
          if (writtenBackup !== undefined && storage.getItem(previousKey) === writtenBackup) {
            if (oldBackup == null) storage.removeItem(previousKey);
            else storage.setItem(previousKey, oldBackup);
          }
        } catch (err) { /* leave the recovery copy if storage will not accept another write */ }
        return false;
      }
    }

    function load() {
      var stored;
      try { stored = look(backend); } catch (e) {
        // A transient first read must not turn an existing profile into a new one.
        try { stored = look(backend); } catch (again) { lastStatus = 'unavailable'; return defaultState(); }
      }
      activeReplacement = stored.replacement;
      var state = defaultState();
      if (stored.text == null) lastStatus = persistent ? 'new' : 'unavailable';
      else if (stored.data && newerSchema(stored.data.schema)) lastStatus = 'future';
      else if (!stored.current) { lastStatus = 'corrupt'; state = sanitize(stored.data); }
      else { lastStatus = 'loaded'; state = stored.state; extras.set(state, withUnknown({}, stored.raws)); }
      seenPrefs = prefsOf(state);
      return state;
    }
    // After a storage failure (often just full), each later save tries the real storage again. Progress another
    // tab stored meanwhile is united with this tab's; a reset or restore made elsewhere is never overwritten.
    function reattach(state) {
      try {
        if (activeReplacement !== detached.replacement) { // this tab reset or restored while detached
          var undo = readCopy(backend.getItem(previousKey));
          var before = undo ? sanitize(undo.data) : defaultState();
          if (undo) extras.set(before, undo.data);
          if (!replaceIn(real, state, before, activeReplacement, detached.replacement)) return false;
        } else if (!writeInto(real, state, activeReplacement)) return false;
        backend = real; detached = null;
        return true;
      } catch (e) { return false; }
    }
    /* This tab now holds the only copy of its newest progress. */
    function detach(state) {
      var memory = memoryStorage();
      memory.setItem(KEY, encode(state, activeReplacement));
      try { var undo = real.getItem(previousKey); if (undo !== null) memory.setItem(previousKey, undo); } catch (e) { /* not readable now */ }
      detached = { replacement: activeReplacement };
      backend = memory; persistent = false;
    }
    /** `state` gains any progress found in storage. True only when stored; while onlyInThisTab() it is kept in memory. */
    function save(state) {
      if (!isCurrent(state)) return false; // never write a shape that load() could not read back
      if (detached && reattach(state)) return true;
      try { return writeInto(backend, state, activeReplacement) && !detached; }
      catch (e) {
        // Preserve the existing session-only fallback if storage becomes unavailable.
        if (real && !detached) detach(state);
        return false;
      }
    }

    // Bind each explicit replacement to a new ID in the same stored record as its progress.
    // A tab which loaded an earlier record must reload before it can merge or write again.
    function replace(state, previous) {
      if (!isCurrent(state) || !isCurrent(previous)) return false;
      if (detached) reattach(previous); // there may be room again
      return replaceIn(backend, state, previous, Date.now().toString(36) + '-' + Math.random().toString(36).slice(2), activeReplacement);
    }
    // Empty progress after a confirmed reset, or null when storage refused it.
    function reset() {
      var empty = defaultState();
      try { var now = look(backend); return replace(empty, now.current ? now.state : defaultState()) ? empty : null; } catch (e) { return null; }
    }
    /* The generation this tab last saw in the real storage. */
    function realGeneration() { return detached ? detached.replacement : activeReplacement; }

    var api = {
      generation: function () { return activeReplacement; },
      load: load, save: save, replace: replace, reset: reset,
      unreadableCopies: unreadableCopies,
      recoveryBlocked: function () { return recoveryBlocked; },
      newerSaveText: function () {
        try { var o = readStored(real || backend); return o.data && newerSchema(o.data.schema) ? o.text : null; } catch (e) { return null; }
      },
      wasReplaced: function () {
        try { return look(real || backend).replacement !== realGeneration(); } catch (e) { return false; }
      },
      /** Reads compatible progress without changing load status. */
      peek: function () {
        try {
          if (activeReplacement !== realGeneration()) return look(backend).state; // reset here, not stored yet
          var o = look(real || backend); return o.current && o.replacement === activeReplacement ? o.state : null;
        } catch (e) { return null; }
      },
      /** Another tab wrote. Puts back anything two crossing writes lost. True when the save was repaired. */
      sync: function () {
        if (!real) return false;
        try {
          var stored = look(real);
          if (!stored.current || !stored.changed || !preserveMain(real, stored) || !keepCovered(real, stored)) return false;
          real.setItem(KEY, encode(stored.state, stored.replacement, stored.raws));
          return true;
        } catch (e) { return false; }
      },
      /** Clears notes that have done their job. Returns how many are left. */
      tidy: function () {
        if (!real) return 0;
        try {
          var notes = readNotes(real), left = 0, now = Date.now();
          if (!notes.length) return 0;
          var stored = look(real);
          if (stored.current && stored.changed) { api.sync(); return notes.length; }
          notes.forEach(function (n) {
            if (now - n.at < NOTE_MS && n.at <= now) left++; else real.removeItem(n.key);
          });
          return left;
        } catch (e) { return 0; }
      },
      /** True when closing this tab would lose progress or choices that are stored nowhere else. */
      atRisk: function (state) {
        if (!real) return false; // no storage at all: said at the start
        try {
          var mine = progressKey(state), prefs = !same(prefsOf(state), seenPrefs);
          var holds = function (saved) { return progressKey(mergeStates(saved, state)) === progressKey(saved); };
          if (activeReplacement !== realGeneration()) return true; // a reset or restore that is not stored yet
          if (mine === progressKey(defaultState()) && !prefs) return false;
          if (prefs) return true;
          var stored = look(real);
          if (stored.current && stored.replacement === activeReplacement) return !holds(stored.state);
          var undo = readCopy(real.getItem(previousKey)); // replaced elsewhere: its undo copy may hold everything
          return !(undo && holds(sanitize(undo.data)));
        } catch (e) { return true; }
      },
      keep: function (state) {
        try {
          var stored = look(backend);
          if (!isCurrent(state) || (stored.data && newerSchema(stored.data.schema)) || stored.replacement !== activeReplacement) return false;
          if (!preservePrevious(backend)) return false;
          var text = safetyCopy(state);
          backend.setItem(previousKey, text);
          return backend.getItem(previousKey) === text; // a silently dropped undo copy is not kept
        } catch (e) { return false; }
      },
      kept: function () {
        try {
          var o = readCopy(backend.getItem(previousKey)); if (!o) return null;
          var state = sanitize(o.data); extras.set(state, o.data);
          return { savedAt: typeof o.savedAt === 'string' ? o.savedAt : null, state: state };
        } catch (e) { return null; }
      },
      dropKept: function () {
        try {
          var stored = look(backend);
          if ((stored.data && newerSchema(stored.data.schema)) || stored.replacement !== activeReplacement) return;
          if (preservePrevious(backend)) backend.removeItem(previousKey);
        } catch (e) { /* ignore */ }
      },
      isPersistent: function () { return persistent; },
      /** True while storage has failed and this tab holds the only copy of newer progress. */
      onlyInThisTab: function () { return detached !== null; },
      /** True when stored progress can be read, but nothing new can be stored right now. */
      isFull: function () { return !!real && !persistent; },
      /** True when some parts of the stored progress are damaged. */
      hasDamagedParts: function () { try { var o = readStored(real || backend); return isCurrent(o.data) && damaged(o.data); } catch (e) { return false; } },
      /** True once after a reset or restore put another tab's newer progress into the undo copy. */
      tookOtherProgress: function () { var was = setAside; setAside = false; return was; },
      onNote: null,
      status: function () { return lastStatus; }
    };
    return api;
  }

  return { KEY: KEY, NOTE_PREFIX: NOTE_PREFIX, NOTE_MS: NOTE_MS, SCHEMA: SCHEMA, GAME_VERSION: GAME_VERSION, defaultState: defaultState, sanitize: sanitize, createStore: createStore, memoryStorage: memoryStorage,
    BACKUP_KIND: BACKUP_KIND, exportBackup: exportBackup, parseBackup: parseBackup, mergeStates: mergeStates, mergeInto: mergeInto };
});
