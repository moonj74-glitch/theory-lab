/* Theory Lab — music theory core (pure functions, no DOM).
 * Works in the browser (window.TL.theory) and in Node (module.exports) for tests. */
(function (root, factory) {
  var mod = factory();
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else { root.TL = root.TL || {}; root.TL.theory = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SHARP = '♯';
  var FLAT = '♭';
  var LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
  var SHARP_NAMES = ['C', 'C' + SHARP, 'D', 'D' + SHARP, 'E', 'F', 'F' + SHARP, 'G', 'G' + SHARP, 'A', 'A' + SHARP, 'B'];
  var FLAT_NAMES = ['C', 'D' + FLAT, 'D', 'E' + FLAT, 'E', 'F', 'G' + FLAT, 'G', 'A' + FLAT, 'A', 'B' + FLAT, 'B'];
  var BLACK = [false, true, false, true, false, false, true, false, true, false, true, false];

  function mod12(n) { return ((n % 12) + 12) % 12; }
  function pitchClass(midi) { return mod12(midi); }
  function octaveOf(midi) { return Math.floor(midi / 12) - 1; }
  function isBlack(midi) { return BLACK[mod12(midi)]; }
  function midiToFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function pcName(pc, pref) { return pref === 'flat' ? FLAT_NAMES[mod12(pc)] : SHARP_NAMES[mod12(pc)]; }
  function noteName(midi, pref) { return pcName(midi, pref) + octaveOf(midi); }
  /** Label for a piano key: black keys get both names. */
  function keyLabel(pc) {
    pc = mod12(pc);
    return BLACK[pc] ? SHARP_NAMES[pc] + '/' + FLAT_NAMES[pc] : SHARP_NAMES[pc];
  }

  /** Parse "C", "C#", "Db", "C♯4" … into a pitch class (0–11). Returns -1 if invalid. */
  function parsePc(name) {
    if (typeof name !== 'string' || !name.length) return -1;
    var letter = LETTERS.indexOf(name[0].toUpperCase());
    if (letter < 0) return -1;
    var pc = LETTER_PC[letter];
    for (var i = 1; i < name.length; i++) {
      var ch = name[i];
      if (ch === '#' || ch === SHARP) pc++;
      else if (ch === 'b' || ch === FLAT) pc--;
      else break;
    }
    return mod12(pc);
  }

  function accidental(n) {
    if (n === 0) return '';
    if (n > 0) return new Array(n + 1).join(SHARP);
    return new Array(-n + 1).join(FLAT);
  }
  /** Spell pitch class `pc` using the letter at index `letterIdx` (0 = C). */
  function spellWithLetter(letterIdx, pc) {
    var l = ((letterIdx % 7) + 7) % 7;
    var diff = mod12(pc - LETTER_PC[l]);
    if (diff > 6) diff -= 12;
    return LETTERS[l] + accidental(diff);
  }
  /** Readout text for a spelled name: a double sharp reads "C double-sharp" instead of "C♯♯"
   *  (the 𝄪 symbol is missing from many phone fonts). Spelling itself is unchanged. */
  function displayName(spelled) {
    return String(spelled).replace(SHARP + SHARP, ' double-sharp').replace(FLAT + FLAT, ' double-flat');
  }
  /** How many sharps/flats a spelled name carries (+ sharps, - flats). */
  function accidentalOffset(spelled) {
    var n = 0;
    for (var i = 1; i < spelled.length; i++) {
      if (spelled[i] === SHARP || spelled[i] === '#') n++;
      else if (spelled[i] === FLAT || spelled[i] === 'b') n--;
    }
    return n;
  }
  /** Diatonic staff step for a spelled note at a midi pitch. E4 = 0, F4 = 1 … */
  function staffStep(midi, spelled) {
    var l = LETTERS.indexOf(spelled[0]);
    var acc = accidentalOffset(spelled);
    var octave = Math.round((midi - acc - LETTER_PC[l]) / 12) - 1;
    return (octave * 7 + l) - (4 * 7 + 2);
  }

  // ---------- Intervals ----------
  var INTERVALS = [
    { semitones: 0, name: 'Unison', short: 'P1' },
    { semitones: 1, name: 'Half step', alt: 'minor 2nd', short: 'm2' },
    { semitones: 2, name: 'Whole step', alt: 'major 2nd', short: 'M2' },
    { semitones: 3, name: 'Minor 3rd', short: 'm3' },
    { semitones: 4, name: 'Major 3rd', short: 'M3' },
    { semitones: 5, name: 'Perfect 4th', short: 'P4' },
    { semitones: 6, name: 'Tritone', short: 'TT' },
    { semitones: 7, name: 'Perfect 5th', short: 'P5' },
    { semitones: 8, name: 'Minor 6th', short: 'm6' },
    { semitones: 9, name: 'Major 6th', short: 'M6' },
    { semitones: 10, name: 'Minor 7th', short: 'm7' },
    { semitones: 11, name: 'Major 7th', short: 'M7' },
    { semitones: 12, name: 'Octave', short: 'P8' }
  ];
  function intervalName(semitones) {
    var s = Math.abs(Math.round(semitones));
    if (s <= 12) return INTERVALS[s].name;
    if (s % 12 === 0) return (s / 12) + ' octaves';
    return INTERVALS[s % 12].name + (s < 24 ? ' + octave' : ' + ' + Math.floor(s / 12) + ' octaves');
  }
  function halfSteps(n) { return n === 1 ? '1 half step' : n + ' half steps'; }

  // ---------- Chords ----------
  var QUALITIES = {
    major: { intervals: [0, 4, 7], label: 'major', mood: 'bright' },
    minor: { intervals: [0, 3, 7], label: 'minor', mood: 'dark' },
    diminished: { intervals: [0, 3, 6], label: 'diminished', mood: 'tense' },
    augmented: { intervals: [0, 4, 8], label: 'augmented', mood: 'dreamy' }
  };
  var ROOT_SPELL = {
    major: ['C', 'D' + FLAT, 'D', 'E' + FLAT, 'E', 'F', 'F' + SHARP, 'G', 'A' + FLAT, 'A', 'B' + FLAT, 'B'],
    minor: ['C', 'C' + SHARP, 'D', 'E' + FLAT, 'E', 'F', 'F' + SHARP, 'G', 'G' + SHARP, 'A', 'B' + FLAT, 'B'],
    diminished: ['C', 'C' + SHARP, 'D', 'D' + SHARP, 'E', 'F', 'F' + SHARP, 'G', 'G' + SHARP, 'A', 'A' + SHARP, 'B'],
    augmented: ['C', 'D' + FLAT, 'D', 'E' + FLAT, 'E', 'F', 'F' + SHARP, 'G', 'A' + FLAT, 'A', 'B' + FLAT, 'B']
  };
  function rootName(rootPc, quality) { return ROOT_SPELL[quality][mod12(rootPc)]; }
  function chordName(rootPc, quality) { return rootName(rootPc, quality) + ' ' + QUALITIES[quality].label; }
  function triadPcs(rootPc, quality) {
    return QUALITIES[quality].intervals.map(function (iv) { return mod12(rootPc + iv); });
  }
  /** Correct letter spelling: D major = D F♯ A, E♭ major = E♭ G B♭. */
  function spellTriad(rootPc, quality) {
    var rn = rootName(rootPc, quality);
    var li = LETTERS.indexOf(rn[0]);
    return QUALITIES[quality].intervals.map(function (iv, k) {
      return k === 0 ? rn : spellWithLetter(li + 2 * k, rootPc + iv);
    });
  }

  function uniqueSorted(midis) {
    var seen = {}; var out = [];
    (midis || []).forEach(function (m) {
      if (typeof m === 'number' && isFinite(m) && !seen[m]) { seen[m] = true; out.push(m); }
    });
    return out.sort(function (a, b) { return a - b; });
  }

  /** Identify what a set of notes forms: note, octave, interval, triad or cluster. */
  function identify(midis) {
    var sorted = uniqueSorted(midis);
    if (!sorted.length) return { kind: 'empty' };
    var pcs = [];
    sorted.forEach(function (m) { var pc = mod12(m); if (pcs.indexOf(pc) < 0) pcs.push(pc); });
    var bass = sorted[0];
    if (pcs.length === 1) {
      return sorted.length > 1
        ? { kind: 'octave', pc: pcs[0], name: pcName(pcs[0]) + ' in octaves', notes: sorted }
        : { kind: 'note', pc: pcs[0], midi: bass, name: noteName(bass), notes: sorted };
    }
    if (pcs.length === 2) {
      // With doubled notes, name the lowest one and the nearest of the other note above it: both ends of the interval that is counted.
      var top = sorted.filter(function (m) { return mod12(m) === pcs[1]; })[0];
      return { kind: 'interval', semitones: top - bass, name: intervalName(top - bass), low: bass, high: top, notes: sorted };
    }
    if (pcs.length === 3) {
      var order = ['major', 'minor', 'diminished', 'augmented'];
      for (var i = 0; i < pcs.length; i++) {
        var r = pcs[i];
        var rel = pcs.map(function (p) { return mod12(p - r); }).sort(function (a, b) { return a - b; });
        for (var q = 0; q < order.length; q++) {
          var iv = QUALITIES[order[q]].intervals;
          if (rel[0] === iv[0] && rel[1] === iv[1] && rel[2] === iv[2]) {
            var tri = triadPcs(r, order[q]);
            var inv = tri.indexOf(mod12(bass));
            return {
              kind: 'triad', rootPc: r, quality: order[q], name: chordName(r, order[q]),
              spelled: spellTriad(r, order[q]), inversion: inv, bassPc: mod12(bass), notes: sorted,
              mood: QUALITIES[order[q]].mood
            };
          }
        }
      }
    }
    return { kind: 'cluster', pcs: pcs, notes: sorted };
  }

  /** Spell each midi note in a set — uses chord spelling when it forms a triad. */
  function spellNotes(midis) {
    var id = identify(midis);
    var sorted = uniqueSorted(midis);
    if (id.kind === 'triad') {
      var tri = triadPcs(id.rootPc, id.quality);
      return sorted.map(function (m) { return { midi: m, name: id.spelled[tri.indexOf(mod12(m))] }; });
    }
    return sorted.map(function (m) { return { midi: m, name: pcName(m) }; });
  }

  // ---------- Rhythm ----------
  var DURATIONS = {
    whole: { id: 'whole', beats: 4, rest: false, name: 'Whole note', short: 'Whole' },
    dottedHalf: { id: 'dottedHalf', beats: 3, rest: false, name: 'Dotted half note', short: 'Dotted half' },
    half: { id: 'half', beats: 2, rest: false, name: 'Half note', short: 'Half' },
    quarter: { id: 'quarter', beats: 1, rest: false, name: 'Quarter note', short: 'Quarter' },
    eighth: { id: 'eighth', beats: 0.5, rest: false, name: 'Eighth note', short: 'Eighth' },
    halfRest: { id: 'halfRest', beats: 2, rest: true, name: 'Half rest', short: 'Half rest' },
    quarterRest: { id: 'quarterRest', beats: 1, rest: true, name: 'Quarter rest', short: 'Qtr rest' },
    eighthRest: { id: 'eighthRest', beats: 0.5, rest: true, name: 'Eighth rest', short: '8th rest' }
  };
  var DURATION_ORDER = ['whole', 'dottedHalf', 'half', 'quarter', 'eighth', 'halfRest', 'quarterRest', 'eighthRest'];
  var METERS = {
    '2/4': { id: '2/4', beats: 2, feel: 'a march: ONE-two, ONE-two' },
    '3/4': { id: '3/4', beats: 3, feel: 'a waltz: ONE-two-three' },
    '4/4': { id: '4/4', beats: 4, feel: 'common time: ONE-two-three-four' }
  };
  function meterBeats(meter) { return (METERS[meter] || METERS['4/4']).beats; }
  function measureTotal(items) {
    return (items || []).reduce(function (sum, id) { return sum + (DURATIONS[id] ? DURATIONS[id].beats : 0); }, 0);
  }
  function measureStatus(items, meter) {
    var cap = meterBeats(meter);
    var total = measureTotal(items);
    return { total: total, capacity: cap, remaining: cap - total, state: total === cap ? 'full' : total > cap ? 'over' : 'under' };
  }
  function formatBeats(b) {
    var whole = Math.floor(b + 1e-9);
    var half = Math.abs(b - whole - 0.5) < 1e-9;
    if (half) return (whole ? String(whole) : '') + '½';
    return String(Math.round(b * 100) / 100);
  }
  function beatsWord(b) { return formatBeats(b) + (b > 0 && b <= 1 ? ' beat' : ' beats'); }
  /** Greedy suggestion of note values that would fill `remaining` beats. */
  function suggestFill(remaining) {
    var out = []; var left = remaining;
    ['whole', 'dottedHalf', 'half', 'quarter', 'eighth'].forEach(function (id) {
      while (left >= DURATIONS[id].beats - 1e-9 && out.length < 4) { out.push(id); left -= DURATIONS[id].beats; }
    });
    return out;
  }
  function gridSteps(meter) { return meterBeats(meter) * 2; }
  function stepLabel(step) { return step % 2 === 0 ? String(step / 2 + 1) : '&'; }
  function stepPhrase(step) { return step % 2 === 0 ? 'beat ' + (step / 2 + 1) : 'the "&" after ' + ((step - 1) / 2 + 1); }

  // ---------- Randomness (seedable for tests) ----------
  function makeRng(seed) {
    var a = (seed >>> 0) || 0x9e3779b9;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function shuffle(rng, arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Landmarks that help beginners find keys by the black-key groups.
  var LANDMARKS = [
    'just left of the group of two black keys',
    'the first black key of the pair of two',
    'between the two black keys',
    'the second black key of the pair of two',
    'just right of the two black keys',
    'just left of the group of three black keys',
    'the first black key of the group of three',
    'between the first and second of the three black keys',
    'the middle black key of the group of three',
    'between the second and third of the three black keys',
    'the last black key of the group of three',
    'just right of the three black keys'
  ];

  return {
    SHARP: SHARP, FLAT: FLAT, LETTERS: LETTERS, SHARP_NAMES: SHARP_NAMES, FLAT_NAMES: FLAT_NAMES,
    mod12: mod12, pitchClass: pitchClass, octaveOf: octaveOf, isBlack: isBlack, midiToFreq: midiToFreq,
    pcName: pcName, noteName: noteName, keyLabel: keyLabel, parsePc: parsePc, spellWithLetter: spellWithLetter,
    staffStep: staffStep, accidentalOffset: accidentalOffset, displayName: displayName,
    INTERVALS: INTERVALS, intervalName: intervalName, halfSteps: halfSteps,
    QUALITIES: QUALITIES, rootName: rootName, chordName: chordName, triadPcs: triadPcs, spellTriad: spellTriad,
    identify: identify, spellNotes: spellNotes, uniqueSorted: uniqueSorted,
    DURATIONS: DURATIONS, DURATION_ORDER: DURATION_ORDER, METERS: METERS, meterBeats: meterBeats,
    measureTotal: measureTotal, measureStatus: measureStatus, formatBeats: formatBeats, beatsWord: beatsWord,
    suggestFill: suggestFill, gridSteps: gridSteps, stepLabel: stepLabel, stepPhrase: stepPhrase,
    makeRng: makeRng, randInt: randInt, pick: pick, shuffle: shuffle, LANDMARKS: LANDMARKS
  };
});
