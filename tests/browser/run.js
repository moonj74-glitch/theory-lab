// End-to-end browser tests for Theory Lab (Playwright + Chromium). Run: node tests/browser/run.js
// Plays all 24 challenges through the real UI, and checks audio, touch, keyboard, saving,
// reset/replay, responsive layouts and error handling. Screenshots go to test-output/.
'use strict';
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'test-output');
fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.argv[2] || null;

// ---------------------------------------------------------------- static server
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      const p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      const file = path.join(ROOT, p === '/' ? 'index.html' : p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// ---------------------------------------------------------------- tiny harness
const results = [];
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
function assert(cond, msg) { if (!cond) throw new Error('Assertion failed: ' + msg); }
function eq(a, b, msg) { if (a !== b) throw new Error('Assertion failed: ' + msg + ' (expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a) + ')'); }

let BASE; let browser;
async function newPage(opts = {}) {
  const context = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 860 } }, opts.context || {}));
  if (opts.init) await context.addInitScript(opts.init);
  const page = await context.newPage();
  page.errors = [];
  page.on('console', m => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  return { context, page };
}
async function boot(page, { hash = '#/', seed = 7, silent = false, url } = {}) {
  await page.goto((url || BASE + '/index.html') + '?seed=' + seed + hash);
  await page.waitForSelector(silent ? '#start-silent' : '#power-on');
  if (silent) await page.click('#start-silent'); else await page.click('#power-on');
  await page.waitForFunction(() => document.getElementById('splash').hidden === true, null, { timeout: 5000 });
}
const S = page => page.evaluate(() => TL.app.state());
const stars = (page, id) => page.evaluate(id => TL.progress.starsFor(TL.app.state(), id), id);
const guideText = page => page.locator('.challenge .guide-text').innerText();
async function waitComplete(page, id, timeout = 12000) {
  await page.waitForFunction(id => { const r = TL.app.state().challenges[id]; return r && r.done; }, id, { timeout });
  await page.waitForSelector('.modal.complete', { timeout: Math.max(timeout, 12000) }); // the star is saved before the closing song, the window comes after it
}
async function closeModal(page) { await page.click('#keep-playing'); await page.waitForSelector('.modal.complete', { state: 'detached' }); }
async function setRange(page, selector, value) {
  await page.$eval(selector, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
}
async function cell(page, row, step) { await page.click(`.bg-cell[data-row="${row}"][data-step="${step}"]`); }
async function key(page, midi) { await page.click(`.keyboard .key[data-midi="${midi}"]`); }
async function shot(page, name) { await page.screenshot({ path: path.join(OUT, name + '.png') }); }
function noErrors(page, label) { assert(page.errors.length === 0, (label || 'page') + ' console errors: ' + page.errors.join(' | ')); }

// ================================================================ TESTS

test('boot, power-up and audio initialization', async () => {
  const { context, page } = await newPage();
  await page.goto(BASE + '/index.html');
  eq(await page.evaluate(() => TL.app.audio.state()), 'off', 'audio context is not created before a gesture');
  await shot(page, 'splash-desktop');
  await page.click('#power-on');
  await page.waitForFunction(() => document.getElementById('splash').hidden === true);
  eq(await page.evaluate(() => TL.app.audio.state()), 'running', 'audio runs after the power-up gesture');
  eq(await page.getAttribute('.sound-btn', 'aria-label'), 'Sound on. Tap to mute.', 'sound button reports on');
  assert(await page.isVisible('.station-card.lab-rhythm'), 'hub shows stations');
  await page.click('.sound-btn');
  // The gain change is smoothed over ~20 ms of audio time; a headless audio clock can start late, so wait for it.
  const gainInfo = () => page.evaluate(() => { const a = TL.app.audio; return 'gain ' + a.master.gain.value.toFixed(3) + ', clock ' + a.ctx.currentTime.toFixed(3) + ', ' + a.ctx.state; });
  await page.waitForFunction(() => TL.app.audio.master.gain.value < 0.05, null, { timeout: 3000 }).catch(async () => { throw new Error('mute silences the master gain (' + await gainInfo() + ')'); });
  eq(await page.getAttribute('.sound-btn', 'aria-label'), 'Sound off. Tap to turn sound on.', 'sound button reports muted');
  await page.click('.sound-btn');
  await page.waitForFunction(() => TL.app.audio.master.gain.value > 0.5, null, { timeout: 3000 }).catch(async () => { throw new Error('unmute restores the master gain (' + await gainInfo() + ')'); });
  noErrors(page);
  await context.close();
});

test('audio playback renders real sound for every instrument, kit and signal', async () => {
  const { context, page } = await newPage();
  await boot(page);
  const r = await page.evaluate(async () => {
    const a = TL.app.audio; const out = {};
    for (const inst of ['keys', 'bell', 'synth', 'pad', 'marimba']) out[inst] = (await a.renderOffline(1.2, (e, t) => e.playNote(60, { time: t, duration: 0.5, instrument: inst }))).peak;
    for (const kit of ['lab', 'junk', 'boom']) for (const d of ['kick', 'snare', 'hat', 'clap']) out[kit + '-' + d] = (await a.renderOffline(0.8, (e, t) => e.drum(d, { time: t, kit }))).peak;
    out.click = (await a.renderOffline(0.3, (e, t) => e.click({ time: t, accent: true }))).peak;
    out.chord = (await a.renderOffline(1.5, (e, t) => e.playChord([60, 64, 67], { time: t, arpeggio: true }))).peak;
    out.silence = (await a.renderOffline(0.5, () => {})).peak;
    return out;
  });
  Object.keys(r).forEach(k => { if (k !== 'silence') assert(r[k] > 0.01, k + ' produced audible output (peak ' + r[k] + ')'); });
  assert(r.silence === 0, 'empty render is silent');
  assert(Object.keys(r).every(k => r[k] <= 1.0001), 'no clipping beyond full scale');
  // live playback through the real context
  await page.evaluate(() => { location.hash = '#/sandbox'; });
  await page.waitForSelector('.keyboard .key[data-midi="60"]');
  const before = await page.evaluate(() => TL.app.audio.stats.notes);
  await key(page, 60); await key(page, 64);
  const after = await page.evaluate(() => ({ n: TL.app.audio.stats.notes, skipped: TL.app.audio.stats.skipped, last: TL.app.audio.log.slice(-1)[0] }));
  eq(after.n - before, 2, 'two notes played live');
  eq(after.skipped, 0, 'no notes skipped while audio runs');
  eq(after.last.midi, 64, 'last note is E4');
  noErrors(page);
  await context.close();
});

test('Rhythm Lab: R1–R4 completed through the UI with all bonus stars', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/lab/rhythm' });
  eq(await page.locator('.challenge-card.locked').count(), 5, 'R2–R6 start locked');
  await page.click('[data-challenge="R1"]');
  await page.waitForSelector('.beatgrid');
  // wrong first: a kick between beats gets an explanation
  await cell(page, 'kick', 1);
  assert(/between beats/.test(await guideText(page)), 'off-beat kick is explained');
  await cell(page, 'kick', 1);
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  for (let s = 0; s < 8; s++) await cell(page, 'hat', s);
  await setRange(page, '.tempo', 150);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  await page.waitForTimeout(900); await shot(page, 'r1-complete');
  eq(await stars(page, 'R1'), 3, 'R1 earns 3 stars');
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="R2"]');
  for (const s of [0, 4, 5]) await cell(page, 'kick', s);
  await cell(page, 'snare', 0);
  assert(/bumps into the kick/.test(await guideText(page)), 'snare on 1 is explained');
  await cell(page, 'snare', 0);
  for (const s of [2, 6]) await cell(page, 'snare', s);
  for (const s of [0, 2, 4, 6]) await cell(page, 'hat', s);
  await setRange(page, '.tempo', 160);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R2');
  eq(await stars(page, 'R2'), 3, 'R2 earns 3 stars');
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="R3"] .palette');
  for (const d of ['half', 'quarterRest', 'eighth', 'eighthRest']) await page.click(`.pal-btn[data-dur="${d}"]`);
  await page.click('.pal-btn[data-dur="whole"]');
  assert(/already full|will not fit/.test(await guideText(page)), 'overfilling is refused with an explanation');
  assert(await page.isVisible('.beaker.state-full'), 'beaker shows full');
  await setRange(page, '.tempo', 140);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R3');
  eq(await stars(page, 'R3'), 3, 'R3 earns 3 stars');
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="R4"] .palette');
  await page.click('.pal-btn[data-dur="whole"]');
  await page.click('.seg[data-meter="3/4"]');
  assert(await page.isVisible('.beaker.state-over'), 'switching to 3/4 overflows the 4-beat measure');
  eq((await S(page)).stats.overflow, true, 'overflow discovery recorded');
  await page.click('.beaker.state-over .block');
  await page.click('.pal-btn[data-dur="dottedHalf"]');
  await page.click('.pal-btn[data-dur="dottedHalf"]');
  assert(/identical/.test(await guideText(page)), 'identical measures are flagged');
  await page.click('.beaker[data-measure="1"] .block');
  for (const d of ['half', 'quarterRest']) await page.click(`.pal-btn[data-dur="${d}"]`);
  await setRange(page, '.tempo', 140);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R4');
  eq(await stars(page, 'R4'), 3, 'R4 earns 3 stars');
  const st = await S(page);
  assert(st.achievements.overflow && st.achievements['first-spark'] && st.achievements.perfect, 'rhythm achievements unlocked');
  assert(!st.achievements['rhythm-done'], 'Steady Hands waits for all six rhythm challenges');
  noErrors(page);
  await context.close();
});

test('Chord Lab: C1–C4 completed through the UI with all bonus stars', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/play/C1' });
  await page.waitForSelector('.keyboard');
  const targets = await page.evaluate(() => TL.current.debug.targets);
  const range = await page.evaluate(() => [TL.current.debug.kb.start, TL.current.debug.kb.end]);
  const find = pc => { for (let m = range[0]; m <= range[1]; m++) if (m % 12 === pc) return m; };
  // wrong answer first
  const wrong = find((targets[0].pc + 2) % 12);
  await key(page, wrong);
  assert(/key/.test(await guideText(page)) && /to the (left|right)/.test(await guideText(page)), 'wrong note explains the way to the target');
  eq(await page.evaluate(() => TL.current.debug.index()), 0, 'no penalty: still on the first target');
  await page.click('.toggle:has-text("Key labels")');
  assert(await page.evaluate(() => document.querySelector('.keyboard').classList.contains('no-labels')), 'labels hidden');
  for (const t of targets) await key(page, find(t.pc));
  await waitComplete(page, 'C1');
  await closeModal(page);
  await key(page, 60); await key(page, 72); // octave twins after finishing still count
  eq(await stars(page, 'C1'), 3, 'C1 earns 3 stars');
  await page.click('.toggle:has-text("Key labels")');

  await page.evaluate(() => { location.hash = '#/play/C2'; });
  await page.waitForSelector('.challenge[data-challenge="C2"] .keyboard');
  const rounds = await page.evaluate(() => TL.current.debug.rounds);
  await page.click('.toggle:has-text("Half-step counter")');
  await key(page, rounds[0].root + 12); // octave bonus
  await key(page, rounds[0].root + rounds[0].semitones + 1);
  assert(/needs/.test(await guideText(page)), 'wrong interval names what was built and what is needed');
  for (const r of rounds) { await key(page, r.root + r.semitones); await page.waitForTimeout(80); }
  await waitComplete(page, 'C2');
  eq(await stars(page, 'C2'), 3, 'C2 earns 3 stars');
  await page.click('#next-challenge');

  await page.waitForSelector('.challenge[data-challenge="C3"] .keyboard');
  const clear = () => page.click('button:has-text("Clear keys")');
  for (const m of [69, 72, 76]) await key(page, m); // A minor first: wrong
  assert(/turns major/.test(await guideText(page)), 'minor chord gets a fix-it explanation');
  await clear();
  for (const m of [60, 64, 67]) await key(page, m);
  await clear();
  for (const m of [61, 65, 68]) await key(page, m); // D♭ major: black-key root
  await clear();
  for (const m of [69, 72, 77]) await key(page, m); // F major, 1st inversion
  await waitComplete(page, 'C3');
  eq(await stars(page, 'C3'), 3, 'C3 earns 3 stars');
  await page.click('#next-challenge');

  await page.waitForSelector('.challenge[data-challenge="C4"] .keyboard');
  const orders = await page.evaluate(() => TL.current.debug.orders);
  const notes = o => TL_TRIAD(o);
  function TL_TRIAD(o) { const iv = o.quality === 'major' ? [0, 4, 7] : [0, 3, 7]; return iv.map(x => 60 + o.root + x); }
  const clear4 = () => page.click('button:has-text("Clear keys")');
  for (const m of notes(orders[0])) await key(page, m);
  await clear4();
  const minor = notes(orders[1]);
  for (const m of minor) await key(page, m);
  // mood switch: move only the middle note up a half step to make order 3 (the major twin)
  await key(page, minor[1]); await key(page, minor[1] + 1);
  await clear4();
  const last = notes(orders[3]);
  for (const m of [last[1], last[2], last[0] + 12]) await key(page, m); // inversion
  await waitComplete(page, 'C4', 15000);
  eq(await stars(page, 'C4'), 3, 'C4 earns 3 stars');
  const st = await S(page);
  assert(st.stats.chordsFound.length >= 6, 'chords recorded as discovered');
  noErrors(page);
  await context.close();
});

async function playEar(page, id, { wrongFirst = true } = {}) {
  await page.evaluate(id => { location.hash = '#/play/' + id; }, id);
  await page.waitForSelector(`.challenge[data-challenge="${id}"] .ear-options button`);
  const answerOf = () => page.evaluate(() => {
    const r = TL.current.debug.round();
    if (r.step === 'index') return String(r.changed + 1);
    if (r.step === 'direction') return r.delta > 0 ? 'higher' : 'lower';
    return String(r.answer);
  });
  const anyWrong = () => page.evaluate(() => {
    const vals = [...document.querySelectorAll('.ear-options button')].map(b => b.dataset.value);
    const r = TL.current.debug.round(); const right = r.step === 'index' ? String(r.changed + 1) : String(r.answer);
    return vals.find(v => v !== right);
  });
  let rounds = 0;
  if (wrongFirst) {
    await page.click(`.ear-options button[data-value="${await anyWrong()}"]`);
    const s = await page.evaluate(() => TL.current.debug.state);
    eq(s.correct, 0, id + ': wrong answer adds nothing'); eq(s.streak, 0, id + ': streak reset');
    assert(await page.isVisible('.viz figure'), id + ': visual explanation revealed after answering');
    assert((await guideText(page)).length > 20, id + ': explanation shown');
    await page.click('.next-round');
  }
  for (;;) {
    const rec = (await S(page)).challenges[id];
    if (rec && rec.done && rec.bonus[0] && rec.bonus[1]) break;
    if (++rounds > 30) throw new Error(id + ': bonuses not reached in 30 rounds');
    await page.waitForSelector('.ear-options button:not([disabled])');
    await page.click(`.ear-options button[data-value="${await answerOf()}"]`);
    if (id === 'E4') { await page.waitForSelector('.ear-options button[data-value="higher"]'); await page.click(`.ear-options button[data-value="${await answerOf()}"]`); }
    await page.waitForTimeout(150); // completion screen appears after a short deliberate delay
    if (await page.isVisible('.modal.complete')) { await page.waitForTimeout(600); await shot(page, id.toLowerCase() + '-complete'); await closeModal(page); }
    const r2 = (await S(page)).challenges[id];
    if (r2 && r2.done && r2.bonus[0] && r2.bonus[1]) break;
    await page.click('.next-round');
  }
}

test('Ear Lab: E1–E4 completed through the UI with all bonus stars, mistakes explained', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/lab/ear', seed: 11 });
  for (const id of ['E1', 'E2', 'E3', 'E4']) {
    await playEar(page, id);
    eq(await stars(page, id), 3, id + ' earns 3 stars');
  }
  await page.waitForTimeout(400);
  const st = await S(page);
  assert(st.achievements['ear-streak'], 'ear streak achievement unlocked: ' + Object.keys(st.achievements).join(','));
  assert(st.achievements['all-done'] === undefined, 'Full Lab Coat needs all labs');
  noErrors(page);
  await context.close();
});

test('Ear Lab visual mode shows the sound before answering; play buttons trigger audio', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/play/E1' });
  await page.waitForSelector('.ear-options button');
  assert(await page.isVisible('.viz-hidden'), 'picture hidden until answer when visual mode is off');
  await page.click('.toggle:has-text("Visual mode")');
  assert(await page.isVisible('.viz svg.pitch-ladder'), 'pitch ladder visible before answering in visual mode');
  await page.waitForTimeout(800); // let the automatic first playback finish
  const before = await page.evaluate(() => TL.app.audio.stats.notes);
  await page.click('.listen button[data-play="both"]');
  eq(await page.evaluate(() => TL.app.audio.stats.notes) - before, 2, 'Play both plays two notes');
  await page.click('.listen button[data-play="first"]');
  eq(await page.evaluate(() => TL.app.audio.stats.notes) - before, 3, 'Note 1 replays one note');
  eq((await S(page)).settings.visual, true, 'visual mode saved');
  noErrors(page);
  await context.close();
});

test('silent start (no sound): visual mode and challenges still work', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/play/E1', silent: true });
  eq(await page.evaluate(() => TL.app.audio.state()), 'off', 'no audio context created');
  eq(await page.getAttribute('.sound-btn', 'aria-label'), 'Sound off. Tap to turn sound on.', 'sound button reports off');
  await page.waitForSelector('.ear-options button');
  assert(await page.isVisible('.viz svg.pitch-ladder'), 'visual mode forced on');
  assert(await page.isVisible('.notice'), 'notice explains sound is off');
  for (let i = 0; i < 6; i++) {
    const ans = await page.evaluate(() => TL.current.debug.round().answer);
    await page.click(`.ear-options button[data-value="${ans}"]`);
    if (i < 5) await page.click('.next-round');
  }
  await waitComplete(page, 'E1');
  // rhythm grid still runs on the fallback clock
  await page.evaluate(() => { location.hash = '#/play/R1'; });
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 160);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  // turn sound on later from the top bar
  await closeModal(page);
  await page.click('.sound-btn');
  await page.waitForFunction(() => TL.app.audio.state() === 'running');
  noErrors(page);
  await context.close();
});

test('progress saves, restores after reload, and reset clears it', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/play/R1' });
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 130);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('theoryLab.save.v1')));
  eq(saved.challenges.R1.done, true, 'R1 stored in localStorage');
  await page.reload();
  await page.click('#power-on');
  await page.waitForFunction(() => document.getElementById('splash').hidden === true);
  eq(await stars(page, 'R1'), 1, 'R1 star restored after reload');
  eq(await page.innerText('.star-num'), '1', 'top bar shows restored stars');
  await page.evaluate(() => { location.hash = '#/lab/rhythm'; });
  await page.waitForSelector('.challenge-list');
  eq(await page.locator('a.challenge-card[data-challenge="R2"]').count(), 1, 'R2 unlocked after reload');
  // replay R1: new run, plays counter increases
  await page.click('[data-challenge="R1"]');
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 130);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  await page.click('#replay');
  await page.waitForSelector('.beatgrid');
  eq(await page.locator('.bg-cell.active').count(), 0, 'replay starts with an empty grid');
  eq((await S(page)).challenges.R1.plays, 2, 'replay counted');
  // reset
  await page.click('button[aria-label="Settings"]');
  await page.click('#reset-progress');
  await page.click('#reset-confirm');
  await page.waitForSelector('.hub-hero');
  eq(await page.innerText('.star-num'), '0', 'stars reset');
  eq(await stars(page, 'R1'), 0, 'R1 cleared');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('theoryLab.save.v1')));
  eq(Object.keys(after.challenges).length, 0, 'storage cleared');
  noErrors(page);
  await context.close();
});

test('sandbox: free experiment with loops, chord detection, unlock gating and saved groove', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/sandbox' });
  await page.waitForSelector('.beatgrid');
  await page.click('button:has-text("Clear")');
  for (const s of [0, 4]) await cell(page, 'kick', s);
  await setRange(page, '.sandbox-stage .tempo', 180);
  await page.click('[data-action="play"]');
  await page.waitForFunction(() => TL.app.state().stats.sandboxLoops >= 2, null, { timeout: 8000 });
  await cell(page, 'snare', 2); // live edit while playing
  await page.click('[data-action="play"]');
  await page.click('.toggle:has-text("Chord mode")');
  for (const m of [60, 64, 67]) await key(page, m);
  eq(await page.innerText('.sandbox-stage .read-name'), 'C major', 'chord scanner names C major');
  await key(page, 67); await key(page, 66); // C augmented? no: C E F#... cluster check
  await key(page, 66); await key(page, 68); // C E G# = augmented
  assert(/augmented/.test(await page.innerText('.sandbox-stage .read-name')), 'augmented chord identified');
  eq((await S(page)).stats.oddChord, true, 'strange chord discovery recorded');
  const locked = await page.$$eval('select[aria-label="Instrument"] option', os => os.filter(o => o.disabled).length);
  eq(locked, 4, 'four instruments locked at 0 stars');
  await page.click('.builder-panel summary');
  await page.click('.builder-panel .pal-btn[data-dur="quarter"]');
  eq(await page.locator('.builder-panel .block').count(), 1, 'builder works in the sandbox');
  await page.reload();
  await page.click('#power-on');
  await page.waitForSelector('.beatgrid');
  eq(await page.evaluate(() => TL.app.state().sandbox.tempo), 180, 'sandbox tempo saved');
  assert(await page.locator('.bg-cell[data-row="snare"][data-step="2"].active').count() === 1, 'sandbox groove restored');
  noErrors(page);
  await context.close();
});

test('keyboard (computer) controls: piano keys, Enter/Space, Tab, Escape', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#/sandbox' });
  await page.waitForSelector('.keyboard');
  await page.keyboard.press('a');
  eq(await page.evaluate(() => TL.app.audio.log.slice(-1)[0].midi), 60, '"a" plays C4');
  await page.keyboard.press('k');
  eq(await page.evaluate(() => TL.app.audio.log.slice(-1)[0].midi), 72, '"k" plays C5');
  await page.focus('.keyboard .key[data-midi="62"]');
  await page.keyboard.press('Enter');
  eq(await page.evaluate(() => TL.app.audio.log.slice(-1)[0].midi), 62, 'Enter on a focused key plays it');
  await page.focus('.bg-cell[data-row="clap"][data-step="3"]');
  await page.keyboard.press('Space');
  eq(await page.getAttribute('.bg-cell[data-row="clap"][data-step="3"]', 'aria-pressed'), 'true', 'Space toggles a grid cell');
  await page.click('button[aria-label="Settings"]');
  await page.waitForSelector('.settings-modal');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.settings-modal', { state: 'detached' });
  // Tab reaches interactive controls in order without traps
  await page.evaluate(() => { location.hash = '#/'; });
  await page.waitForSelector('.hub-hero');
  const seen = new Set();
  for (let i = 0; i < 14; i++) { await page.keyboard.press('Tab'); seen.add(await page.evaluate(() => document.activeElement && (document.activeElement.className || document.activeElement.tagName))); }
  assert([...seen].some(c => /station-card/.test(c)), 'Tab reaches the station cards');
  noErrors(page);
  await context.close();
});

test('touch controls on an iPhone-sized touch screen (emulated)', async () => {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const { context, page } = await newPage({ context: iphone });
  await page.goto(BASE + '/index.html?seed=3#/play/C1');
  await page.tap('#power-on');
  await page.waitForFunction(() => document.getElementById('splash').hidden === true);
  eq(await page.evaluate(() => TL.app.audio.state()), 'running', 'audio unlocked by a tap');
  const range = await page.evaluate(() => [TL.current.debug.kb.start, TL.current.debug.kb.end]);
  eq(range[1], 76, 'phone keyboard shows C4–E5');
  const targets = await page.evaluate(() => TL.current.debug.targets);
  for (const t of targets) {
    let m = range[0]; while (m % 12 !== t.pc) m++;
    await page.tap(`.keyboard .key[data-midi="${m}"]`);
  }
  await waitComplete(page, 'C1');
  await page.waitForTimeout(900); await shot(page, 'iphone-c1-complete');
  await page.tap('#keep-playing');
  await page.evaluate(() => { location.hash = '#/play/R1'; });
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await page.tap(`.bg-cell[data-row="kick"][data-step="${s}"]`);
  eq(await page.locator('.bg-cell[data-row="kick"].active').count(), 4, 'taps toggle grid cells');
  await page.tap('[data-action="play"]');
  await waitComplete(page, 'R1');
  await page.tap('#keep-playing');
  await page.evaluate(() => { location.hash = '#/play/R3'; });
  await page.evaluate(() => { location.hash = '#/sandbox'; });
  await page.waitForSelector('.keyboard');
  const box = await page.locator('.keyboard .key[data-midi="61"]').boundingBox();
  assert(box.width >= 18 && box.height >= 80, 'black keys are tappable size on phone (' + Math.round(box.width) + 'x' + Math.round(box.height) + ')');
  const wbox = await page.locator('.keyboard .key[data-midi="60"]').boundingBox();
  assert(wbox.width >= 28, 'white keys at least 28px wide on phone (' + Math.round(wbox.width) + ')');
  const cbox = await page.locator('.bg-cell').first().boundingBox();
  assert(cbox.width >= 27 && cbox.height >= 38, 'grid cells tappable (' + Math.round(cbox.width) + 'x' + Math.round(cbox.height) + ')');
  noErrors(page);
  await context.close();
});

test('responsive layouts: no horizontal scrolling on phone, tablet and desktop', async () => {
  const sizes = [[375, 667, 'iphone-se'], [390, 844, 'iphone-13'], [844, 390, 'iphone-landscape'], [768, 1024, 'ipad'], [1280, 800, 'laptop'], [1920, 1080, 'desktop']];
  const views = ['#/', '#/lab/chord', '#/play/R1', '#/play/R3', '#/play/C1', '#/play/E1', '#/play/E4', '#play-R5', '#play-R6', '#play-C5', '#play-C6', '#play-E5', '#play-E6', '#daily', '#notebook', '#/sandbox', '#/trophies'];
  for (const [w, hgt, name] of sizes) {
    const { context, page } = await newPage({ context: { viewport: { width: w, height: hgt }, hasTouch: w < 900, isMobile: w < 900 } });
    await page.addInitScript(() => {
      // unlock everything so locked routes render
      const all = {}; ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6'].forEach(id => { all[id] = { done: true, bonus: [false, false], plays: 1 }; });
      if (!localStorage.getItem('theoryLab.save.v1')) localStorage.setItem('theoryLab.save.v1', JSON.stringify({ schema: 1, challenges: all, seenIntro: true }));
    });
    await boot(page);
    for (const v of views) {
      await page.evaluate(v => { location.hash = v; }, v);
      await page.waitForTimeout(150);
      const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      assert(o.sw <= o.iw + 1, `${name} ${v}: horizontal overflow (${o.sw} > ${o.iw})`);
      if (['#/', '#/play/R1', '#/play/C1', '#/play/E4', '#/play/R3'].includes(v) && ['iphone-13', 'iphone-landscape', 'laptop'].includes(name)) await shot(page, `layout-${name}-${v.replace(/[#/]/g, '') || 'hub'}`);
    }
    noErrors(page, name);
    await context.close();
  }
});

test('error handling: blocked storage, corrupt save, no Web Audio, bad routes', async () => {
  // blocked localStorage
  let { context, page } = await newPage({ init: () => { Storage.prototype.setItem = () => { throw new Error('QuotaExceeded'); }; Storage.prototype.getItem = () => { throw new Error('SecurityError'); }; } });
  await boot(page, { hash: '#/play/R1' });
  assert(await page.isVisible('.toast:has-text("blocking local storage")'), 'storage warning shown');
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 160);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  noErrors(page, 'blocked storage');
  await context.close();
  // corrupt save
  ({ context, page } = await newPage({ init: () => { localStorage.setItem('theoryLab.save.v1', '{"schema":1,"challenges":'); } }));
  await boot(page);
  assert(await page.isVisible('.toast:has-text("could not be read")'), 'corrupt-save warning shown');
  eq(await page.innerText('.star-num'), '0', 'fresh state after corrupt save');
  noErrors(page, 'corrupt save');
  await context.close();
  // no Web Audio
  ({ context, page } = await newPage({ init: () => { delete window.AudioContext; delete window.webkitAudioContext; } }));
  await page.goto(BASE + '/index.html#/play/E1');
  assert(await page.isVisible('.splash .notice'), 'unsupported-audio notice on splash');
  eq(await page.locator('#power-on').count(), 0, 'no power-up button without audio');
  await page.click('#start-silent');
  await page.waitForSelector('.ear-options button');
  assert(await page.isVisible('.viz figure'), 'Ear Lab falls back to visual mode');
  await page.click('.listen button[data-play="both"]');
  noErrors(page, 'no audio');
  await context.close();
  // bad routes
  ({ context, page } = await newPage());
  await boot(page, { hash: '#/play/ZZ9' });
  assert(await page.isVisible('.hub-hero'), 'unknown challenge falls back to hub');
  await page.evaluate(() => { location.hash = '#/play/C4'; });
  await page.waitForSelector('.challenge-list');
  assert(/#lab-chord$/.test(page.url()), 'locked challenge redirects to its lab');
  assert(await page.isVisible('.toast:has-text("unlock")'), 'locked challenge explains why');
  // render failure shows a friendly error card instead of a blank page
  await page.evaluate(() => { const orig = TL.labs.rhythm.mount; TL.labs.rhythm.mount = () => { throw new Error('boom'); }; location.hash = '#/play/R1'; setTimeout(() => { TL.labs.rhythm.mount = orig; }, 500); });
  await page.waitForSelector('.error-card');
  page.errors = page.errors.filter(e => !/boom/.test(e));
  noErrors(page, 'routes');
  await context.close();
});

// ---------------------------------------------------------------- v1.0 tests
const ALL_IDS = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'E1', 'E2', 'E3', 'E4', 'E5', 'E6'];
function seedDone(ids) {
  return new Function('ids', `const all = {}; ids.forEach(id => { all[id] = { done: true, bonus: [false, false], plays: 1 }; });
    if (!localStorage.getItem('theoryLab.save.v1')) localStorage.setItem('theoryLab.save.v1', JSON.stringify({ schema: 1, challenges: all, seenIntro: true }));`);
}
async function seededPage(ids) {
  const { context, page } = await newPage();
  await context.addInitScript(seedDone(ids), ids);
  return { context, page };
}

test('Rhythm Lab: R5 Echo Beats and R6 Tap Along through the UI with all bonus stars', async () => {
  const { context, page } = await seededPage(['R1', 'R2', 'R3', 'R4']);
  await boot(page, { hash: '#play-R5' });
  await page.waitForSelector('.challenge[data-challenge="R5"] .beatgrid');
  const rounds = await page.evaluate(() => TL.current.debug.rounds);
  await page.click('[data-action="check"]');
  assert(/missing/.test(await guideText(page)), 'empty grid check explains what is missing');
  await page.click('[data-action="check"]');
  assert(await page.isVisible('button:has-text("Show one hint")'), 'hint offered after two checks');
  await page.click('button:has-text("Show one hint")');
  for (let r = 0; r < 3; r++) {
    if (r === 2) await setRange(page, '.tempo', 124);
    const cur = await page.evaluate(() => TL.current.debug.grid.pattern);
    for (const row of ['kick', 'snare', 'hat', 'clap']) for (let s = 0; s < 8; s++) if (!!rounds[r][row][s] !== !!cur[row][s]) await cell(page, row, s);
    await page.click('[data-action="check"]');
    if (r < 2) await page.waitForFunction(n => TL.current.debug.index() === n, r + 1);
  }
  await waitComplete(page, 'R5');
  eq(await stars(page, 'R5'), 3, 'R5 earns 3 stars');
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="R6"] .tap-pad');
  await setRange(page, '.tempo', 110);
  // one attempt with no taps: no penalty, same rhythm stays
  await page.click('[data-action="go"]');
  await page.waitForFunction(() => TL.current.debug.result() !== null, null, { timeout: 15000 });
  eq(await page.evaluate(() => TL.current.debug.index()), 0, 'failed attempt keeps the same rhythm');
  assert(/Listen/.test(await guideText(page)), 'failed attempt suggests listening first');
  await page.click('[data-action="listen"]');
  await page.waitForFunction(() => TL.current.debug.phase() === 'idle', null, { timeout: 15000 });
  for (let r = 0; r < 3; r++) {
    await page.click('[data-action="go"]');
    await page.evaluate(async () => {
      const d = TL.current.debug; const a = TL.app.audio; const wait = ms => new Promise(res => setTimeout(res, ms));
      while (d.phase() !== 'play') await wait(4);
      const t0 = d.t0(); const spb = d.spb(); const lat = d.latency();
      for (const o of TL.challenges.onsets(d.rounds[d.index()])) {
        const target = t0 + o.beat * spb + lat;
        while (a.now() < target - 0.003) await wait(1);
        d.tap();
      }
      while (d.phase() !== 'idle') await wait(10);
    });
    const res = await page.evaluate(() => TL.current.debug.result());
    assert(res.pass && res.flawless, 'automated taps judged flawless (' + res.message + ')');
    if (r < 2) await page.click('[data-action="next-rhythm"]');
  }
  await waitComplete(page, 'R6');
  eq(await stars(page, 'R6'), 3, 'R6 earns 3 stars');
  await page.waitForTimeout(300);
  assert((await S(page)).achievements.flawless && (await S(page)).achievements['rhythm-done'], 'Right on Time and Steady Hands achievements');
  await page.keyboard.press('Escape');
  noErrors(page);
  await context.close();
});

test('Chord Lab: C5 Scale Stairs and C6 Song Builder through the UI with all bonus stars', async () => {
  const { context, page } = await seededPage(['C1', 'C2', 'C3', 'C4']);
  await boot(page, { hash: '#play-C5' });
  await page.waitForSelector('.challenge[data-challenge="C5"] .keyboard');
  await key(page, 61);
  assert(/whole step/.test(await guideText(page)), 'wrong step explains the recipe');
  await page.click('.toggle:has-text("Key labels")');
  const roots = [60, 62, 63];
  for (let r = 0; r < 3; r++) {
    const scale = await page.evaluate(root => TL.challenges.majorScale(root), roots[r]);
    for (const m of scale.slice(1)) await key(page, m);
    if (r === 0) { for (const m of scale.slice().reverse()) await key(page, m); }
    if (r < 2) await page.click('[data-action="next-scale"]');
  }
  await waitComplete(page, 'C5');
  eq(await stars(page, 'C5'), 3, 'C5 earns 3 stars');
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="C6"] .keyboard');
  await page.click('.toggle:has-text("Key labels")');
  await page.click('[data-key="G"]');
  const voice = (keyPc, num) => page.evaluate(([k, n]) => { const d = TL.challenges.diatonic(k, n); return TL.theory.QUALITIES[d.quality].intervals.map(iv => 60 + d.rootPc + iv); }, [keyPc, num]);
  const songs = [['I', 'IV', 'V', 'I'], ['I', 'V', 'vi', 'IV'], ['I', 'vi', 'IV', 'I']];
  // wrong chord first
  for (const m of [60, 64, 67]) await key(page, m);
  assert(/order is G major|G major/.test(await guideText(page)), 'wrong chord names the one needed');
  await page.click('button:has-text("Clear keys")');
  for (let r = 0; r < 3; r++) {
    for (const num of songs[r]) {
      await page.click('button:has-text("Clear keys")');
      for (const m of await voice(7, num)) await key(page, m);
    }
    await page.waitForFunction(n => TL.current.debug.round() === n || TL.app.state().challenges.C6 && TL.app.state().challenges.C6.done, r + 1, { timeout: 15000 });
  }
  await waitComplete(page, 'C6');
  eq(await stars(page, 'C6'), 3, 'C6 earns 3 stars');
  await page.waitForTimeout(300);
  assert((await S(page)).achievements.composer && (await S(page)).achievements['chord-done'], 'Composer and Chord Chemist achievements');
  noErrors(page);
  await context.close();
});

test('Ear Lab: E5 Rhythm Match and E6 Home Base through the UI with all bonus stars', async () => {
  const { context, page } = await seededPage(['E1', 'E2', 'E3', 'E4']);
  await boot(page, { hash: '#lab-ear', seed: 5 });
  for (const id of ['E5', 'E6']) {
    await playEar(page, id);
    eq(await stars(page, id), 3, id + ' earns 3 stars');
  }
  await page.waitForTimeout(400);
  assert((await S(page)).achievements['ear-done'], 'Golden Ears after all six ear challenges');
  noErrors(page);
  await context.close();
});

async function labelsOff(page) { if (await page.locator('.toggle.on:has-text("Key labels")').count()) await page.click('.toggle:has-text("Key labels")'); }
const dbg = (page, expr) => page.evaluate(expr);
test('Melody Lab: M1–M6 completed through the UI with all bonus stars', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#lab-melody' });
  await page.waitForSelector('.challenge-list');
  eq(await page.locator('.challenge-list .challenge-card').count(), 6, 'six Melody Lab challenges');
  assert(await page.isVisible('.lab-head .char-wren'), 'Wren hosts the Melody Lab');

  // M1 Staff Spotter
  await page.evaluate(() => { location.hash = '#play-M1'; });
  await page.waitForSelector('.challenge[data-challenge="M1"] .staff-box svg');
  await labelsOff(page);
  await key(page, 61);
  assert(/black key/.test(await guideText(page)), 'wrong key is explained');
  for (const m of await dbg(page, () => TL.current.debug.targets)) await key(page, m);
  await waitComplete(page, 'M1');
  eq(await stars(page, 'M1'), 3, 'M1 earns 3 stars');

  // M2 Steps and Leaps, played from memory with the staff hidden, in visual mode (the melody is shown briefly, not only heard)
  await dbg(page, () => TL.app.game.setSetting('visual', true));
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="M2"] .staff-box');
  assert(/Show and play/.test(await page.innerText('[data-action="hear-melody"]')), 'visual mode: the melody button shows it');
  await dbg(page, () => TL.current.debug.hide(true));
  assert(await page.isVisible('.staff-box svg') && !(await page.isVisible('.staff-hidden')), 'visual mode shows the hidden melody for a moment');
  await page.waitForSelector('.staff-hidden', { timeout: 10000 });
  for (const mel of await dbg(page, () => TL.current.debug.melodies)) for (const m of mel) await key(page, m);
  await waitComplete(page, 'M2');
  eq(await stars(page, 'M2'), 3, 'M2 earns 3 stars from memory in visual mode');
  await dbg(page, () => TL.app.game.setSetting('visual', false));

  // M3 Minor Moods (shares Scale Stairs)
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="M3"] .stairs');
  assert(/E minor/.test(await page.innerText('.task-title')), 'first scale is E minor');
  await labelsOff(page);
  const roots = [64, 62, 60];
  for (let r = 0; r < 3; r++) {
    const scale = await page.evaluate(root => TL.challenges.scaleNotes(root, 'minor'), roots[r]);
    for (const m of scale.slice(1)) await key(page, m);
    if (r === 0) { for (const m of scale.slice().reverse()) await key(page, m); }
    if (r < 2) await page.click('[data-action="next-scale"]');
  }
  await waitComplete(page, 'M3');
  eq(await stars(page, 'M3'), 3, 'M3 earns 3 stars');

  // M4 Key Signatures
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="M4"] .sig-acc');
  await key(page, 64);
  assert(/not changed/.test(await guideText(page)), 'a note outside the signature is explained');
  const sigs = await dbg(page, () => TL.current.debug.rounds);
  for (const sig of sigs) {
    const acc = await page.evaluate(s => TL.challenges.sigAccidentals(s).map(a => a.pc), sig);
    for (const pc of acc) await key(page, 60 + pc);
    await key(page, 60 + sig.pc);
  }
  await waitComplete(page, 'M4');
  eq(await stars(page, 'M4'), 3, 'M4 earns 3 stars');

  // M5 Finish the Tune
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="M5"] .staff-box svg');
  const tunes = await dbg(page, () => TL.current.debug.rounds);
  for (let i = 0; i < tunes.length; i++) {
    await key(page, tunes[i].home);
    if (i < tunes.length - 1) await page.waitForFunction(n => TL.current.debug.round() === n && !TL.current.debug.busy(), i + 1, { timeout: 8000 });
  }
  await waitComplete(page, 'M5');
  eq(await stars(page, 'M5'), 3, 'M5 earns 3 stars');

  // M6 Melody Maker: a clash first, then two melodies with steps, leaps and passing notes
  await page.click('#next-challenge');
  await page.waitForSelector('.challenge[data-challenge="M6"] .orders');
  await key(page, 62);
  assert(/clashes/.test(await guideText(page)), 'an off-chord note on the beat is explained');
  const songs = [[64, 65, 69, 67, 71, 74, 64, 72], [60, 62, 64, 65, 67, 71, 64, 60]];
  for (let r = 0; r < 2; r++) {
    for (const m of songs[r]) await key(page, m);
    if (r === 0) await page.waitForFunction(() => TL.current.debug.round() === 1 && !TL.current.debug.busy(), null, { timeout: 9000 });
  }
  await waitComplete(page, 'M6');
  eq(await stars(page, 'M6'), 3, 'M6 earns 3 stars');
  await page.waitForTimeout(400);
  const st = await S(page);
  assert(st.achievements.songwriter && st.achievements['melody-done'], 'Songwriter and Songbird achievements');
  await closeModal(page);
  // A replay of M6 moves to G major: key signature on the staff, F natural refused, F♯ allowed.
  await page.evaluate(() => { location.hash = '#lab-melody'; location.hash = '#play-M6'; });
  await page.waitForFunction(() => TL.current && TL.current.debug && TL.current.debug.keyPc === 7);
  assert(/in G major/.test(await page.innerText('.task-title')) && await page.locator('.staff-box .sig-acc').count() === 1, 'replay shows G major and its sharp');
  await key(page, 71); await key(page, 65);
  assert(/outside G major/.test(await guideText(page)), 'F natural is outside G major');
  for (const m of [69, 67, 66, 69, 71, 74, 67]) await key(page, m);
  await page.waitForFunction(() => TL.current.debug.round() === 1 && !TL.current.debug.busy(), null, { timeout: 9000 });
  await page.evaluate(() => { location.hash = '#lab-melody'; });
  assert(/Every melody challenge done/.test(await page.innerText('.lab-head .guide-text')), 'Wren notices all six are done');
  await shot(page, 'melody-lab');
  noErrors(page);
  await context.close();
});

test('Daily Experiment: six mixed puzzles, score, streak and hub status', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#daily' });
  await page.waitForSelector('.ear-options button');
  const types = await page.evaluate(() => TL.labs.ear.dailyPlan(TL.progress.dateKey()).map(p => p.type).sort().join(','));
  const kinds = types.split(',');
  eq(new Set(kinds).size, 6, 'six different kinds of puzzle');
  assert(kinds.every(k => ['diff', 'homeBase', 'intervalEar', 'mood', 'pitch', 'rhythmMatch', 'staffName'].includes(k)), 'known puzzle kinds: ' + types);
  for (let i = 0; i < 6; i++) {
    const ans = () => page.evaluate(() => { const r = TL.current.debug.round(); return r.step === 'index' ? String(r.changed + 1) : r.step === 'direction' ? (r.delta > 0 ? 'higher' : 'lower') : String(r.answer); });
    await page.click(`.ear-options button[data-value="${await ans()}"]`);
    if (await page.evaluate(() => TL.current.debug.round().step === 'direction')) await page.click(`.ear-options button[data-value="${await ans()}"]`);
    if (i < 5) await page.click('.next-round');
  }
  await page.waitForSelector('.daily-result');
  assert(/6 of 6/.test(await page.innerText('.daily-result h2')), 'perfect score shown');
  const d = (await S(page)).daily;
  eq(d.streak, 1, 'streak starts at 1'); eq(d.bestScore, 6, 'best score saved');
  assert((await S(page)).achievements['daily-perfect'], 'Daily Perfect achievement');
  await page.click('#daily-again');
  await page.waitForSelector('.ear-options button');
  await page.evaluate(() => { location.hash = '#hub'; });
  await page.waitForSelector('.daily-card');
  assert(/Done today: 6 of 6/.test(await page.innerText('.daily-card')), 'hub shows today is done');
  noErrors(page);
  await context.close();
});

test('notebook, settings (text size, motion), sandbox chord pads', async () => {
  const { context, page } = await seededPage(['R1', 'C1']);
  await boot(page, { hash: '#notebook' });
  await page.waitForSelector('.nb-pages');
  eq(await page.locator('.nb-page:not(.locked)').count(), 2, 'two pages unlocked');
  eq(await page.locator('.nb-page.locked').count(), 22, 'twenty-two pages locked');
  assert(await page.locator('.glossary dt').count() >= 23, 'glossary of key terms, Melody Lab terms included');
  eq(await page.locator('.hear-btn').count(), await page.locator('.glossary dt').count(), 'every term has a sound example');
  await page.evaluate(() => { TL.app.audio.log.length = 0; });
  await page.click('.hear-btn[data-term="Major / minor"]');
  const demo = await page.evaluate(() => TL.app.audio.log.filter(e => e.type === 'note').map(e => e.midi).join(','));
  eq(demo, '60,64,67,60,63,67', 'major then minor chord played');
  await page.click('button[aria-label="Settings"]');
  await page.click('.toggle:has-text("Larger text")');
  await page.click('.toggle:has-text("Reduce motion")');
  await page.click('#settings-done');
  assert(await page.evaluate(() => document.documentElement.classList.contains('big-text') && document.documentElement.classList.contains('calm')), 'classes applied');
  await page.reload(); await page.click('#power-on');
  assert(await page.evaluate(() => document.documentElement.classList.contains('big-text')), 'text size remembered');
  await page.evaluate(() => { location.hash = '#sandbox'; });
  await page.waitForSelector('.pads-box');
  await page.click('[data-padkey="G"]');
  await page.click('.deg-card.pad[data-num="V"]');
  eq(await page.innerText('.sandbox-stage .read-name'), 'V: D major', 'pad names the chord');
  eq((await S(page)).sandbox.padKey, 'G', 'pad key saved');
  for (let w = 0; w < 4; w++) await page.waitForTimeout(0);
  await page.waitForTimeout(500);
  const o = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(o <= 1, 'larger text causes no horizontal scrolling');
  noErrors(page);
  await context.close();
});

test('offline install package: service worker caches the app and it reloads offline', async () => {
  const { context, page } = await newPage();
  await page.goto(BASE + '/index.html');
  const ok = await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  assert(ok, 'service worker ready');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const name = require('../../tools/cache-name').cacheName(sw);
  const files = /var FILES = \[([\s\S]*?)\];/.exec(sw)[1].match(/'\.\/[^']*'/g).map(s => s.slice(1, -1));
  const cached = await page.evaluate(async prefix => {
    const reg = await navigator.serviceWorker.ready;
    const keys = (await caches.keys()).filter(k => k.startsWith(prefix + ':') && k.endsWith(':' + reg.scope));
    if (keys.length !== 1) return [];
    return (await (await caches.open(keys[0])).keys()).map(req => req.url).sort();
  }, name);
  eq(cached.join('|'), files.map(f => new URL(f, BASE + '/').href).sort().join('|'), 'current build and full cached file list');
  const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then(r => r.json()));
  eq(manifest.display, 'standalone', 'manifest says standalone');
  await context.setOffline(true);
  await page.reload();
  await page.click('#power-on');
  await page.waitForSelector('.station-card');
  await page.evaluate(() => { location.hash = '#play-R1'; });
  await page.waitForSelector('.beatgrid');
  await context.setOffline(false);
  noErrors(page);
  await context.close();
});


test('touch feel: sandbox glissando, heard-time tap mapping, Tap Along timing adjustment', async () => {
  const { context, page } = await seededPage(['R1', 'R2', 'R3', 'R4', 'R5']);
  await boot(page, { hash: '#sandbox' });
  await page.waitForSelector('.keyboard .key[data-midi="60"]');
  await page.locator('.keyboard').scrollIntoViewIfNeeded();
  const a = await page.locator('.keyboard .key[data-midi="60"]').boundingBox();
  const b = await page.locator('.keyboard .key[data-midi="67"]').boundingBox();
  const before = await page.evaluate(() => { TL.app.audio.log.length = 0; return 0; });
  await page.mouse.move(a.x + a.width / 2, a.y + a.height - 10);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 10, { steps: 24 });
  await page.mouse.up();
  const played = await page.evaluate(n => TL.app.audio.log.slice(n).filter(e => e.type === 'note').map(e => e.midi), before);
  eq(JSON.stringify(played), JSON.stringify([60, 62, 64, 65, 67]), 'sliding across white keys plays each one in order');
  // in a challenge, sliding does not trigger answers
  await page.evaluate(() => { location.hash = '#play-C1'; });
  await page.waitForSelector('.challenge[data-challenge="C1"] .keyboard');
  await page.locator('.keyboard').scrollIntoViewIfNeeded();
  const a2 = await page.locator('.keyboard .key[data-midi="60"]').boundingBox();
  const b2 = await page.locator('.keyboard .key[data-midi="67"]').boundingBox();
  const n2 = await page.evaluate(() => { TL.app.audio.log.length = 0; return 0; });
  await page.mouse.move(a2.x + a2.width / 2, a2.y + a2.height - 10); await page.mouse.down();
  await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height - 10, { steps: 24 }); await page.mouse.up();
  eq(await page.evaluate(n => TL.app.audio.log.slice(n).filter(e => e.type === 'note' && e.instrument !== 'bell').length, n2), 1, 'no glissando inside challenges (feedback chimes excluded)');
  // heard-time mapping agrees with the audio clock when available
  const m = await page.evaluate(() => { const a = TL.app.audio; const t = a.heardTimeFromPerf(performance.now()); return t === null ? null : Math.abs(t - a.now()); });
  assert(m === null || m < 0.25, 'heard-time mapping is close to the audio clock (' + m + ')');
  // Tap Along: consistently late taps offer a device adjustment
  await page.evaluate(() => { location.hash = '#play-R6'; });
  await page.waitForSelector('.tap-pad');
  await setRange(page, '.tempo', 120);
  await page.click('[data-action="go"]');
  await page.evaluate(async () => {
    const d = TL.current.debug; const a = TL.app.audio; const wait = ms => new Promise(r => setTimeout(r, ms));
    while (d.phase() !== 'play') await wait(4);
    const t0 = d.t0(); const spb = d.spb(); const lat = d.latency();
    for (const o of TL.challenges.onsets(d.rounds[d.index()])) {
      const target = t0 + o.beat * spb + lat + 0.08;
      while (a.now() < target - 0.003) await wait(1);
      d.tap();
    }
    while (d.phase() !== 'idle') await wait(10);
  });
  const res = await page.evaluate(() => TL.current.debug.result());
  eq(res.tendency, 'late', 'late taps detected');
  assert(await page.isVisible('[data-action="adjust-timing"]'), 'adjust timing offered');
  await page.click('[data-action="adjust-timing"]');
  const off = (await S(page)).settings.tapOffset;
  assert(off > 0.06 && off < 0.1, 'offset saved (' + off + ')');
  // with the adjustment, the same late taps now land on time
  await page.click('[data-action="next-rhythm"]').catch(() => {});
  await page.click('[data-action="go"]');
  await page.evaluate(async () => {
    const d = TL.current.debug; const a = TL.app.audio; const wait = ms => new Promise(r => setTimeout(r, ms));
    while (d.phase() !== 'play') await wait(4);
    const t0 = d.t0(); const spb = d.spb(); const lat = d.latency();
    for (const o of TL.challenges.onsets(d.rounds[d.index()])) {
      const target = t0 + o.beat * spb + lat + 0.08;
      while (a.now() < target - 0.003) await wait(1);
      d.tap();
    }
    while (d.phase() !== 'idle') await wait(10);
  });
  eq((await page.evaluate(() => TL.current.debug.result())).tendency, 'centered', 'adjusted taps are centered');
  noErrors(page);
  await context.close();
});


test('beat grid painting: mouse drag, touch swipe paints a row, vertical swipe never toggles', async () => {
  let { context, page } = await newPage();
  await boot(page, { hash: '#play-R1' });
  await page.waitForSelector('.beatgrid');
  const first = await page.locator('.bg-cell[data-row="hat"][data-step="0"]').boundingBox();
  const last = await page.locator('.bg-cell[data-row="hat"][data-step="7"]').boundingBox();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2); await page.mouse.down();
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2, { steps: 20 }); await page.mouse.up();
  eq(await page.locator('.bg-cell[data-row="hat"].active').count(), 8, 'mouse drag paints the whole hi-hat row');
  await page.mouse.move(last.x + last.width / 2, last.y + last.height / 2); await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, { steps: 20 }); await page.mouse.up();
  eq(await page.locator('.bg-cell[data-row="hat"].active').count(), 0, 'dragging from a lit square erases');
  noErrors(page, 'mouse paint');
  await context.close();

  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  ({ context, page } = await newPage({ context: iphone }));
  await page.goto(BASE + '/index.html?seed=3#play-R1');
  await page.tap('#power-on');
  await page.waitForSelector('.beatgrid');
  await page.locator('.bg-row.row-hat').scrollIntoViewIfNeeded();
  const cdp = await context.newCDPSession(page);
  const touch = async (pts) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
    for (const p of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await page.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const f = await page.locator('.bg-cell[data-row="hat"][data-step="0"]').boundingBox();
  const l = await page.locator('.bg-cell[data-row="hat"][data-step="7"]').boundingBox();
  const y = f.y + f.height / 2; const pts = [];
  for (let i = 0; i <= 20; i++) pts.push({ x: f.x + f.width / 2 + (l.x - f.x) * i / 20, y });
  await touch(pts);
  eq(await page.locator('.bg-cell[data-row="hat"].active').count(), 8, 'a sideways touch swipe paints the row');
  await touch([{ x: f.x + f.width / 2, y: y }]);
  eq(await page.locator('.bg-cell[data-row="hat"][data-step="0"].active').count(), 0, 'a tap still toggles one square');
  const k = await page.locator('.bg-cell[data-row="kick"][data-step="2"]').boundingBox();
  await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(k.x + k.width / 2), y: Math.round(k.y + k.height / 2), yDistance: -250, gestureSourceType: 'touch', speed: 800 });
  await page.waitForTimeout(300);
  eq(await page.locator('.bg-cell[data-row="kick"].active').count(), 0, 'a vertical swipe does not toggle squares');
  // Note: headless Chromium does not scroll the page for synthesized touch gestures anywhere on
  // the page, so whether the page scrolls over the grid (touch-action: pan-y) needs a real device.
  noErrors(page, 'touch paint');
  await context.close();
});


test('gentle hints: after two misses the right key glows (Note Hunt, Interval Ladder, Scale Stairs)', async () => {
  const { context, page } = await seededPage(['C1', 'C2', 'C3', 'C4']);
  await boot(page, { hash: '#play-C1' });
  await page.waitForSelector('.keyboard');
  const t = await page.evaluate(() => TL.current.debug.targets[0]);
  const wrong = 60 + ((t.pc + 2) % 12);
  await key(page, wrong);
  eq(await page.locator('.key.mark-hint').count(), 0, 'no hint after one miss');
  await key(page, wrong);
  eq(await page.locator('.key.mark-hint').count(), 1, 'one key glows after two misses');
  const hinted = Number(await page.getAttribute('.key.mark-hint', 'data-midi'));
  eq(hinted % 12, t.pc, 'the glowing key is the target');
  assert(/glowing key/.test(await guideText(page)), 'guide points to the glow');
  await key(page, hinted);
  eq(await page.locator('.key.mark-hint').count(), 0, 'hint clears after a correct answer');
  await page.evaluate(() => { location.hash = '#play-C2'; });
  await page.waitForSelector('.challenge[data-challenge="C2"] .keyboard');
  const r = await page.evaluate(() => TL.current.debug.rounds[0]);
  await key(page, r.root + r.semitones + 2); await key(page, r.root + r.semitones + 2);
  eq(Number(await page.getAttribute('.key.mark-hint', 'data-midi')), r.root + r.semitones, 'interval answer glows');
  await page.evaluate(() => { location.hash = '#play-C5'; });
  await page.waitForSelector('.challenge[data-challenge="C5"] .keyboard');
  await key(page, 61); await key(page, 61);
  eq(Number(await page.getAttribute('.key.mark-hint', 'data-midi')), 62, 'next scale step glows');
  await key(page, 62);
  eq(await page.locator('.key.mark-hint').count(), 0, 'scale hint clears after the right step');
  await page.evaluate(() => { location.hash = '#play-C4'; });
  await page.waitForSelector('.challenge[data-challenge="C4"] .keyboard');
  const o = await page.evaluate(() => TL.current.debug.orders[0]);
  const wrongTriad = o.root === 2 ? [64, 67, 71] : [62, 65, 69]; // E minor or D minor: never the first order
  for (const m of wrongTriad) await key(page, m);
  await page.click('button:has-text("Clear keys")');
  for (const m of wrongTriad) await key(page, m);
  const glow = await page.$$eval('.key.mark-hint', els => els.map(e => Number(e.dataset.midi) % 12).sort((a, b) => a - b));
  const want = (o.quality === 'major' ? [0, 4, 7] : [0, 3, 7]).map(iv => (o.root + iv) % 12).sort((a, b) => a - b);
  eq(JSON.stringify(glow), JSON.stringify(want), 'Mood Swing glows the ordered chord after two wrong chords');
  noErrors(page);
  await context.close();
});


test('sandbox floating Stop button appears when the playing beat scrolls out of view', async () => {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const { context, page } = await newPage({ context: iphone });
  await page.goto(BASE + '/index.html?seed=3#sandbox');
  await page.tap('#power-on');
  await page.waitForSelector('.beatgrid');
  await page.tap('[data-action="play"]');
  await page.waitForTimeout(300);
  assert(await page.isHidden('.float-stop'), 'hidden while the main button is visible');
  await page.locator('.pads-box').scrollIntoViewIfNeeded();
  await page.waitForSelector('.float-stop', { state: 'visible' });
  await page.tap('.float-stop');
  await page.waitForFunction(() => !TL.current.debug.transport.playing);
  assert(await page.isHidden('.float-stop'), 'hidden again once stopped');
  await page.evaluate(() => { location.hash = '#hub'; });
  await page.waitForSelector('.hub-hero');
  eq(await page.locator('.float-stop').count(), 0, 'removed when leaving the Sandbox');
  noErrors(page);
  await context.close();
});


test('backup and restore: export, fresh profile restore survives restart, bad input keeps progress, undo', async () => {
  // Player A earns progress, then saves a backup file
  let { context, page } = await seededPage(['R1', 'R2', 'C1']);
  await boot(page, { hash: '#hub' });
  await page.click('button[aria-label="Settings"]');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#backup-save')]);
  assert(/^theory-lab-backup-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()), 'dated backup file name (' + download.suggestedFilename() + ')');
  const file = path.join(OUT, 'backup-test.json');
  await download.saveAs(file);
  const exported = JSON.parse(fs.readFileSync(file, 'utf8'));
  eq(exported.kind, 'theory-lab-backup', 'file is a Theory Lab backup');
  eq(exported.data.challenges.C1.done, true, 'backup holds progress');
  noErrors(page, 'export');
  await context.close();

  // Player B: a fresh profile with a little progress of its own
  ({ context, page } = await seededPage(['E1']));
  await boot(page, { hash: '#hub' });
  await page.click('button[aria-label="Settings"]');
  await page.click('#backup-restore');
  await page.waitForSelector('.restore-modal');
  assert(await page.isDisabled('#restore-confirm'), 'restore disabled until a valid backup is chosen');
  // garbage, then a future version: rejected, preview recomputed each time, progress untouched
  await page.fill('#restore-text', 'hello');
  assert(/could not be read/.test(await page.innerText('.restore-preview')), 'garbage explained');
  assert(await page.isDisabled('#restore-confirm'), 'still disabled for garbage');
  await page.fill('#restore-text', JSON.stringify({ kind: 'theory-lab-backup', schema: 9, data: exported.data }));
  assert(/newer version/.test(await page.innerText('.restore-preview')), 'future backup explained');
  eq((await S(page)).challenges.E1.done, true, 'existing progress untouched by rejected input');
  // the real file
  await page.setInputFiles('#restore-file', file);
  await page.waitForFunction(() => /Backup from/.test(document.querySelector('.restore-preview').innerText));
  assert(/3 of 24 challenges/.test(await page.innerText('.restore-preview')), 'preview summarises the backup');
  await page.click('#restore-confirm');
  await page.waitForSelector('.hub-hero');
  const st = await S(page);
  assert(st.challenges.R1.done && st.challenges.C1.done && !st.challenges.E1, 'backup progress replaced the old progress');
  // full restart keeps the restored progress
  await page.reload(); await page.click('#power-on'); await page.waitForSelector('.hub-hero');
  const after = await S(page);
  assert(after.challenges.R2.done && !after.challenges.E1, 'restored progress survives a restart');
  // undo brings back the replaced progress
  await page.click('button[aria-label="Settings"]');
  await page.click('#backup-undo');
  await page.click('#undo-confirm');
  await page.waitForSelector('.hub-hero');
  const undone = await S(page);
  assert(undone.challenges.E1 && undone.challenges.E1.done && !undone.challenges.R1, 'undo restored the earlier progress');
  noErrors(page, 'restore');
  await context.close();
});


test('two open tabs: an older tab never erases progress saved by another tab', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#play-R1' });
  const tab2 = await context.newPage();
  tab2.errors = []; tab2.on('pageerror', e => tab2.errors.push(e.message)); tab2.on('console', m => { if (m.type() === 'error') tab2.errors.push(m.text()); });
  await tab2.goto(BASE + '/index.html?seed=4#play-C1');
  await tab2.click('#power-on');
  await tab2.waitForSelector('.keyboard');
  // tab 1 finishes R1
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 130);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  // tab 2 (opened before R1 was finished) then finishes C1 and saves
  const targets = await tab2.evaluate(() => TL.current.debug.targets);
  const range = await tab2.evaluate(() => [TL.current.debug.kb.start, TL.current.debug.kb.end]);
  for (const t of targets) { let m = range[0]; while (m % 12 !== t.pc) m++; await tab2.click(`.keyboard .key[data-midi="${m}"]`); }
  await tab2.waitForFunction(() => TL.app.state().challenges.C1 && TL.app.state().challenges.C1.done);
  await tab2.waitForTimeout(200);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('theoryLab.save.v1')));
  assert(stored.challenges.R1 && stored.challenges.R1.done, 'R1 from tab 1 survived tab 2 saving');
  assert(stored.challenges.C1 && stored.challenges.C1.done, 'C1 from tab 2 saved');
  // tab 1 picked up tab 2's progress live
  await page.waitForFunction(() => TL.app.state().challenges.C1 && TL.app.state().challenges.C1.done);
  eq(await page.innerText('.star-num'), String(await page.evaluate(() => TL.progress.totalStars(TL.app.state()))), 'tab 1 star counter updated');
  // a deliberate reset in one tab is not undone by merging old progress back
  await page.keyboard.press('Escape').catch(() => {});
  noErrors(page, 'tab 1'); noErrors(tab2, 'tab 2');
  await context.close();
});

test('sandbox keeps saving after progress merges (live Sandbox settings stay connected)', async () => {
  const { context, page } = await newPage();
  await boot(page, { hash: '#sandbox' });
  await page.waitForSelector('.beatgrid');
  await setRange(page, '.sandbox-stage .tempo', 150);
  await page.waitForTimeout(600);
  await setRange(page, '.sandbox-stage .tempo', 166);
  await page.click('[data-padkey="F"]');
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('theoryLab.save.v1')).sandbox);
  eq(st.tempo, 166, 'second tempo change saved after an earlier save');
  eq(st.padKey, 'F', 'pad key saved');
  noErrors(page);
  await context.close();
});

test('single-file build runs from file:// and completes a challenge', async () => {
  const file = path.join(ROOT, 'dist', 'theory-lab.html');
  assert(fs.existsSync(file), 'dist/theory-lab.html exists (run npm run build)');
  const { context, page } = await newPage();
  await boot(page, { url: 'file://' + file, hash: '#/play/R1' });
  await page.waitForSelector('.beatgrid');
  for (const s of [0, 2, 4, 6]) await cell(page, 'kick', s);
  await setRange(page, '.tempo', 160);
  await page.click('[data-action="play"]');
  await waitComplete(page, 'R1');
  const external = await page.evaluate(() => [...document.querySelectorAll('script[src], link[href]')].map(e => e.src || e.href).filter(u => !u.startsWith('data:')));
  eq(external.length, 0, 'no external files referenced');
  noErrors(page, 'single file');
  await context.close();
});

// ================================================================ run
(async () => {
  const srv = await serve();
  BASE = 'http://127.0.0.1:' + srv.address().port;
  browser = await chromium.launch();
  let failed = 0;
  for (const t of tests) {
    if (ONLY && !t.name.toLowerCase().includes(ONLY.toLowerCase())) continue;
    const t0 = Date.now();
    try {
      await t.fn();
      results.push({ name: t.name, ok: true, ms: Date.now() - t0 });
      console.log('PASS  ' + t.name + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
    } catch (e) {
      failed++;
      results.push({ name: t.name, ok: false, error: e.message });
      console.log('FAIL  ' + t.name + '\n      ' + e.message.split('\n').join('\n      '));
    }
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'browser-results.json'), JSON.stringify(results, null, 2));
  console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
