// Saving, undo, backups and two open tabs, in real Chromium tabs through the real screens. Invented saves only.
// Run: node tests/browser/persistence.js   (TL_ROOT=<folder> tests another copy, TL_OLD=<folder> an earlier one to update from)
'use strict';
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const ROOT = path.resolve(process.env.TL_ROOT || path.join(__dirname, '..', '..'));
const ONLY = process.argv[2];
const K = 'theoryLab.save.v1';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/json' };
let root = ROOT, base, browser; const failed = []; let passed = 0; const errors = [];
const check = async (name, fn) => {
  if (ONLY && !name.includes(ONLY)) return;
  try { const d = await fn(); passed++; console.log('PASS  ' + name + (d ? '  (' + d + ')' : '')); } catch (e) { failed.push(name); console.log('FAIL  ' + name + ': ' + String(e.message).split('\n').slice(0, 5).join(' ').slice(0, 260)); }
};
const FULL = () => { if (location.protocol === 'about:') return; const real = Storage.prototype.setItem; window.__full = localStorage.getItem('test.full') === '1'; Storage.prototype.setItem = function (k, v) { if (window.__full && !/^test/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; };
/* save: changes the seeded save. extra: other keys. */
async function start({ tabs = 1, save, extra, full, raw, width = 1000 } = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width, height: 844 }, serviceWorkers: 'block' });
  await ctx.addInitScript(FULL);
  const first = await ctx.newPage(); await first.goto(base + '/index.html');
  const seeded = await first.evaluate(([k, src, more, text, isFull]) => {
    const s = TL.storage.defaultState(); s.challenges.R1 = { done: true, bonus: [false, false], plays: 1 }; s.settings.visual = true;
    if (src) new Function('s', src)(s);
    localStorage.setItem(k, text || JSON.stringify(s)); Object.entries(more || {}).forEach(([n, v]) => localStorage.setItem(n, v)); if (isFull) localStorage.setItem('test.full', '1');
    return localStorage.getItem(k);
  }, [K, save, extra, raw, full]);
  const pages = [];
  for (let i = 0; i < tabs; i++) { const p = i ? await ctx.newPage() : first; p.asked = 0; p.on('dialog', async (d) => { if (d.type() === 'beforeunload') p.asked++; await d.accept(); }); p.on('pageerror', (e) => errors.push(e.message)); await enter(p); pages.push(p); }
  return { ctx, pages, seeded };
}
async function enter(p) { await p.goto('about:blank'); await p.goto(base + '/index.html#/'); await p.click('#start-silent'); await p.waitForFunction(() => document.getElementById('splash').hidden); }
const disk = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), K);
const done = async (p) => Object.keys((await disk(p)).challenges).sort().join();
const complete = (p, id) => p.evaluate((x) => TL.app.game.complete(x), id);
const toast = (p, re) => p.waitForFunction((src) => [...document.querySelectorAll('#toasts > *')].some((t) => new RegExp(src).test(t.textContent)), re.source, { timeout: 6000 });
const settings = async (p) => { await p.evaluate(() => { document.querySelectorAll('.modal').forEach((m) => m.remove()); }); await p.keyboard.press('Escape'); await p.evaluate(() => { location.hash = '#hub'; }); await p.locator('#topbar button[aria-label*="ettings"]').click(); await p.waitForSelector('.settings-modal'); };
const reset = async (p) => { await settings(p); await p.click('#reset-progress'); await p.click('#reset-confirm'); };
/* Closes the tab as a person would. Returns how often the browser asked first. */
const close = async (p) => { const gone = p.waitForEvent('close', { timeout: 8000 }); await p.close({ runBeforeUnload: true }); await gone; return p.asked; };
const room = (p, yes) => p.evaluate((y) => { window.__full = !y; if (y) localStorage.removeItem('test.full'); }, yes);
(async () => {
  const server = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split(/[?#]/)[0]).replace(/^\/+/, '') || 'index.html', f = path.join(root, rel);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch(process.env.TL_BROWSER_EXECUTABLE ? { executablePath: process.env.TL_BROWSER_EXECUTABLE } : {});
  try {
    await check('two tabs saving as fast as they can, then both closed: the next visit has everything', async () => {
      let want = 0, have = 0;
      for (let round = 0; round < 12; round++) {
        const { ctx, pages } = await start({ tabs: 2 }); const at = Date.now() + 200;
        await Promise.all(pages.map((p, t) => p.evaluate(async ([from, tab]) => {
          while (Date.now() < from);
          for (let i = 0; i < 25; i++) { TL.app.state().achievements['t' + tab + '-' + i] = 1; TL.app.game.setSetting('counter', true); const s = TL.app.store, peek = s.peek(); if (peek) TL.storage.mergeInto(TL.app.state(), peek); s.save(TL.app.state()); if (i % 5 === 4 && i < 24) await new Promise((r) => setTimeout(r, 1)); }
        }, [at, t])));
        const next = await ctx.newPage(); await Promise.all(pages.map((p) => p.close())); await next.goto(base + '/index.html');
        const got = await next.evaluate(() => Object.keys(TL.app.state().achievements).filter((k) => /^t\d-/.test(k)).length); want += 50; have += got; await ctx.close();
      }
      assert.equal(have, want); return have + ' of ' + want;
    });
    await check('full when it opens: earlier progress is shown, the player is told, closing asks, and it saves once there is room', async () => {
      const { ctx, pages: [p] } = await start({ full: true });
      await toast(p, /no room to save right now/); assert.equal(await p.evaluate(() => !!TL.app.state().challenges.R1), true);
      await complete(p, 'C1'); await p.waitForSelector('.toast, #toasts > *'); assert.equal(await done(p), 'R1');
      await settings(p); assert.match(await p.locator('.settings').textContent(), /refused the last save/);
      const q = await ctx.newPage(); await q.goto(base + '/index.html'); await q.evaluate(() => { window.__full = false; localStorage.removeItem('test.full'); localStorage.setItem('theoryLab.save.v1.note.wake', '{}'); localStorage.removeItem('theoryLab.save.v1.note.wake'); });
      assert.equal(await p.evaluate(() => TL.app.store.onlyInThisTab()), true, 'still full in this tab');
      await room(p, true); await p.evaluate(() => TL.app.game.setSetting('labels', false)); await toast(p, /Saving works again/); assert.equal(await done(p), 'C1,R1'); assert.equal(await close(p), 0); await ctx.close();
    });
    await check('full and never any room: closing asks first', async () => {
      const { ctx, pages: [p] } = await start({ full: true }); await complete(p, 'C1'); await p.waitForTimeout(100); assert.equal(await close(p), 1); await ctx.close();
    });
    await check('nothing new, or everything stored: closing does not ask', async () => {
      let { ctx, pages: [p] } = await start(); assert.equal(await close(p), 0); await ctx.close();
      ({ ctx, pages: [p] } = await start()); await complete(p, 'C1'); await p.evaluate(() => TL.app.game.setSetting('volume', 0.3)); assert.equal(await close(p), 0);
      const q = await ctx.newPage(); await q.goto(base + '/index.html'); assert.equal(await done(q), 'C1,R1'); assert.equal((await disk(q)).settings.volume, 0.3); await ctx.close();
    });
    await check('reset while cut off, after another tab made progress: the reset stands and Undo brings back both tabs\' progress', async () => {
      const { ctx, pages: [p, q] } = await start({ tabs: 2 }); await room(p, false); await complete(p, 'C1'); await p.waitForTimeout(150);
      await q.evaluate(() => { TL.app.state().stats.notesPlayed = 99; }); await complete(q, 'M1'); await p.waitForTimeout(150);
      await reset(p); await toast(p, /only in this tab/); assert.equal(await done(p), 'M1,R1');
      await room(p, true); await p.evaluate(() => TL.app.game.setSetting('labels', false)); await p.waitForFunction((k) => !Object.keys(JSON.parse(localStorage.getItem(k)).challenges).length, K);
      await toast(q, /reset or restored in another tab/);
      await settings(p); await p.click('#backup-undo'); await p.click('#undo-confirm'); await toast(p, /Previous progress is back/);
      assert.equal(await done(p), 'C1,M1,R1'); assert.equal((await disk(p)).stats.notesPlayed, 99); await ctx.close();
    });
    await check('reset in one tab: the other says so, never writes its old progress back, and asks before closing only with something to lose', async () => {
      let { ctx, pages: [p, q] } = await start({ tabs: 2 }); await reset(p); await toast(q, /reset or restored in another tab/); assert.equal(await close(q), 0); await ctx.close();
      ({ ctx, pages: [p, q] } = await start({ tabs: 2 })); await reset(p); await complete(q, 'C1'); await q.waitForTimeout(500); assert.equal(await done(p), ''); assert.equal(await close(q), 1); assert.equal(await done(p), ''); await ctx.close();
    });
    await check('an undo copy from a newer version survives a reset, and can be opened from Settings', async () => {
      const text = JSON.stringify({ savedAt: 'x', data: { schema: 2, challenges: { Z9: { done: true } } } });
      const { ctx, pages: [p] } = await start({ extra: { [K + '.previous']: text } }); await reset(p); await toast(p, /Progress reset/); await settings(p);
      await p.click('#backup-unreadable'); assert.equal(await p.locator('.backup-text').first().inputValue(), text); await ctx.close();
    });
    await check('parts from a later version: kept through play, a backup file, and a restore on another device', async () => {
      const { ctx, pages: [p] } = await start({ save: 's.futureField={a:[1]}; s.challenges.NEW1={done:true}; s.settings.theme="dark";' });
      const has = (d) => assert.deepEqual([d.futureField, d.challenges.NEW1, d.settings.theme], [{ a: [1] }, { done: true }, 'dark']);
      await complete(p, 'C1'); await p.waitForTimeout(150); has(await disk(p)); await settings(p);
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#backup-save')]); const text = fs.readFileSync(await dl.path(), 'utf8'); has(JSON.parse(text).data); await ctx.close();
      const other = await start({ save: 's.challenges={};' }), n = other.pages[0]; await settings(n); await n.click('#backup-restore'); await n.fill('#restore-text', text); assert.equal(await n.locator('#restore-damaged').count(), 0);
      await n.click('#restore-confirm'); await toast(n, /Progress restored/); has(await disk(n)); assert.equal(await done(n), 'C1,NEW1,R1'); await other.ctx.close();
    });
    await check('damaged parts: the player is told, the rest works, and the exact original can be opened', async () => {
      const { ctx, pages: [p], seeded: raw } = await start({ save: 's.challenges.C1={done:true,bonus:[false,false],plays:"many"}; s.sandbox.pattern={kick:[true]};', width: 390 });
      await toast(p, /Some parts of your saved progress are damaged/); await complete(p, 'M1'); await p.waitForTimeout(150); await settings(p); await p.click('#backup-unreadable');
      assert.equal(await p.locator('.backup-text').first().inputValue(), raw); assert.equal(await p.locator('.backup-text').count(), 1); assert.equal(await done(p), 'C1,M1,R1');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); await ctx.close();
    });
    await check('restore: broken files change nothing, a partly damaged one says so, and undo works after reopening', async () => {
      const { ctx, pages: [p] } = await start(); const before = await p.evaluate((k) => localStorage.getItem(k), K); await settings(p); await p.click('#backup-restore');
      for (const [text, re] of [['{"schema":1,"challenges":[]}', /no challenge progress/], ['{"schema":1e400,"challenges":{}}', /newer version/], ['{"schema":"2","challenges":{}}', /newer version/], ['{half', /could not be read/]]) { await p.fill('#restore-text', text); assert.match(await p.locator('.restore-preview').textContent(), re); assert.equal(await p.locator('#restore-confirm').isDisabled(), true); }
      assert.equal(await p.evaluate((k) => localStorage.getItem(k), K), before);
      await p.fill('#restore-text', '{"kind":"theory-lab-backup","schema":1,"exportedAt":"nonsense","data":{"schema":1,"challenges":{"E1":{"done":true,"plays":"x"}}}}');
      assert.match(await p.locator('.restore-preview').textContent(), /damaged and will be left out/); assert.doesNotMatch(await p.locator('.restore-preview').textContent(), /Invalid Date/);
      await p.click('#restore-confirm'); await toast(p, /Progress restored/); assert.equal(await done(p), 'E1'); await enter(p); await settings(p); await p.click('#backup-undo'); await p.click('#undo-confirm'); await toast(p, /Previous progress is back/); assert.equal(await done(p), 'R1'); await ctx.close();
    });
    await check('larger text chosen in one tab is not undone when the other tab saves', async () => {
      const { ctx, pages: [p, q] } = await start({ tabs: 2 }); await settings(q); await q.getByText('Larger text').click(); await q.waitForTimeout(600); assert.equal((await disk(q)).settings.bigText, true);
      await complete(p, 'C1'); await p.waitForTimeout(150); assert.equal((await disk(p)).settings.bigText, true); await ctx.close();
    });
    await check('safety notes are gone a few seconds after the last save', async () => {
      const { ctx, pages: [p] } = await start(); await complete(p, 'C1'); const count = () => p.evaluate((k) => Object.keys(localStorage).filter((x) => x.startsWith(k + '.note.')).length, K); await p.waitForTimeout(700); assert.equal(await count(), 1); await p.waitForTimeout(4600); assert.equal(await count(), 0); await ctx.close();
    });
    if (process.env.TL_OLD) await check('a game installed for offline play receives this version, and keeps its progress', async () => {
      root = path.resolve(process.env.TL_OLD); const ctx = await browser.newContext(), p = await ctx.newPage(); await p.goto(base + '/index.html'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(1500);
      await p.evaluate(([k]) => { const s = TL.storage.defaultState(); s.challenges.R1 = { done: true, bonus: [false, false], plays: 1 }; localStorage.setItem(k, JSON.stringify(s)); }, [K]);
      root = ROOT; await p.reload(); await p.waitForTimeout(2500); await p.reload(); await p.waitForTimeout(500);
      assert.equal(await p.evaluate(() => typeof TL.app.store.atRisk), 'function'); assert.equal(await p.evaluate(() => !!TL.app.state().challenges.R1), true);
      await ctx.setOffline(true); await p.reload(); assert.equal(await p.evaluate(() => typeof TL.app.store.atRisk), 'function'); await ctx.close();
    });
    root = ROOT;
    // The December 14 repairs, joined with the later save repairs (1.2.4).
    await check('an unreadable save: the notice opens the exact text at once', async () => {
      const { ctx, pages: [p] } = await start({ raw: '{"schema":1,"cut' });
      await toast(p, /could not be read/); await p.click('.toast-action');
      await p.waitForFunction(() => [...document.querySelectorAll('.modal, [role="dialog"]')].some((m) => (m.textContent + [...m.querySelectorAll('textarea')].map((x) => x.value).join('')).includes('{"schema":1,"cut')), null, { timeout: 6000 });
      await ctx.close();
    });
    await check('a new win in one tab shows on the other tab\'s hub without a reload, and is not celebrated twice', async () => {
      const { ctx, pages: [a, b] } = await start({ tabs: 2 }); const stars = () => b.evaluate(() => document.querySelector('.topbar, header').textContent.replace(/\s+/g, ' '));
      await b.evaluate(() => { document.querySelectorAll('#toasts > *').forEach((x) => x.remove()); }); const before = await stars();
      await complete(a, 'C1'); await b.waitForFunction((x) => document.querySelector('.topbar, header').textContent.replace(/\s+/g, ' ') !== x, before, { timeout: 6000 });
      assert.equal(await b.evaluate(() => [...document.querySelectorAll('#toasts > *')].filter((x) => /unlock/i.test(x.textContent)).length), 0); await ctx.close();
    });
    await check('a new player whose device asks for less motion starts with Reduce motion on, and can turn it off', async () => {
      const ctx = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' }); const p = await ctx.newPage(); await enter(p);
      assert.equal(await p.evaluate(() => TL.app.state().settings.calm), true); await p.evaluate(() => { TL.app.game.setSetting('calm', false); TL.app.store.save(TL.app.state()); });
      await enter(p); assert.equal(await p.evaluate(() => TL.app.state().settings.calm), false); await ctx.close();
    });
    await check('no page errors', async () => assert.deepEqual(errors, []));
    console.log(failed.length ? 'FAILED ' + failed.length + ': ' + failed.join(' | ') : 'ALL ' + passed + ' PASS');
  } finally { await browser.close(); server.close(); }
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message); process.exit(1); });
