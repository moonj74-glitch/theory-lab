// Unit tests for Theory Lab's pure logic. Run: node --test tests/unit
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../js/theory.js');
const C = require('../../js/challenges.js');
const P = require('../../js/progress.js');
const S = require('../../js/storage.js');

// ------------------------------------------------------------ theory
test('the notes named for an interval are the two that are counted, and written as that interval (1.2.10)', () => {
  const doubled = T.identify([60, 64, 72]);
  assert.deepEqual([doubled.low, doubled.high, doubled.semitones, doubled.name], [60, 64, 4, 'Major 3rd']);
  const wide = T.identify([60, 76]);
  assert.deepEqual([wide.low, wide.high, wide.semitones], [60, 76, 16]);
  assert.equal(T.intervalName(25), 'Half step + 2 octaves');
  for (const [root, name] of [[60, 'E♭4'], [62, 'F4'], [64, 'G4'], [65, 'A♭4'], [67, 'B♭4']]) {
    assert.match(C.checkInterval({ root, semitones: 3 }, root + 3).message, new RegExp('up to ' + name + ' is 3 half steps: a minor 3rd'));
  }
  assert.match(C.checkInterval({ root: 62, semitones: 4 }, 66).message, /D4 up to F♯4/);
  const page = { TL: { theory: T } };
  new Function('window', require('node:fs').readFileSync(require('node:path').join(__dirname, '../../js/art.js'), 'utf8')).call(page, page);
  assert.match(page.TL.art.staff([{ name: 'B♯', midi: 60 }, { name: 'C♭', midi: 71 }, { name: 'G♯', midi: 68 }]), /B♯3, G♯4, C♭5/);
});
test('note names, pitch classes and frequencies', () => {
  assert.equal(T.noteName(60), 'C4');
  assert.equal(T.noteName(61), 'C♯4');
  assert.equal(T.noteName(61, 'flat'), 'D♭4');
  assert.equal(T.keyLabel(1), 'C♯/D♭');
  assert.equal(T.midiToFreq(69), 440);
  assert.ok(Math.abs(T.midiToFreq(60) - 261.6256) < 0.001);
  assert.equal(T.isBlack(61), true);
  assert.equal(T.isBlack(64), false);
  assert.equal(T.parsePc('Bb'), 10);
  assert.equal(T.parsePc('F♯'), 6);
  assert.equal(T.parsePc('x'), -1);
});

test('intervals are named by half steps', () => {
  assert.equal(T.intervalName(1), 'Half step');
  assert.equal(T.intervalName(4), 'Major 3rd');
  assert.equal(T.intervalName(7), 'Perfect 5th');
  assert.equal(T.intervalName(12), 'Octave');
  assert.equal(T.intervalName(24), '2 octaves');
  assert.equal(T.intervalName(16), 'Major 3rd + octave');
});

test('triads are spelled with correct letters', () => {
  assert.deepEqual(T.spellTriad(2, 'major'), ['D', 'F♯', 'A']);
  assert.deepEqual(T.spellTriad(3, 'major'), ['E♭', 'G', 'B♭']);
  assert.deepEqual(T.spellTriad(0, 'minor'), ['C', 'E♭', 'G']);
  assert.deepEqual(T.spellTriad(6, 'minor'), ['F♯', 'A', 'C♯']);
  assert.deepEqual(T.spellTriad(1, 'major'), ['D♭', 'F', 'A♭']);
});

test('identify recognises notes, intervals, triads, inversions and clusters', () => {
  assert.equal(T.identify([]).kind, 'empty');
  assert.equal(T.identify([60]).kind, 'note');
  assert.equal(T.identify([60, 72]).kind, 'octave');
  const iv = T.identify([60, 67]);
  assert.equal(iv.kind, 'interval'); assert.equal(iv.semitones, 7);
  const cmaj = T.identify([60, 64, 67]);
  assert.equal(cmaj.name, 'C major'); assert.equal(cmaj.inversion, 0);
  const inv = T.identify([64, 67, 72]);
  assert.equal(inv.name, 'C major'); assert.equal(inv.inversion, 1);
  assert.equal(T.identify([67, 72, 76]).inversion, 2);
  assert.equal(T.identify([69, 72, 76]).name, 'A minor');
  assert.equal(T.identify([60, 64, 67, 72]).name, 'C major', 'doubled root still a triad');
  assert.equal(T.identify([71, 74, 77]).quality, 'diminished');
  assert.equal(T.identify([60, 64, 68]).quality, 'augmented');
  assert.equal(T.identify([60, 61, 62]).kind, 'cluster');
});

test('staff steps place notes correctly', () => {
  assert.equal(T.staffStep(64, 'E'), 0);       // bottom line
  assert.equal(T.staffStep(60, 'C'), -2);      // middle C ledger line
  assert.equal(T.staffStep(77, 'F'), 8);       // top line
  assert.equal(T.staffStep(66, 'F♯'), 1);
  assert.equal(T.staffStep(66, 'G♭'), 2);
});

test('rhythm durations, measure status and suggestions', () => {
  assert.equal(T.measureTotal(['half', 'quarter', 'eighth', 'eighthRest']), 4);
  assert.equal(T.measureStatus(['whole'], '4/4').state, 'full');
  assert.equal(T.measureStatus(['whole'], '3/4').state, 'over');
  assert.equal(T.measureStatus(['quarter'], '3/4').remaining, 2);
  assert.equal(T.formatBeats(1.5), '1½');
  assert.equal(T.formatBeats(0.5), '½');
  assert.deepEqual(T.suggestFill(1.5), ['quarter', 'eighth']);
  assert.equal(T.gridSteps('3/4'), 6);
  assert.equal(T.stepLabel(2), '2');
  assert.equal(T.stepLabel(3), '&');
});

test('seeded RNG is deterministic', () => {
  const a = T.makeRng(42); const b = T.makeRng(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
  const r = T.makeRng(7);
  for (let i = 0; i < 200; i++) { const v = r(); assert.ok(v >= 0 && v < 1); }
});

// ------------------------------------------------------------ challenge definitions
test('there are 24 challenges, six per lab, each with two bonus goals', () => {
  assert.equal(C.LIST.length, 24);
  ['rhythm', 'chord', 'ear', 'melody'].forEach(lab => assert.equal(C.byLab(lab).length, 6));
  assert.deepEqual(P.LAB_IDS, ['rhythm', 'chord', 'ear', 'melody']);
  assert.deepEqual(C.LIST.map(c => c.id).join(' '), 'R1 R2 R3 R4 R5 R6 C1 C2 C3 C4 C5 C6 E1 E2 E3 E4 E5 E6 M1 M2 M3 M4 M5 M6');
  C.LIST.forEach(c => {
    assert.equal(c.bonus.length, 2, c.id);
    assert.ok(c.intro && c.goal && c.notes && c.title, c.id);
  });
  assert.equal(C.nextInLab('R1').id, 'R2');
  assert.equal(C.nextInLab('R4').id, 'R5');
  assert.equal(C.nextInLab('R6'), null);
});

// ------------------------------------------------------------ rhythm checkers
function pat(rows) {
  const p = C.emptyPattern(8);
  Object.keys(rows).forEach(r => rows[r].forEach(s => { p[r][s] = true; }));
  return p;
}
test('R1 Steady Pulse: four kicks on the beats', () => {
  assert.equal(C.checkR1(pat({})).ok, false);
  assert.match(C.checkR1(pat({ kick: [0, 2] })).message, /beats 3 and 4/);
  const off = C.checkR1(pat({ kick: [0, 1, 2, 4, 6] }));
  assert.equal(off.ok, false); assert.match(off.message, /between beats/);
  const ok = C.checkR1(pat({ kick: [0, 2, 4, 6] }));
  assert.equal(ok.ok, true); assert.equal(ok.bonus[0], false);
  assert.equal(C.checkR1(pat({ kick: [0, 2, 4, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] })).bonus[0], true);
});
test('R2 Backbeat: kick 1 & 3, snare 2 & 4, bonuses', () => {
  assert.equal(C.checkR2(pat({ kick: [0, 4] })).ok, false);
  assert.match(C.checkR2(pat({ kick: [0, 4], snare: [0, 2, 6] })).message, /bumps into the kick/);
  // 1.2.9: a bump needs a kick in that very place
  [[0, 1], [4, 3]].forEach(([at, beat]) => [[], [at], [4 - at], [0, 4]].forEach(kick => {
    const r = C.checkR2(pat({ kick, snare: [at, 2, 6] })), there = kick.includes(at);
    assert.equal(r.ok, false);
    assert.equal(/bumps into the kick/.test(r.message), there, `beat ${beat}, kicks ${kick}`);
    assert.match(r.message, new RegExp((there ? 'on beat ' : 'does not go on beat ') + beat + '.*waits for 2 and 4'));
  }));
  const ok = C.checkR2(pat({ kick: [0, 4], snare: [2, 6] }));
  assert.equal(ok.ok, true);
  const b = C.checkR2(pat({ kick: [0, 4, 5], snare: [2, 6], hat: [0, 2, 4, 6] }));
  assert.deepEqual(b.bonus, [true, true]);
});
test('R3 Fill the Beaker', () => {
  const st = m => ({ meter: '4/4', measures: [m] });
  assert.equal(C.checkR3(st([])).ok, false);
  assert.match(C.checkR3(st(['half'])).message, /2 of 4 beats/);
  assert.match(C.checkR3(st(['whole'])).message, /swap a note for a rest/);
  assert.match(C.checkR3(st(['quarterRest', 'quarterRest', 'quarter', 'quarter'])).message, /two different lengths/);
  const ok = C.checkR3(st(['half', 'quarterRest', 'quarter']));
  assert.equal(ok.ok, true); assert.deepEqual(ok.bonus, [false, false]);
  const full = C.checkR3(st(['half', 'quarterRest', 'eighth', 'eighthRest']));
  assert.deepEqual(full.bonus, [true, true]);
});
test('R4 Waltz Machine', () => {
  assert.match(C.checkR4({ meter: '4/4', measures: [['dottedHalf'], ['half', 'quarter']] }).message, /3\/4/);
  assert.match(C.checkR4({ meter: '3/4', measures: [['whole'], []] }).message, /overflowing/);
  assert.match(C.checkR4({ meter: '3/4', measures: [['dottedHalf'], ['dottedHalf']] }).message, /identical/);
  const ok = C.checkR4({ meter: '3/4', measures: [['dottedHalf'], ['half', 'quarterRest']] });
  assert.equal(ok.ok, true); assert.deepEqual(ok.bonus, [true, true]);
});

// ------------------------------------------------------------ chord checkers
test('C1 Note Hunt targets and feedback', () => {
  for (let seed = 1; seed < 40; seed++) {
    const t = C.noteHuntTargets(T.makeRng(seed));
    assert.equal(t.length, 5);
    assert.equal(new Set(t.map(x => x.pc)).size, 5, 'targets are distinct');
    assert.equal(T.isBlack(t[4].pc), true, 'last target is a black key');
    t.forEach(x => assert.equal(T.parsePc(x.name), x.pc));
  }
  assert.equal(C.checkNoteHunt({ pc: 4, name: 'E' }, 64).correct, true);
  const wrong = C.checkNoteHunt({ pc: 4, name: 'E' }, 65, [60, 79]);
  assert.equal(wrong.correct, false); assert.match(wrong.message, /1 key to the left/);
  assert.match(C.checkNoteHunt({ pc: 1, name: 'D♭' }, 61).message, /also called C♯/);
});
test('C2 Interval Ladder checking', () => {
  const r = { root: 60, semitones: 4 };
  assert.equal(C.checkInterval(r, 64).correct, true);
  assert.match(C.checkInterval(r, 63).message, /minor 3rd.*1 key higher/);
  assert.match(C.checkInterval(r, 59).message, /below the root/);
  assert.match(C.checkInterval(r, 60).message, /root itself/);
  C.intervalRounds(T.makeRng(3)).forEach(x => assert.ok(x.root + 12 <= 79, 'octave reachable on the tablet keyboard'));
  C.intervalRounds(T.makeRng(3), [60, 62, 64]).forEach(x => assert.ok(x.root + 12 <= 76, 'octave reachable on the phone keyboard'));
});
test('C3 Major Recipe statuses', () => {
  assert.equal(C.checkMajorRecipe([60, 64, 67], []).status, 'new');
  assert.equal(C.checkMajorRecipe([60, 64, 67], [0]).status, 'repeat');
  const minor = C.checkMajorRecipe([69, 72, 76], []);
  assert.equal(minor.status, 'wrong'); assert.match(minor.message, /third \(C\) one half step to C♯/);
  assert.equal(C.checkMajorRecipe([60, 64], []).status, 'partial');
  assert.equal(C.checkMajorRecipe([61, 65, 68], []).chord.name, 'D♭ major');
});
test('C4 Mood Swing orders and advice', () => {
  const orders = C.makeOrders(T.makeRng(9));
  assert.equal(orders.length, 4);
  assert.equal(orders[1].root, orders[2].root, 'order 3 is the major twin of order 2');
  assert.equal(C.checkOrder({ root: 2, quality: 'major' }, [62, 66, 69]).correct, true);
  assert.match(C.checkOrder({ root: 2, quality: 'major' }, [62, 65, 69]).message, /raise the third, F, to F♯/);
  assert.match(C.checkOrder({ root: 0, quality: 'minor' }, [60, 64, 67]).message, /lower the third, E, to E♭/);
  assert.match(C.checkOrder({ root: 9, quality: 'minor' }, [64, 67, 71]).message, /The order is A minor/);
});

// ------------------------------------------------------------ ear checkers
test('E1 pitch rounds shrink with level and answers check', () => {
  const r0 = C.makePitchRound(T.makeRng(1), 0);
  assert.equal(Math.abs(r0.second - r0.first), 12);
  const r5 = C.makePitchRound(T.makeRng(2), 5);
  assert.ok([0, 1].includes(Math.abs(r5.second - r5.first)));
  assert.equal(C.checkPitch(r0, r0.answer).correct, true);
  assert.equal(C.checkPitch({ first: 60, second: 62, answer: 'higher' }, 'lower').correct, false);
});
test('E2 mood rounds start with comparisons and include broken chords', () => {
  assert.equal(C.makeMoodRound(T.makeRng(1), 0).type, 'compare');
  assert.equal(C.makeMoodRound(T.makeRng(1), 3).type, 'single');
  assert.equal(C.makeMoodRound(T.makeRng(1), 4).style, 'arpeggio');
  const r = { type: 'single', quality: 'minor', answer: 'minor' };
  assert.equal(C.checkMood(r, 'minor').correct, true);
  assert.equal(C.checkMood(r, 'major').correct, false);
});
test('E3 interval options grow and harmonic rounds arrive', () => {
  assert.deepEqual(C.intervalOptionsFor(0), [12, 7]);
  assert.equal(C.intervalOptionsFor(5).length, 5);
  assert.equal(C.makeIntervalEarRound(T.makeRng(4), 5).style, 'harmonic');
  assert.equal(C.checkIntervalEar({ semitones: 7 }, '7').correct, true);
  assert.match(C.checkIntervalEar({ semitones: 7 }, '12').message, /not an octave/);
});
test('E4 difference rounds change exactly one note', () => {
  for (let seed = 1; seed < 60; seed++) {
    const r = C.makeDiffRound(T.makeRng(seed), seed % 4);
    const changed = r.a.map((m, i) => m !== r.b[i]).filter(Boolean).length;
    assert.equal(changed, 1);
    assert.equal(r.b[r.changed] - r.a[r.changed], r.delta);
    assert.ok(r.b.every(m => m >= 55 && m <= 79));
  }
  const r = C.makeDiffRound(T.makeRng(5), 3);
  assert.equal(Math.abs(r.delta), 1);
  const step1 = C.checkDiff(r, String(r.changed + 1));
  assert.equal(step1.next, 'direction');
  const r2 = Object.assign({}, r, { step: 'direction' });
  assert.equal(C.checkDiff(r2, r.delta > 0 ? 'higher' : 'lower').correct, true);
});

// ------------------------------------------------------------ progress
test('stars, unlocks, ranks and achievements', () => {
  const s = S.defaultState();
  assert.equal(P.totalStars(s), 0);
  assert.equal(P.isUnlocked(s, 'R1'), true);
  assert.equal(P.isUnlocked(s, 'R2'), false);
  s.challenges.R1 = { done: true, bonus: [true, false], plays: 1 };
  assert.equal(P.starsFor(s, 'R1'), 2);
  assert.equal(P.isUnlocked(s, 'R2'), true);
  s.challenges.R2 = { done: false, bonus: [true, true], plays: 0 };
  assert.equal(P.starsFor(s, 'R2'), 0, 'bonus stars count only once the challenge is done');
  assert.equal(P.rankFor(0).name, 'Lab Visitor');
  assert.equal(P.rankFor(9).name, 'Lab Intern');
  assert.equal(P.rankFor(10).name, 'Research Assistant');
  assert.equal(P.rankFor(36).name, 'Senior Harmonist');
  assert.equal(P.rankFor(54).name, 'Lab Director', 'players who earned it in 1.1 keep it');
  assert.equal(P.rankFor(71).name, 'Lab Director');
  assert.equal(P.rankFor(72).name, 'Maestro');
  assert.equal(P.MAX_STARS, 72);
  assert.deepEqual(P.newAchievements(s), ['first-spark']);
  s.stats.overflow = true; s.stats.chordsFound = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  assert.ok(P.newAchievements(s).includes('overflow'));
  assert.ok(P.newAchievements(s).includes('chord-explorer'));
  assert.equal(P.nextSuggestion(s).id, 'C1');
  assert.equal(P.isSoundUnlocked(s, P.INSTRUMENTS, 'bell'), false);
});

// ------------------------------------------------------------ storage
test('storage round-trips, rejects garbage and survives broken storage', () => {
  const mem = S.memoryStorage();
  const store = S.createStore(mem);
  const st = store.load();
  assert.equal(store.status(), 'new');
  st.challenges.C1 = { done: true, bonus: [false, true], plays: 2 };
  st.settings.volume = 0.3;
  assert.equal(store.save(st), true);
  const again = S.createStore(mem).load();
  assert.deepEqual(again.challenges.C1, { done: true, bonus: [false, true], plays: 2 });
  assert.equal(again.settings.volume, 0.3);

  mem.setItem(S.KEY, '{not json');
  const s2 = S.createStore(mem); const d = s2.load();
  assert.equal(s2.status(), 'corrupt'); assert.equal(P.totalStars(d), 0);

  const dirty = S.sanitize({ schema: 1, challenges: { R1: { done: 'yes', bonus: 'x' }, ZZ: { done: true } }, settings: { volume: 9, labels: 'no' }, stats: { notesPlayed: -5, chordsFound: [1, 'C major'] }, sandbox: { tempo: 999, meter: '7/8', pattern: { kick: [1] } } });
  assert.equal(dirty.challenges.R1.done, false);
  assert.equal(dirty.challenges.ZZ, undefined);
  assert.equal(dirty.settings.volume, 1);
  assert.equal(dirty.settings.labels, true);
  assert.equal(dirty.stats.notesPlayed, 0);
  assert.deepEqual(dirty.stats.chordsFound, ['C major']);
  assert.equal(dirty.sandbox.tempo, 180);
  assert.equal(dirty.sandbox.meter, '4/4');
  assert.equal(dirty.sandbox.pattern, null);

  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const s3 = S.createStore(throwing);
  assert.equal(s3.isPersistent(), false);
  const st3 = s3.load(); st3.stats.notesPlayed = 5;
  assert.equal(s3.save(st3), true, 'falls back to memory');
  assert.equal(s3.load().stats.notesPlayed, 5);
  assert.equal(S.createStore(null).isPersistent(), false);
});

// ------------------------------------------------------------ v1.0 additions
test('R5 Echo Beats: rounds and comparison feedback', () => {
  const rounds = C.echoRounds(T.makeRng(4));
  assert.equal(rounds.length, 3);
  const target = rounds[0];
  assert.equal(C.compareEcho(target, JSON.parse(JSON.stringify(target))).ok, true);
  const mine = C.emptyPattern(8); mine.kick = target.kick.slice();
  const r = C.compareEcho(target, mine);
  assert.equal(r.ok, false); assert.match(r.message, /^Kick matches\. The snare is missing/);
  assert.deepEqual([r.hint.row, r.hint.on], ['snare', true]);
  const extra = JSON.parse(JSON.stringify(target)); extra.clap[1] = true;
  assert.match(C.compareEcho(target, extra).message, /clap has an extra hit/);
});
test('R6 Tap Along: pools add up and taps are judged fairly', () => {
  C.TAP_POOL.flat().forEach(p => assert.equal(T.measureTotal(p), 8));
  assert.deepEqual(C.onsets(['quarter', 'quarterRest', 'half']).map(o => o.beat), [0, 2]);
  const times = [0, 0.5, 1, 1.5];
  const perfect = C.judgeTaps(times, [0.01, 0.49, 1.02, 1.5]);
  assert.equal(perfect.flawless, true); assert.equal(perfect.pass, true);
  const late = C.judgeTaps(times, [0.12, 0.62, 1.13, 1.9]);
  assert.equal(late.hits, 3); assert.equal(late.pass, true); assert.equal(late.tendency, 'late');
  assert.equal(late.grades[0].grade, 'good');
  const bad = C.judgeTaps(times, [0.3, 1.25]);
  assert.equal(bad.pass, false); assert.equal(bad.extra, 2);
  assert.equal(C.judgeTaps(times, []).hits, 0);
});
test('C5 Scale Stairs: spelling and step feedback', () => {
  assert.deepEqual(C.spellScale(60), ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C']);
  assert.deepEqual(C.spellScale(62), ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯', 'D']);
  assert.deepEqual(C.spellScale(63), ['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D', 'E♭']);
  C.SCALE_ROOTS.forEach(r => assert.ok(r + 12 <= 76, 'fits the phone keyboard'));
  assert.equal(C.checkScaleStep(60, 3, 65).correct, true);
  assert.match(C.checkScaleStep(60, 3, 66).message, /half step \(1 key\) up, to F/);
  assert.match(C.checkScaleStep(62, 2, 64).message, /standing on/);
});
test('C6 Song Builder: diatonic chords, numerals and composing rules', () => {
  assert.equal(C.diatonic(0, 'vi').name, 'A minor');
  assert.equal(C.diatonic(7, 'IV').name, 'C major');
  assert.deepEqual(C.diatonic(5, 'IV').spelled, ['B♭', 'D', 'F']);
  assert.equal(C.numeralOf(0, T.identify([62, 65, 69])), 'ii');
  assert.equal(C.numeralOf(0, T.identify([62, 66, 69])), null);
  assert.equal(C.checkSongChord(7, 'V', [62, 66, 69]).correct, true);
  assert.equal(C.checkCompose(0, 0, [67, 71, 74]).accepted, false, 'must start on I');
  assert.match(C.checkCompose(0, 1, [62, 66, 69]).message, /not one of the six chords in C major/);
  assert.equal(C.checkCompose(0, 1, [69, 72, 76]).num, 'vi');
  assert.equal(C.checkCompose(0, 3, [65, 69, 72]).accepted, false, 'must end on I');
});
test('E5 Rhythm Match: three distinct cards that each fill a measure', () => {
  for (let seed = 1; seed < 150; seed++) {
    const r = C.makeRhythmMatchRound(T.makeRng(seed), seed % 6);
    assert.equal(r.cards.length, 3);
    assert.equal(new Set(r.cards.map(c => c.join())).size, 3);
    r.cards.forEach(c => assert.equal(T.measureTotal(c), 4));
    assert.ok(r.tempo >= 80 && r.tempo <= 120);
  }
  const r = C.makeRhythmMatchRound(T.makeRng(2), 4);
  assert.equal(r.tempo, 120);
  assert.equal(C.checkRhythmMatch(r, r.answer).correct, true);
});
test('E6 Home Base: early rounds ask home or away, later ones name the chord', () => {
  const a = C.makeHomeRound(T.makeRng(1), 0);
  assert.equal(a.type, 'finished'); assert.equal(a.answer, a.ending === 'I' ? 'home' : 'away');
  const b = C.makeHomeRound(T.makeRng(1), 4);
  assert.equal(b.type, 'which'); assert.equal(b.chords.length, 4); assert.equal(b.chords[0], 'I');
  assert.match(C.checkHome({ ending: 'vi', answer: 'vi' }, 'vi').message, /deceptive cadence/);
  assert.equal(C.checkHome({ ending: 'V', answer: 'away' }, 'home').correct, false);
});
test('daily streaks: same day, next day and gaps', () => {
  let d = { lastDate: '', streak: 0, bestScore: 0, lastScore: 0 };
  d = P.applyDaily(d, '2026-12-31', 3); assert.equal(d.streak, 1);
  d = P.applyDaily(d, '2026-12-31', 5); assert.equal(d.streak, 1, 'same day does not grow the streak'); assert.equal(d.bestScore, 5);
  d = P.applyDaily(d, '2027-01-01', 2); assert.equal(d.streak, 2, 'next day across a year boundary'); assert.equal(d.bestScore, 5);
  d = P.applyDaily(d, '2027-01-04', 6); assert.equal(d.streak, 1, 'a gap resets'); assert.equal(d.bestScore, 6);
  assert.equal(P.dateKey(new Date(2026, 2, 7)), '2026-03-07');
  assert.notEqual(P.daySeed('2026-03-07'), P.daySeed('2026-03-08'));
  const s = S.defaultState(); s.daily.streak = 3; s.daily.bestScore = 6; s.stats.flawless = true; s.stats.composed = true;
  ['daily-3', 'daily-perfect', 'flawless', 'composer'].forEach(id => assert.ok(P.newAchievements(s).includes(id), id));
});

test('tap timing offset: old saves get a safe default, values are clamped, offsets reported', () => {
  const old = S.sanitize({ schema: 1, settings: { volume: 0.5 } });
  assert.equal(old.settings.tapOffset, 0, 'saves from before the setting load with 0');
  assert.equal(old.settings.volume, 0.5, 'other settings untouched');
  assert.equal(S.sanitize({ schema: 1, settings: { tapOffset: 5 } }).settings.tapOffset, 0.2);
  assert.equal(S.sanitize({ schema: 1, settings: { tapOffset: 'x' } }).settings.tapOffset, 0);
  const r = C.judgeTaps([0, 0.5, 1, 1.5], [0.08, 0.58, 1.08, 1.58]);
  assert.ok(Math.abs(r.avgOffset - 0.08) < 1e-9);
  assert.equal(r.tendency, 'late');
});

test('Interval Detective brings back intervals the player missed more often', () => {
  const rng = T.makeRng(11); const counts = { 12: 0, 7: 0, 4: 0 };
  for (let i = 0; i < 3000; i++) counts[C.weightedInterval(rng, [12, 7, 4], { 4: 3 })]++;
  assert.ok(counts[4] > counts[12] * 4, 'missed interval about 7x as likely (' + JSON.stringify(counts) + ')');
  const even = { 12: 0, 7: 0 }; const r2 = T.makeRng(5);
  for (let i = 0; i < 2000; i++) even[C.weightedInterval(r2, [12, 7], {})]++;
  assert.ok(Math.abs(even[12] - even[7]) < 200, 'no misses means an even mix');
  assert.ok(C.makeIntervalEarRound(T.makeRng(3), 4, { 3: 2 }).options.includes(3));
});

test('backups: round trip, raw saves, and every kind of bad input is rejected without a state', () => {
  const st = S.defaultState();
  st.challenges.R1 = { done: true, bonus: [true, false], plays: 3 };
  st.achievements['first-spark'] = 123; st.settings.volume = 0.4; st.daily = { lastDate: '2026-11-14', streak: 2, bestScore: 5, lastScore: 5 };
  const text = S.exportBackup(st, new Date('2026-11-15T10:00:00Z'));
  const back = S.parseBackup(text);
  assert.equal(back.ok, true);
  assert.equal(back.exportedAt, '2026-11-15T10:00:00.000Z');
  assert.deepEqual(back.state.challenges.R1, st.challenges.R1);
  assert.equal(back.state.settings.volume, 0.4);
  assert.deepEqual(back.state.daily, st.daily);
  assert.equal(S.parseBackup(JSON.stringify(st)).ok, true, 'a raw save is accepted too');
  const bad = [
    ['', /Nothing to restore/], ['{not json', /could not be read/], ['[1,2]', /not a Theory Lab backup/],
    [JSON.stringify({ kind: 'other-app', schema: 1, data: st }), /different app/],
    [JSON.stringify({ kind: S.BACKUP_KIND, schema: 99, data: st }), /newer version/],
    [JSON.stringify({ kind: S.BACKUP_KIND, schema: 1 }), /no progress/],
    [JSON.stringify({ kind: S.BACKUP_KIND, schema: 'x', data: st }), /no version/],
    [JSON.stringify({ schema: 1, settings: {} }), /no challenge progress/],
    ['x'.repeat(200001), /too large/]
  ];
  bad.forEach(([t, re]) => { const r = S.parseBackup(t); assert.equal(r.ok, false, t.slice(0, 30)); assert.match(r.error, re); assert.equal(r.state, undefined); });
  const dirty = S.parseBackup(JSON.stringify({ kind: S.BACKUP_KIND, schema: 1, data: { schema: 1, challenges: { R1: { done: 'yes' } }, settings: { volume: 7 } } }));
  assert.equal(dirty.ok, true); assert.equal(dirty.state.challenges.R1.done, false); assert.equal(dirty.state.settings.volume, 1);
});
test('safety copy: kept before a restore or reset, readable afterwards', () => {
  const mem = S.memoryStorage(); const store = S.createStore(mem);
  assert.equal(store.kept(), null);
  const st = S.defaultState(); st.challenges.C1 = { done: true, bonus: [false, false], plays: 1 };
  assert.equal(store.keep(st), true);
  assert.equal(store.kept().state.challenges.C1.done, true);
  store.dropKept(); assert.equal(store.kept(), null);
});
test('a save from a newer game version is never overwritten, reset or replaced', () => {
  const mem = S.memoryStorage(); const future = JSON.stringify({ schema: S.SCHEMA + 1, challenges: { X9: { done: true } } });
  mem.setItem(S.KEY, future);
  const store = S.createStore(mem); const st = store.load();
  assert.equal(store.status(), 'future'); assert.equal(P.totalStars(st), 0);
  st.challenges.C1 = { done: true, bonus: [false, false], plays: 1 };
  assert.equal(store.save(st), false);
  assert.equal(store.replace(S.defaultState(), st), false);
  assert.equal(store.keep(st), false);
  store.reset();
  assert.equal(mem.getItem(S.KEY), future, 'newer save left untouched');
  assert.equal(store.newerSaveText(), future, 'newer save can still be exported');
  const wrapped = S.parseBackup(JSON.stringify({ kind: S.BACKUP_KIND, schema: S.SCHEMA, data: { schema: S.SCHEMA + 1, challenges: {} } }));
  assert.equal(wrapped.ok, false); assert.match(wrapped.error, /newer version/);
});
test('after a restore or reset in one tab, an older tab cannot write its stale progress back', () => {
  const mem = S.memoryStorage();
  const a = S.createStore(mem); const stA = a.load();
  stA.challenges.C1 = { done: true, bonus: [true, false], plays: 1 };
  assert.equal(a.save(stA), true);
  const b = S.createStore(mem); const stB = b.load(); // second tab, same generation
  assert.equal(b.wasReplaced(), false);
  assert.equal(a.replace(S.defaultState(), stA), true, 'tab A resets');
  assert.equal(a.kept().state.challenges.C1.done, true, 'safety copy keeps the replaced progress');
  stB.challenges.C2 = { done: true, bonus: [false, false], plays: 1 };
  assert.equal(b.wasReplaced(), true);
  assert.equal(b.peek(), null, 'stale tab sees nothing to merge');
  assert.equal(b.save(stB), false, 'stale tab is refused');
  assert.equal(b.replace(stB, stB), false);
  b.reset();
  const now = S.createStore(mem).load();
  assert.equal(P.doneCount(now), 0, 'the reset stands');
  assert.equal(a.save(now), true, 'the tab that reset keeps saving');
  const c = S.createStore(mem); const stC = c.load(); stC.challenges.R1 = { done: true, bonus: [false, false], plays: 1 };
  assert.equal(c.save(stC), true, 'a freshly loaded tab saves normally');
});

// ------------------------------------------------------------ v1.2 Melody Lab
test('M1 Staff Spotter and staff placement words', () => {
  assert.equal(C.staffPlace(60), 'on the short ledger line below the staff');
  assert.equal(C.staffPlace(64), 'on the first line from the bottom');
  assert.equal(C.staffPlace(65), 'in the first space from the bottom');
  assert.equal(C.staffPlace(77), 'on the fifth line from the bottom');
  for (let seed = 1; seed < 40; seed++) {
    const t = C.staffTargets(T.makeRng(seed), 72);
    assert.equal(new Set(t).size, 6);
    t.forEach(m => { assert.ok(m >= 60 && m <= 72); assert.equal(T.isBlack(m), false); });
  }
  assert.equal(C.checkStaffRead(67, 67).correct, true);
  assert.match(C.checkStaffRead(67, 55).message, /wrong octave.*higher/);
  assert.match(C.checkStaffRead(67, 66).message, /black key/);
  assert.match(C.checkStaffRead(67, 64).message, /2 letters higher/);
});
test('M2 Steps and Leaps: three melodies with 0, 1 and 2 leaps in range', () => {
  for (let seed = 1; seed < 80; seed++) {
    const mels = C.melodyRounds(T.makeRng(seed), 76);
    assert.equal(mels.length, 3);
    mels.forEach((mel, leaps) => {
      assert.equal(mel.length, 5);
      mel.forEach(m => assert.ok(m >= 60 && m <= 76 && !T.isBlack(m)));
      assert.equal(C.melodyShape(mel).leaps, leaps, 'seed ' + seed);
    });
  }
  assert.equal(C.moveName(64, 65), 'step up');
  assert.equal(C.moveName(67, 60), 'leap down (a 5th)');
  assert.equal(C.moveName(64, 64), 'repeat');
  assert.match(C.checkMelodyNote([64, 67], 1, 65).message, /leap up \(a 3rd\) from E/);
});
test('M3 Minor Moods: natural minor scales are spelled and fit the phone keyboard', () => {
  assert.deepEqual(C.spellScale(64, 'minor'), ['E', 'F♯', 'G', 'A', 'B', 'C', 'D', 'E']);
  assert.deepEqual(C.spellScale(60, 'minor'), ['C', 'D', 'E♭', 'F', 'G', 'A♭', 'B♭', 'C']);
  C.SCALE_TYPES.minor.roots.forEach(r => assert.ok(r + 12 <= 76));
  assert.equal(C.checkScaleStep(62, 2, 65, 'minor').correct, true, 'D minor: half step E to F');
  assert.equal(C.checkScaleStep(62, 2, 66, 'minor').correct, false);
  assert.deepEqual(C.spellScale(62), ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯', 'D'], 'major unchanged');
});
test('M4 Key Signatures: accidentals, notes and home rules', () => {
  assert.deepEqual(C.sigAccidentals(C.KEY_SIGS.A).map(a => a.name), ['F♯', 'C♯', 'G♯']);
  assert.deepEqual(C.sigAccidentals(C.KEY_SIGS.Eb).map(a => a.name), ['B♭', 'E♭', 'A♭']);
  const rounds = C.keySigRounds(T.makeRng(3));
  assert.deepEqual(rounds.map(r => r.count), [1, 2, 1, 3]);
  assert.equal(C.checkSigNote(C.KEY_SIGS.G, [], 66).status, 'found');
  assert.equal(C.checkSigNote(C.KEY_SIGS.G, [6], 78).status, 'repeat');
  assert.match(C.checkSigNote(C.KEY_SIGS.G, [], 65).message, /plain F.*F♯/);
  assert.equal(C.checkKeyHome(C.KEY_SIGS.D, 74).correct, true);
  assert.match(C.checkKeyHome(C.KEY_SIGS.Bb, 63).message, /next-to-last flat \(B♭\)/);
  assert.match(C.checkKeyHome(C.KEY_SIGS.F, 60).message, /For major keys, one flat means F major/);
  // 1.2.9: a right answer never says that the signature alone gives the key
  Object.values(C.KEY_SIGS).filter(k => k.count > 0).forEach(k => {
    const r = C.checkKeyHome(k, 60 + k.pc);
    assert.equal(r.correct, true); assert.match(r.message, /^Yes! The major key with \d (sharp|flat)s? is .+ major\./);
  });
  assert.equal(C.checkKeyHome(C.KEY_SIGS.F, 62).correct, false, 'D is the relative minor, and the task asks for the major key');
});
test('M5 Finish the Tune: four keys, tunes stop before home, feedback by degree', () => {
  const rounds = C.tuneRounds(T.makeRng(9));
  assert.deepEqual(rounds.map(r => r.key).sort(), ['C', 'D', 'F', 'G']);
  rounds.forEach(r => {
    assert.equal(r.notes.length, 7);
    r.notes.concat([r.home]).forEach(m => assert.ok(m >= 60 && m <= 76, r.key + ' ' + m));
    assert.notEqual(T.mod12(r.notes[6]), r.tonicPc, 'the last heard note is not home');
    assert.equal(T.mod12(r.home), r.tonicPc);
  });
  const g = { key: 'G', tonicPc: 7, notes: [67, 69, 71, 67, 74, 72, 69], home: 67 };
  assert.equal(C.checkFinish(g, 67).correct, true); assert.equal(C.checkFinish(g, 67).byStep, true);
  assert.match(C.checkFinish(g, 74).message, /5th.*home chord.*comma/);
  assert.match(C.checkFinish(g, 71).message, /3rd.*home chord/);
  assert.match(C.checkKeyHome(C.KEY_SIGS.A, 64).message, /G♯\) is the leading tone/);
  assert.match(C.checkFinish(g, 66).message, /leading tone/);
  assert.match(C.checkFinish(g, 65).message, /outside G major/);
});
test('M5 Finish the Tune: every round plays its key\'s home chord before the tune', () => {
  const seen = new Set();
  for (let seed = 1; seed < 60; seed++) {
    C.tuneRounds(T.makeRng(seed)).forEach(t => {
      seen.add(t.key + ':' + t.notes.join());
      const plan = C.tunePlan(t);
      const chord = plan[0];
      assert.equal(chord.type, 'chord', t.key + ': the chord comes first');
      assert.equal(plan.filter(e => e.type === 'chord').length, 1, 'one chord per round');
      assert.deepEqual(chord.midis.map(m => T.mod12(m - t.tonicPc)), [0, 4, 7], t.key + ': chord is the major triad on the tonic');
      assert.equal(T.identify(chord.midis).name, t.key + ' major', 'chord named for the key');
      assert.ok(Math.max(...chord.midis) < Math.min(...t.notes), t.key + ': chord sits below the tune');
      const notes = plan.slice(1);
      assert.deepEqual(notes.map(e => e.midi), t.notes, 'the whole tune follows, in order');
      notes.forEach((e, i) => {
        assert.equal(e.type, 'note');
        assert.ok(e.time >= chord.time + 0.9, 'notes start after the chord has rung');
        if (i) assert.ok(e.time > notes[i - 1].time, 'notes are in time order');
      });
    });
  }
  assert.equal(seen.size, 8, 'all four keys and both melodies of each were covered');
});
test('M6 Melody Maker: chord tones on the beat, passing notes between, end on the tonic', () => {
  const nums = ['I', 'IV', 'V', 'I'];
  assert.equal(C.checkComposeNote(0, nums, 0, 64).accepted, true);
  assert.equal(C.checkComposeNote(0, nums, 0, 62).accepted, false, 'D clashes with C major on the beat');
  const passing = C.checkComposeNote(0, nums, 1, 62);
  assert.equal(passing.accepted, true); assert.equal(passing.chordTone, false);
  assert.equal(C.checkComposeNote(0, nums, 3, 61).accepted, false, 'outside the key');
  assert.equal(C.checkComposeNote(0, nums, 7, 67).accepted, false, 'last note must be C');
  assert.equal(C.checkComposeNote(0, nums, 7, 72).accepted, true);
  assert.equal(C.checkComposeNote(0, nums, 4, 71).accepted, true, 'B is in G major (V)');
  // A passing note steps between chord notes in one direction; other non-chord notes do not count.
  assert.deepEqual(C.passingNotes(0, ['I', 'vi', 'V', 'I'], [60, 62, 64]), [1], 'C D E: D passes from C to E');
  assert.deepEqual(C.passingNotes(0, ['I', 'vi', 'V', 'I'], [64, 62, 60]), [1], 'E D C going down');
  assert.deepEqual(C.passingNotes(0, nums, [64, 65, 69]), [], 'F left by a leap is not a passing note');
  assert.deepEqual(C.passingNotes(0, nums, [64, 65, 64]), [], 'E F E turns back (a neighbor note)');
  assert.deepEqual(C.passingNotes(0, nums, [64, 67, 69]), [], 'G is a chord tone of C');
  assert.deepEqual(C.passingNotes(0, ['I', 'vi', 'V', 'I'], [60, 62]), [], 'not judged until the next note');
  assert.match(C.checkComposeNote(0, nums, 1, 62).message, /becomes a passing note/);
  // Replays in G major: F♯ belongs, plain F does not, home is G.
  assert.match(C.checkComposeNote(7, nums, 3, 65).message, /outside G major\. Stay on the notes of the G major scale\.$/);
  assert.match(C.checkComposeNote(0, nums, 3, 61).message, /the white keys\.$/);
  assert.equal(C.checkComposeNote(7, nums, 3, 66).accepted, true, 'F♯ between beats in G');
  assert.equal(C.checkComposeNote(7, nums, 7, 72).accepted, false, 'G major ends on G');
  assert.equal(C.checkComposeNote(7, nums, 7, 67).accepted, true);
  assert.deepEqual(C.passingNotes(7, ['I', 'vi', 'V', 'I'], [67, 69, 71]), [1], 'G A B over G then E minor');
});
test('Daily staff puzzle and the songwriter save field', () => {
  for (let seed = 1; seed < 30; seed++) {
    const r = C.makeStaffRound(T.makeRng(seed));
    assert.equal(r.options.length, 4); assert.ok(r.options.includes(r.answer));
    assert.equal(new Set(r.options).size, 4);
  }
  const r = C.makeStaffRound(T.makeRng(2));
  assert.equal(C.checkStaffName(r, r.answer).correct, true);
  assert.equal(S.defaultState().stats.songwriter, false);
  assert.equal(S.sanitize({ schema: 1, stats: {} }).stats.songwriter, false, 'old saves get the default');
  const a = S.defaultState(); const b = S.defaultState(); a.stats.songwriter = true;
  assert.equal(S.mergeStates(a, b).stats.songwriter, true);
  const s = S.defaultState(); s.stats.songwriter = true;
  assert.ok(P.newAchievements(s).includes('songwriter'));
});

test('merging two tabs: progress only grows, the newer settings win, identity is kept in place', () => {
  const a = S.defaultState(); const b = S.defaultState();
  a.challenges.R1 = { done: true, bonus: [true, false], plays: 2 };
  b.challenges.R1 = { done: false, bonus: [false, true], plays: 5 };
  b.challenges.C1 = { done: true, bonus: [false, false], plays: 1 };
  a.achievements['first-spark'] = 100; b.achievements['first-spark'] = 50; b.achievements.overflow = 70;
  a.stats.notesPlayed = 40; b.stats.notesPlayed = 10; a.stats.chordsFound = ['C major']; b.stats.chordsFound = ['A minor']; a.stats.flawless = true;
  a.daily = { lastDate: '2026-11-15', streak: 3, bestScore: 4, lastScore: 4 }; b.daily = { lastDate: '2026-11-14', streak: 2, bestScore: 6, lastScore: 6 };
  a.settings.volume = 0.2; b.settings.volume = 0.9;
  const m = S.mergeStates(a, b);
  assert.deepEqual(m.challenges.R1, { done: true, bonus: [true, true], plays: 5 });
  assert.equal(m.challenges.C1.done, true);
  assert.deepEqual(m.achievements, { 'first-spark': 50, overflow: 70 });
  assert.equal(m.stats.notesPlayed, 40); assert.equal(m.stats.flawless, true);
  assert.deepEqual(m.stats.chordsFound.sort(), ['A minor', 'C major']);
  assert.deepEqual(m.daily, { lastDate: '2026-11-15', streak: 3, bestScore: 6, lastScore: 4 });
  assert.equal(m.settings.volume, 0.9, 'settings come from the newer copy');
  const live = S.defaultState(); const sb = live.sandbox; const st = live.settings;
  S.mergeInto(live, a);
  assert.equal(live.sandbox, sb); assert.equal(live.settings, st); assert.equal(live.challenges.R1.done, true);
});

test('unreadable progress is preserved before a save or restore can replace it', () => {
  const mem = S.memoryStorage();
  const first='{"schema":1,"challenges":{"C1":';
  const second='{"schema":1,"achievements":';
  mem.setItem(S.KEY,first);
  const a=S.createStore(mem),state=a.load();
  assert.equal(a.status(),'corrupt');
  assert.deepEqual(a.unreadableCopies(),[first]);
  state.settings.volume=.42;
  assert.equal(a.save(state),true);
  assert.equal(JSON.parse(mem.getItem(S.KEY)).settings.volume,.42);
  assert.deepEqual(a.unreadableCopies(),[first]);
  mem.setItem(S.KEY,second);
  const b=S.createStore(mem),before=b.load();
  const restored=S.defaultState();restored.settings.bigText=true;
  assert.equal(b.replace(restored,before),true);
  const c=S.createStore(mem);
  assert.equal(c.load().settings.bigText,true);
  assert.deepEqual(c.unreadableCopies(),[first,second]);
});

test('failed recovery copy blocks save, restore and reset without changing original text', () => {
  const mem=S.memoryStorage(),raw='{"schema":1,"challenges":';
  mem.setItem(S.KEY,raw);
  const wrap={getItem:k=>mem.getItem(k),removeItem:k=>mem.removeItem(k),setItem(k,v){if(k===S.KEY+'.unreadable')throw Error('simulated quota');mem.setItem(k,v)}};
  const store=S.createStore(wrap),state=store.load();
  state.settings.volume=.3;
  assert.equal(store.save(state),false);
  assert.equal(store.recoveryBlocked(),true);
  assert.equal(store.replace(S.defaultState(),state),false);
  store.reset();
  assert.equal(mem.getItem(S.KEY),raw);
  assert.deepEqual(store.unreadableCopies(),[raw]);
  assert.equal(mem.getItem(S.KEY+'.previous'),null);
});

test('a direct reset establishes a new generation that stale tabs cannot overwrite', () => {
  const mem=S.memoryStorage(),a=S.createStore(mem),stA=a.load();
  stA.challenges.C1={done:true,bonus:[false,false],plays:1};
  assert.equal(a.save(stA),true);
  const b=S.createStore(mem),stB=b.load();
  a.reset();
  assert.equal(b.wasReplaced(),true);
  assert.equal(b.save(stB),false);
  assert.equal(P.doneCount(S.createStore(mem).load()),0);
  assert.equal(a.kept().state.challenges.C1.done,true);
});

test('malformed recovery history is left intact and never overwritten, and does not block saving', () => {
  const mem=S.memoryStorage(),raw='{incomplete primary',history='{incomplete history';
  mem.setItem(S.KEY,raw);mem.setItem(S.KEY+'.unreadable',history);
  const store=S.createStore(mem),state=store.load();
  assert.deepEqual(store.unreadableCopies(),[history,raw]);
  assert.equal(store.save(state),true);
  assert.equal(mem.getItem(S.KEY+'.unreadable'),history);
  assert.deepEqual(store.unreadableCopies(),[history,raw]);
  assert.deepEqual(S.createStore(mem).unreadableCopies(),[history,raw]);
});

// ---------------------------------------------------------------- storage that fails, then recovers
(function () {
  const St = require('../../js/storage.js');
  function flaky() {
    const m = St.memoryStorage(); const o = { full: false, m, getItem: m.getItem, removeItem: m.removeItem, setItem(k, v) { if (o.full && k.indexOf('probe') < 0) throw new Error('QuotaExceededError'); m.setItem(k, v); } };
    return o;
  }
  const done = () => ({ done: true, bonus: [false, false], plays: 1 });
  const readMain = (f) => JSON.parse(f.m.getItem(St.KEY));
  test('progress made while storage is full reaches storage as soon as there is room', () => {
    const f = flaky(); const s = St.createStore(f); const st = s.load();
    st.challenges.C1 = done(); assert.equal(s.save(st), true);
    f.full = true; st.challenges.C2 = done();
    assert.equal(s.save(st), false); assert.equal(s.onlyInThisTab(), true); assert.equal(s.isPersistent(), false);
    s.save(st); assert.equal(s.onlyInThisTab(), true, 'still full');
    // Another tab finished C3 while this one was cut off.
    const other = readMain(f); other.challenges.C3 = done(); f.m.setItem(St.KEY, JSON.stringify(other));
    f.full = false; assert.equal(s.save(st), true); assert.equal(s.onlyInThisTab(), false); assert.equal(s.isPersistent(), true);
    assert.deepEqual(Object.keys(readMain(f).challenges).sort(), ['C1', 'C2', 'C3']);
  });
  test('a cut-off tab never writes over a reset or a newer version', () => {
    for (const change of [(f) => { const t = St.createStore(f.m); t.replace(St.defaultState(), t.load()); }, (f) => f.m.setItem(St.KEY, '{"schema":9,"x":1}')]) {
      const f = flaky(); const s = St.createStore(f); const st = s.load(); st.challenges.C1 = done(); s.save(st);
      f.full = true; st.challenges.C2 = done(); s.save(st); change(f); f.full = false;
      const before = f.m.getItem(St.KEY); s.save(st);
      assert.equal(f.m.getItem(St.KEY), before); assert.equal(s.onlyInThisTab(), true);
    }
  });
  test('a restore made while storage is full is written whole, with its undo copy', () => {
    const f = flaky(); const s = St.createStore(f); const st = s.load(); st.challenges.C1 = done(); s.save(st);
    f.full = true; s.save(st);
    const next = St.defaultState(); next.challenges.C5 = done(); assert.equal(s.replace(next, st), true);
    f.full = false; assert.equal(s.save(next), true);
    assert.deepEqual(Object.keys(readMain(f).challenges), ['C5']);
    assert.deepEqual(Object.keys(s.kept().state.challenges), ['C1']);
  });
  test('unreadable progress is still set aside before a recovered save replaces it', () => {
    const f = flaky(); const s = St.createStore(f); const st = s.load(); s.save(st); f.full = true; st.challenges.C1 = done(); s.save(st);
    f.m.setItem(St.KEY, '{broken'); f.full = false; assert.equal(s.save(st), true);
    assert.deepEqual(s.unreadableCopies(), ['{broken']); assert.deepEqual(Object.keys(readMain(f).challenges), ['C1']);
  });
})();

test('low-level reset signals a silent refusal of undo or primary', () => {
  for (const blocked of [S.KEY+'.previous',S.KEY]) {
    const m=S.memoryStorage(),old=S.defaultState(); old.settings.volume=.23;
    m.setItem(S.KEY,JSON.stringify(old));
    const store=S.createStore({...m,setItem(k,v){ if(k!==blocked)m.setItem(k,v); }});
    store.load();
    assert.equal(store.reset(),null);
    assert.equal(m.getItem(S.KEY), JSON.stringify(old));
    assert.equal(m.getItem(S.KEY+'.previous'),null);
  }
});
