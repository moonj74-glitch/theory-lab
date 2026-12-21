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
  var GAME_VERSION = '1.2.0';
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

  function num(v, lo, hi, dflt) {
    return (typeof v === 'number' && isFinite(v)) ? Math.max(lo, Math.min(hi, v)) : dflt;
  }
  function bool(v, dflt) { return typeof v === 'boolean' ? v : dflt; }
  function oneOf(v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; }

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
    if (raw.challenges && typeof raw.challenges === 'object') {
      C.LIST.forEach(function (c) {
        var r = raw.challenges[c.id];
        if (!r || typeof r !== 'object') return;
        var b = Array.isArray(r.bonus) ? r.bonus : [];
        d.challenges[c.id] = { done: r.done === true, bonus: [b[0] === true, b[1] === true], plays: num(r.plays, 0, 1e6, 0) };
      });
    }
    if (raw.achievements && typeof raw.achievements === 'object') {
      Object.keys(raw.achievements).forEach(function (k) {
        if (typeof raw.achievements[k] === 'number' && /^[a-z0-9-]{1,40}$/.test(k)) d.achievements[k] = raw.achievements[k];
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
    d.daily.lastDate = (typeof dy.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dy.lastDate)) ? dy.lastDate : '';
    d.daily.streak = Math.round(num(dy.streak, 0, 1e5, 0));
    d.daily.bestScore = Math.round(num(dy.bestScore, 0, 6, 0));
    d.daily.lastScore = Math.round(num(dy.lastScore, 0, 6, 0));
    d.seenIntro = bool(raw.seenIntro, false);
    return d;
  }

  /** Memory-backed stand-in for when localStorage is blocked (private mode, sandboxed frames). */
  function memoryStorage() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; }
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
    return JSON.stringify({ kind: BACKUP_KIND, schema: SCHEMA, gameVersion: GAME_VERSION, exportedAt: (now || new Date()).toISOString(), data: state }, null, 1);
  }
  function newerSchema(schema) { return Number.isInteger(schema) && schema > SCHEMA; }

  /** Validates a backup completely before anything is replaced.
   *  Accepts a backup file or a raw save. Returns {ok, state, exportedAt} or {ok:false, error}. */
  function parseBackup(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'Nothing to restore yet. Choose a backup file or paste a backup code.' };
    if (text.length > MAX_BACKUP_CHARS) return { ok: false, error: 'That is far too large to be a Theory Lab backup.' };
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: 'That is not a Theory Lab backup: the text could not be read. Check that the whole code was copied.' }; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'That is not a Theory Lab backup.' };
    var data = raw; var exportedAt = null;
    if (raw.kind !== undefined) {
      if (raw.kind !== BACKUP_KIND) return { ok: false, error: 'That backup belongs to a different app.' };
      data = raw.data; exportedAt = typeof raw.exportedAt === 'string' ? raw.exportedAt : null;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'That backup has no progress inside it.' };
    var schema = raw.kind !== undefined ? raw.schema : data.schema;
    if (typeof schema !== 'number' || schema < 1 || Math.floor(schema) !== schema) return { ok: false, error: 'That is not a Theory Lab backup (no version number).' };
    if (newerSchema(schema) || newerSchema(data.schema)) return { ok: false, error: 'This backup comes from a newer version of Theory Lab. Update the game, then restore it.' };
    if (!data.challenges || typeof data.challenges !== 'object') return { ok: false, error: 'That backup has no challenge progress inside it.' };
    return { ok: true, state: sanitize(data), exportedAt: exportedAt };
  }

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

    function readStored(storage) {
      var text = (storage || backend).getItem(KEY);
      var data;
      try { data = JSON.parse(text); } catch (e) { data = null; }
      return { text: text, data: data };
    }
    function isUnreadable(stored) {
      var data = stored.data;
      return stored.text !== null && !(data && typeof data === 'object' && !Array.isArray(data) &&
        (data.schema === SCHEMA || newerSchema(data.schema)));
    }
    function readRecovery(storage) {
      var text = storage.getItem(unreadableKey);
      if (text === null) return [];
      var copies = JSON.parse(text);
      if (!Array.isArray(copies) || !copies.every(function (copy) { return typeof copy === 'string'; })) {
        throw new Error('Unreadable recovery history');
      }
      return copies;
    }
    // Preserve the exact raw text before an ordinary save, reset or restore
    // replaces unreadable progress. A failed recovery write blocks replacement.
    function preserveUnreadable(stored) {
      recoveryBlocked = false;
      if (!isUnreadable(stored)) return true;
      try {
        var copies = readRecovery(backend);
        if (copies.indexOf(stored.text) < 0) {
          copies.push(stored.text);
          var text = JSON.stringify(copies);
          backend.setItem(unreadableKey, text);
          if (backend.getItem(unreadableKey) !== text) throw new Error('Recovery copy did not persist');
        }
        if (backend.getItem(KEY) !== stored.text) throw new Error('Progress changed while preserving it');
        return true;
      } catch (e) { recoveryBlocked = true; return false; }
    }
    function unreadableCopies() {
      var storage = real || backend, copies = [];
      try {
        try { copies = readRecovery(storage); }
        catch (e) {
          var raw = storage.getItem(unreadableKey);
          if (raw !== null) copies.push(raw);
        }
        var stored = readStored(storage);
        if (isUnreadable(stored) && copies.indexOf(stored.text) < 0) copies.push(stored.text);
      } catch (e) { /* storage is unavailable */ }
      return copies;
    }
    function replacementOf(data) {
      return data && typeof data._replacementId === 'string' ? data._replacementId : null;
    }
    function writable(data) {
      return !(data && newerSchema(data.schema)) && replacementOf(data) === activeReplacement;
    }
    function encode(state, replacement) {
      return JSON.stringify(replacement === null ? state : Object.assign({}, state, { _replacementId: replacement }));
    }
    function safetyCopy(state) {
      return JSON.stringify({ savedAt: new Date().toISOString(), data: state });
    }

    function load() {
      var stored;
      try { stored = readStored(); } catch (e) { lastStatus = 'unavailable'; return defaultState(); }
      var data = stored.data;
      activeReplacement = replacementOf(data);
      if (stored.text == null) { lastStatus = persistent ? 'new' : 'unavailable'; return defaultState(); }
      if (data && newerSchema(data.schema)) { lastStatus = 'future'; return defaultState(); }
      lastStatus = data && typeof data === 'object' && data.schema === SCHEMA ? 'loaded' : 'corrupt';
      return sanitize(data);
    }
    // After a storage failure (often just full), each later save tries the real storage again. Progress another
    // tab stored meanwhile is united with this tab's; a reset or restore made elsewhere is never overwritten.
    function reattach(state) {
      var memory = backend;
      backend = real;
      try {
        var stored = readStored();
        var blocked = (stored.data && newerSchema(stored.data.schema)) || replacementOf(stored.data) !== detached.replacement;
        if (blocked || !preserveUnreadable(stored)) { backend = memory; return false; }
        var compatible = stored.data && stored.data.schema === SCHEMA;
        var replacedHere = activeReplacement !== detached.replacement; // this tab reset or restored while detached
        if (replacedHere) {
          var undo = memory.getItem(previousKey);
          if (undo) backend.setItem(previousKey, undo);
        }
        var text = encode(compatible && !replacedHere ? mergeStates(sanitize(stored.data), state) : state, activeReplacement);
        if (backend.getItem(KEY) !== stored.text) { backend = memory; return false; }
        backend.setItem(KEY, text);
        if (backend.getItem(KEY) !== text) { backend = memory; return false; }
        persistent = true; detached = null;
        return true;
      } catch (e) { backend = memory; return false; }
    }
    function save(state) {
      if (detached && reattach(state)) return true;
      var text;
      try {
        text = encode(state, activeReplacement);
        var stored = readStored();
        if (!writable(stored.data) || !preserveUnreadable(stored)) return false;
        if (backend.getItem(KEY) !== stored.text) return false;
        backend.setItem(KEY, text);
        var saved = backend.getItem(KEY) === text; // storage that silently drops a write has not saved
        if (saved && real && backend === real) persistent = true; // quota may have cleared since startup
        return saved;
      } catch (e) {
        // Preserve the existing session-only fallback if storage becomes unavailable.
        if (persistent && text !== undefined) {
          detached = { replacement: activeReplacement };
          backend = memoryStorage(); persistent = false; backend.setItem(KEY, text);
        }
        return false;
      }
    }

    // Bind each explicit replacement to a new ID in the same stored record as its progress.
    // A tab which loaded an earlier record must reload before it can merge or write again.
    function replace(state, previous) {
      var oldBackup;
      var writtenBackup;
      try {
        var stored = readStored();
        if (!writable(stored.data) || !preserveUnreadable(stored)) return false;
        var id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        var text = encode(state, id);
        var merged = stored.data && stored.data.schema === SCHEMA ? mergeStates(sanitize(stored.data), previous) : previous;
        oldBackup = backend.getItem(previousKey);
        var backup = safetyCopy(merged);
        backend.setItem(previousKey, backup);
        writtenBackup = backup;
        if (backend.getItem(previousKey) !== backup) throw new Error('Undo copy unavailable');
        if (backend.getItem(KEY) !== stored.text) throw new Error('Progress changed while replacing it');
        backend.setItem(KEY, text);
        if (backend.getItem(KEY) !== text) throw new Error('Replacement unconfirmed');
        activeReplacement = id;
        return true;
      } catch (e) {
        // Restore undo if our write is still the latest copy and the new progress could not be saved.
        try {
          if (writtenBackup !== undefined && backend.getItem(previousKey) === writtenBackup) {
            if (oldBackup == null) backend.removeItem(previousKey);
            else backend.setItem(previousKey, oldBackup);
          }
        } catch (err) { /* leave the recovery copy if storage will not accept another write */ }
        return false;
      }
    }
    // Empty progress after a confirmed reset, or null when storage refused it.
    function reset() {
      var empty = defaultState();
      try { return replace(empty, sanitize(readStored().data)) ? empty : null; } catch (e) { return null; }
    }
    return {
      load: load, save: save, replace: replace, reset: reset,
      unreadableCopies: unreadableCopies,
      recoveryBlocked: function () { return recoveryBlocked; },
      newerSaveText: function () {
        try { var o = readStored(); return o.data && newerSchema(o.data.schema) ? o.text : null; } catch (e) { return null; }
      },
      wasReplaced: function () {
        try { return replacementOf(readStored().data) !== activeReplacement; } catch (e) { return false; }
      },
      /** Reads compatible progress without changing load status. */
      peek: function () {
        try { var o = readStored().data; return o && o.schema === SCHEMA && writable(o) ? sanitize(o) : null; } catch (e) { return null; }
      },
      keep: function (state) {
        try {
          if (!writable(readStored().data)) return false;
          var text = safetyCopy(state);
          backend.setItem(previousKey, text);
          return backend.getItem(previousKey) === text; // a silently dropped undo copy is not kept
        } catch (e) { return false; }
      },
      kept: function () {
        try {
          var t = backend.getItem(previousKey); if (!t) return null;
          var o = JSON.parse(t); return o && o.data && !newerSchema(o.data.schema) ? { savedAt: o.savedAt, state: sanitize(o.data) } : null;
        } catch (e) { return null; }
      },
      dropKept: function () { try { if (writable(readStored().data)) backend.removeItem(previousKey); } catch (e) { /* ignore */ } },
      isPersistent: function () { return persistent; },
      /** True while storage has failed and this tab holds the only copy of newer progress. */
      onlyInThisTab: function () { return detached !== null; },
      status: function () { return lastStatus; }
    };
  }

  return { KEY: KEY, SCHEMA: SCHEMA, GAME_VERSION: GAME_VERSION, defaultState: defaultState, sanitize: sanitize, createStore: createStore, memoryStorage: memoryStorage,
    BACKUP_KIND: BACKUP_KIND, exportBackup: exportBackup, parseBackup: parseBackup, mergeStates: mergeStates, mergeInto: mergeInto };
});
