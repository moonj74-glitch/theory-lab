/* Theory Lab — headless checks for the pure modules (theory, challenges, progress, storage).
 * Run with plain Node, no installs:  node tests/unit/december14.test.js
 * Also scans index.html and js/ for anything the page's Content-Security-Policy would block. */
'use strict';
var path = require('path');
var fs = require('fs');
var ROOT = path.join(__dirname, '..', '..');
var T = require(path.join(ROOT, 'js/theory.js'));
var C = require(path.join(ROOT, 'js/challenges.js'));
var P = require(path.join(ROOT, 'js/progress.js'));
var S = require(path.join(ROOT, 'js/storage.js'));

var passed = 0; var failed = 0;
function ok(cond, name) { if (cond) passed++; else { failed++; console.log('FAIL ' + name); } }
function eq(a, b, name) { ok(JSON.stringify(a) === JSON.stringify(b), name + ' (got ' + JSON.stringify(a) + ')'); }

// ---- spelling: triads, scales and key signatures
eq(T.spellTriad(2, 'major'), ['D', 'F♯', 'A'], 'D major triad');
eq(T.spellTriad(3, 'major'), ['E♭', 'G', 'B♭'], 'E-flat major triad');
eq(T.spellTriad(9, 'minor'), ['A', 'C', 'E'], 'A minor triad');
eq(T.spellTriad(11, 'diminished'), ['B', 'D', 'F'], 'B diminished triad');
eq(T.spellTriad(0, 'augmented'), ['C', 'E', 'G♯'], 'C augmented triad');
eq(T.identify([64, 67, 72]).name, 'C major', 'first inversion still names C major');
eq(T.identify([57, 60, 64]).name, 'A minor', 'A minor identified');
eq(C.spellScale(62), ['D', 'E', 'F♯', 'G', 'A', 'B', 'C♯', 'D'], 'D major scale');
eq(C.spellScale(63), ['E♭', 'F', 'G', 'A♭', 'B♭', 'C', 'D', 'E♭'], 'E-flat major scale');
eq(C.spellScale(64, 'minor'), ['E', 'F♯', 'G', 'A', 'B', 'C', 'D', 'E'], 'E natural minor scale');
eq(C.sigAccidentals(C.KEY_SIGS.A).map(function (a) { return a.name; }), ['F♯', 'C♯', 'G♯'], 'A major sharps in order');
eq(C.sigAccidentals(C.KEY_SIGS.Eb).map(function (a) { return a.name; }), ['B♭', 'E♭', 'A♭'], 'E-flat major flats in order');
Object.keys(C.KEY_SIGS).forEach(function (k) {
  var sig = C.KEY_SIGS[k];
  ok(C.checkKeyHome(sig, 60 + sig.pc).correct, 'home note of ' + k + ' is accepted');
  ok(!C.checkKeyHome(sig, 61 + sig.pc).correct, 'a half step above home is rejected for ' + k);
});

// ---- rhythm: measure maths and generated Tap Along rounds
eq(T.measureTotal(['quarter', 'half', 'eighth']), 3.5, 'measure total');
eq(T.measureStatus(['quarter', 'half', 'quarter'], '4/4').state, 'full', '4/4 measure full');
eq(T.gridSteps('3/4'), 6, '3/4 grid has 6 eighth steps');
eq(T.beatsWord(0.5), '½ beat', 'half-beat wording');
eq(C.onsets(['quarter', 'quarterRest', 'half']), [{ beat: 0, index: 0 }, { beat: 2, index: 2 }], 'onsets skip rests');
for (var seed = 1; seed <= 40; seed++) {
  C.tapRounds(T.makeRng(seed)).forEach(function (round, i) {
    ok(T.measureTotal(round) === 8, 'seed ' + seed + ' Tap Along round ' + (i + 1) + ' fills two 4/4 measures');
  });
}
var perfect = C.judgeTaps([0, 1, 2], [0.01, 1.0, 2.02]);
ok(perfect.pass && perfect.flawless, 'on-time taps are flawless');
ok(!C.judgeTaps([0, 1, 2, 3], [0.5]).pass, 'one stray tap fails');

// ---- progress: Continue suggestion
var st = S.defaultState();
eq(P.nextSuggestion(st).id, C.byLab(P.LAB_IDS[0])[0].id, 'new player starts in the first lab');
st.challenges[C.byLab('chord')[0].id] = { done: true, bonus: [false, false], plays: 1 };
eq(P.nextSuggestion(st, 'chord').id, C.byLab('chord')[1].id, 'Continue stays in the lab just played');
ok(P.nextSuggestion(st).lab !== 'chord' || P.LAB_IDS[0] === 'chord', 'without a lab, Continue still rotates');
C.byLab('melody').forEach(function (c) { st.challenges[c.id] = { done: true, bonus: [false, false], plays: 1 }; });
ok(P.nextSuggestion(st, 'melody') && P.nextSuggestion(st, 'melody').lab !== 'melody', 'a finished lab falls back to rotation');
eq(P.nextSuggestion(st, 'nonsense'), P.nextSuggestion(st), 'an unknown lab is ignored');

// ---- storage: sanitize, merge and the store
var dirty = S.sanitize({ challenges: { R1: { done: 'yes', bonus: [true, 1], plays: -3 }, ZZ: { done: true } }, settings: { volume: 9, visual: 'on' }, sandbox: { tempo: 999, kit: 'bogus' }, daily: { lastDate: 'x' } });
ok(dirty.challenges.R1.done === false && dirty.challenges.R1.bonus[0] === true && dirty.challenges.R1.bonus[1] === false && dirty.challenges.R1.plays === 0, 'sanitize cleans a challenge record');
ok(!dirty.challenges.ZZ, 'sanitize drops unknown challenges');
ok(dirty.settings.volume === 1 && dirty.settings.visual === false && dirty.sandbox.tempo === 180 && dirty.sandbox.kit === 'lab' && dirty.daily.lastDate === '', 'sanitize clamps settings, Sandbox and daily');
var a = S.defaultState(); var b = S.defaultState();
a.challenges.R1 = { done: true, bonus: [true, false], plays: 2 }; a.achievements['first-spark'] = 100; a.stats.chordsFound = ['C major'];
b.challenges.R1 = { done: false, bonus: [false, true], plays: 5 }; b.achievements['first-spark'] = 50; b.settings.volume = 0.3;
var m = S.mergeStates(a, b);
eq(m.challenges.R1, { done: true, bonus: [true, true], plays: 5 }, 'merge unites a challenge');
ok(m.achievements['first-spark'] === 50 && m.stats.chordsFound[0] === 'C major' && m.settings.volume === 0.3, 'merge keeps earliest achievement, found chords and newer settings');

function fakeStorage(init) {
  var data = Object.assign({}, init || {});
  return { getItem: function (k) { return k in data ? data[k] : null; }, setItem: function (k, v) { data[k] = String(v); }, removeItem: function (k) { delete data[k]; }, data: data };
}
var mem = fakeStorage();
var store = S.createStore(mem);
var s1 = store.load(); ok(store.status() === 'new', 'empty storage loads as new');
s1.challenges.R1 = { done: true, bonus: [false, false], plays: 1 };
ok(store.save(s1) !== false, 'save succeeds');
var store2 = S.createStore(mem); var s2 = store2.load();
ok(store2.status() === 'loaded' && s2.challenges.R1.done, 'saved progress loads back');
var bad = fakeStorage({ 'theoryLab.save.v1': '{not json' });
var store3 = S.createStore(bad); var s3 = store3.load(); var unread = store3.status() === 'corrupt';
store3.save(s3); // the first save after it sets the unreadable text aside, exactly, before writing
ok(unread && store3.unreadableCopies().indexOf('{not json') >= 0 && Object.keys(bad.data).some(function (k) { return k !== S.KEY && bad.data[k].indexOf('{not json') >= 0; }), 'an unreadable save is kept as a copy');
var back = S.parseBackup(S.exportBackup(s2));
ok(back.ok && back.state.challenges.R1.done, 'backup round-trips');
ok(!S.parseBackup('{"kind":"other","data":{}}').ok, 'a foreign backup is refused');
ok(/^\d+\.\d+\.\d+$/.test(S.GAME_VERSION), 'GAME_VERSION looks like x.y.z');

// ---- Content-Security-Policy: nothing in the page needs inline script or inline style
var html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(/http-equiv="Content-Security-Policy"/.test(html), 'index.html sets a CSP');
ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'no inline <script> in index.html');
ok(!/\sstyle="/i.test(html) && !/<style/i.test(html), 'no inline style in index.html');
ok(!/\son[a-z]+="/i.test(html), 'no inline event handlers in index.html');
fs.readdirSync(path.join(ROOT, 'js')).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
  var src = fs.readFileSync(path.join(ROOT, 'js', f), 'utf8');
  ok(!/style=\\?["']|<style|setAttribute\(\s*'style'|cssText/.test(src), f + ': no inline style markup (CSSOM .style writes are fine)');
  ok(!/\beval\(|new Function\(|\son[a-z]+=\\?["']/.test(src), f + ': no eval or inline handlers');
  ok(!/https?:\/\/(?!www\.w3\.org\/)/.test(src), f + ': no outside URLs');
});

// The one-file build: its own security rule lets what is inside the file run, and nothing from anywhere else.
var one = fs.readFileSync(path.join(ROOT, 'dist', 'theory-lab.html'), 'utf8');
ok(/Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:/.test(one), 'the one-file build may run its own code, and only that');
ok(!/Content-Security-Policy/.test(fs.readFileSync(path.join(ROOT, 'dist', 'theory-lab-artifact.html'), 'utf8')), 'the page for the Claude viewer leaves the rule to the viewer');

console.log(passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
