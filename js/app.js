/* Theory Lab — app shell: boot, power-up screen, router, hub, lab menus, challenge frame,
 * completion, trophies, settings, saving and error handling. */
(function (root) {
  'use strict';
  // Do not open or reconcile a save with only part of the game loaded.
  var deps = root.TL, sheet = root.document.querySelector('link[rel="stylesheet"][href="css/styles.css"]');
  if (!deps || !deps.theory || !deps.challenges || !deps.progress || !deps.storage ||
      !deps.AudioEngine || !deps.art || !deps.ui || !deps.widgets || !deps.labs ||
      !deps.labs.rhythm || !deps.labs.chord || !deps.labs.ear || !deps.labs.melody ||
      !deps.labs.sandbox || (sheet && !root.getComputedStyle(root.document.documentElement).getPropertyValue('--sky'))) return;
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var P = TL.progress; var S = TL.storage;
  var ui = TL.ui; var h = ui.h; var art = TL.art; var doc = root.document;

  var HOSTS = { rhythm: 'tock', chord: 'octavia', ear: 'echo', melody: 'wren', sandbox: 'fizz' };
  var LAB_ICONS = { rhythm: '🥁', chord: '🎹', ear: '👂', melody: '🎼' };
  var VERSION = S.GAME_VERSION;

  // ---------------------------------------------------------------- state & saving
  function safeLocalStorage() { try { return root.localStorage; } catch (e) { return null; } }
  var store = S.createStore(safeLocalStorage());
  var state = store.load();
  var loadStatus = store.status();
  var damagedParts = store.hasDamagedParts();
  // A brand-new player whose device asks for reduced motion starts with Reduce motion on.
  // Only on the first run, so a player can still turn it off in Settings and keep that choice.
  if ((loadStatus === 'new' || loadStatus === 'unavailable') && !state.settings.calm) {
    try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) state.settings.calm = true; } catch (e) { /* ignore */ }
  }
  var audio = new TL.AudioEngine();
  audio.setVolume(state.settings.volume);
  var muted = false;
  var pressOff = false; // was the sound off when the finger or key went down? The same press wakes it before the click arrives
  var saveTimer = null;
  var warnedNewerSave = false;
  function blockNewerSave() {
    if (store.newerSaveText() === null) return false;
    if (!warnedNewerSave) {
      warnedNewerSave = true;
      ui.toast('Your save is from a newer version of Theory Lab. Open that version to continue saving. Settings can export the saved copy.', { icon: '⚠', ms: 9000 });
    }
    return true;
  }

  var warnedReplacement = false;
  function blockSave() {
    if (blockNewerSave()) return true;
    if (!store.wasReplaced()) return false;
    if (!warnedReplacement) {
      warnedReplacement = true;
      ui.toast('Progress was reset or restored in another tab. Reload to save again, or export a backup to keep this tab’s progress.', { icon: '⚠', ms: 9000 });
    }
    return true;
  }

  var warnedSaveFailure = false;
  var retrySave = null, retryDelay = 600;
  function retryDetached() {
    if (retrySave || !store.onlyInThisTab()) return;
    retrySave = setTimeout(function () {
      retrySave = null;
      if (store.onlyInThisTab()) saveNow();
    }, retryDelay);
    retryDelay = Math.min(30000, retryDelay * 2);
  }
  var provisional = null;
  // A score calculated while storage was inaccessible is not authoritative.
  // Discard only its provisional effects when another tab scored that day.
  function reconcileDaily(stored) {
    if (!provisional || stored.daily.lastDate < provisional.key) return;
    state.daily = provisional.before;
    provisional.badges.forEach(function (id) {
      if (!stored.achievements[id]) delete state.achievements[id];
    });
    provisional = null;
  }
  /** Normal saves union progress from open tabs that loaded the same save generation. */
  function saveNow() {
    clearTimeout(saveTimer); saveTimer = null;
    if (blockSave()) return;
    var stored = store.peek();
    if (stored) {
      // Stars merged from another tab were already celebrated there; never toast their unlocks again. A star just earned in
      // this tab still is to be: only the difference the merge makes is counted here.
      var mine = P.totalStars(state);
      reconcileDaily(stored);
      S.mergeInto(state, stored);
      rewardedStars += P.totalStars(state) - mine;
    }
    var onlyHere = store.onlyInThisTab();
    if (store.save(state)) {
      clearTimeout(retrySave); retrySave = null; retryDelay = 600;
      provisional = null;
      if (onlyHere) ui.toast('Saving works again. Everything from this visit is now saved on this device.', { icon: '✓', ms: 6000 });
      warnedSaveFailure = false;
      mentionOtherProgress();
    } else if (!blockSave() && !warnedSaveFailure) {
      warnedSaveFailure = true;
      ui.toast(store.recoveryBlocked() ?
        'Saved progress could not be set aside, so saving is paused to protect it. Settings can show the unreadable copy and export your current progress.' :
        'Progress could not be saved on this device. Use Settings to make a backup.', { icon: '⚠', ms: 9000 });
    }
    retryDetached();
  }
  /** A reset or restore never drops what another tab saved in the meantime: it is in the undo copy. */
  function mentionOtherProgress() {
    if (store.tookOtherProgress()) ui.toast('Another tab had saved newer progress. It is in the safety copy: Settings, then Undo last restore or reset.', { icon: 'ℹ', ms: 9000 });
  }
  function replaceProgress(next) {
    if (blockSave()) return false;
    if (!store.replace(next, state)) {
      if (!blockSave()) ui.toast('Progress could not be changed. Your saved progress was kept.', { icon: '⚠', ms: 6000 });
      return false;
    }
    clearTimeout(saveTimer); saveTimer = null;
    provisional = null;
    state = next; rememberLab(null);
    rewardedStars = P.totalStars(state);
    applyPrefs();
    audio.setVolume(muted ? 0 : state.settings.volume);
    mentionOtherProgress();
    if (store.onlyInThisTab()) ui.toast('This browser has no room to save that yet, so it is only in this tab. Keep the tab open, or make a backup.', { icon: '⚠', ms: 9000 });
    return true;
  }
  function saveSoon() { if (!saveTimer) saveTimer = setTimeout(saveNow, 400); }
  doc.addEventListener('visibilitychange', function () {
    if (doc.visibilityState !== 'hidden') return;
    if (TL.Transport && TL.Transport.stopAll) TL.Transport.stopAll('hidden'); // loops stutter in a background tab
    if (saveTimer || store.onlyInThisTab()) saveNow();
  });
  root.addEventListener('pagehide', function () { if (saveTimer || store.onlyInThisTab()) saveNow(); });
  // Clear the store's short-lived safety notes once they have done their job.
  var tidyTimer = null;
  function tidyLater() {
    clearTimeout(tidyTimer);
    tidyTimer = setTimeout(function () { if (store.tidy()) tidyLater(); }, S.NOTE_MS + 500);
  }
  store.onNote = tidyLater; tidyLater();
  // Progress that is stored nowhere else would be lost by closing the page, so let the browser ask first.
  root.addEventListener('beforeunload', function (e) {
    if (saveTimer || store.onlyInThisTab()) saveNow();
    if (store.atRisk(state)) { e.preventDefault(); e.returnValue = ''; }
  });

  function ensureRecord(id) {
    if (!state.challenges[id]) state.challenges[id] = { done: false, bonus: [false, false], plays: 0 };
    return state.challenges[id];
  }

  // While a completion screen is open, rewards are listed inside it instead of piling up as toasts.
  var rewardSink = null;
  function notify(text, icon, ms) {
    if (rewardSink && doc.body.contains(rewardSink)) {
      rewardSink.appendChild(h('li', {}, h('span', { class: 'reward-icon', 'aria-hidden': 'true' }, icon), h('span', {}, text)));
      rewardSink.parentNode.hidden = false;
      ui.announce(text); // added after the window opened, so screen readers would not hear it otherwise
      return;
    }
    ui.toast(text, { icon: icon, kind: 'gold', ms: ms });
  }
  function checkAchievements() {
    P.newAchievements(state).forEach(function (id, i) {
      var a = P.achievement(id);
      state.achievements[id] = Date.now();
      setTimeout(function () {
        if (!state.achievements[id] || (provisional && provisional.badges.indexOf(id) >= 0)) return;
        notify('Achievement: ' + a.title, a.icon); audio.sfx('unlock');
      }, rewardSink ? 0 : 400 + i * 700);
    });
    saveSoon();
  }
  // A second renderer can still see yesterday's localStorage immediately after
  // an exclusive transaction. Retain one expiring receipt, never a second save.
  function dailyFallback(key, commit) {
    var request;
    try { request = root.indexedDB.open(S.KEY + '.daily-queue', 1); }
    catch (e) { commit(); return; }
    request.onupgradeneeded = function () { request.result.createObjectStore('queue'); };
    request.onerror = request.onblocked = commit;
    request.onsuccess = function () {
      var db = request.result;
      try {
        var tx = db.transaction('queue', 'readwrite');
        tx.onabort = commit;
        var queue = tx.objectStore('queue');
        queue.get(0).onsuccess = function (event) {
          var prior = event.target.result, generation = store.generation();
          var now = Date.now();
          if (prior && prior.day === key && prior.generation === generation &&
              prior.at <= now && now - prior.at < S.NOTE_MS) {
            commit(true);
          } else if (commit()) {
            queue.put({ day: key, generation: generation, at: now }, 0);
          }
        };
      } catch (e) { commit(); }
      finally { db.close(); }
    };
  }
  // Score at submission, never from the dismissible result animation. Serialize
  // cooperating tabs where available; pagehide also flushes a queued submission.
  function submitDaily(key, score, settled) {
    var owner = state, finished = false;
    function commit(alreadyScored) {
      if (finished) return;
      finished = true;
      root.removeEventListener('pagehide', commit);
      if (owner !== state || blockSave()) { settled(false); return; }
      var saved = store.peek();
      if (saved) { reconcileDaily(saved); S.mergeInto(state, saved); }
      if (alreadyScored === true || state.daily.lastDate >= key) { settled(false); return; }
      provisional = { key: key, before: state.daily, badges: [] };
      state.daily = P.applyDaily(state.daily, key, score);
      provisional.badges = P.newAchievements(state).filter(function (id) { return id === 'daily-perfect' || id === 'daily-3'; });
      checkAchievements();
      saveNow();
      settled(true);
      if (!/^#\/?daily/.test(root.location.hash)) refreshQuietly();
      return !provisional && store.isPersistent();
    }
    root.addEventListener('pagehide', commit);
    try {
      if (root.navigator.locks) {
        root.navigator.locks.request(S.KEY + '.daily', commit).catch(function (err) {
          if (finished) throw err;
          dailyFallback(key, commit);
        });
        return;
      }
    } catch (e) { /* local files or a restricted browser may deny locks */ }
    dailyFallback(key, commit);
  }
  var rewardedStars = P.totalStars(state); // stars already celebrated, so unlocks never toast twice
  function rewardCheck() {
    var now = P.totalStars(state);
    var prevStars = rewardedStars;
    rewardedStars = Math.max(rewardedStars, now);
    updateTopbar();
    if (now <= prevStars) return;
    P.INSTRUMENTS.concat(P.KITS).forEach(function (item) {
      if (item.stars > prevStars && item.stars <= now && item.stars > 0) notify('New Sandbox sound unlocked: ' + item.name, '🔓');
    });
    var a = P.rankFor(prevStars); var b = P.rankFor(now);
    if (b.index > a.index) notify('Rank up! You are now a ' + b.name + '.', '🎓', 4500);
    updateTopbar();
  }

  var currentFrame = null;
  /* The lab of the challenge finished last. Remembered in this browser, apart from the save, so "Next up" is still the same
   *  after a reload (1.2.6). Without it the hub starts again from its own order; nothing else depends on it. */
  var LAST_LAB_KEY = 'theoryLab.lastLab';
  var lastLab = null;
  try { lastLab = root.localStorage.getItem(LAST_LAB_KEY); } catch (e) { /* no storage: this visit only */ }
  if (P.LAB_IDS.indexOf(lastLab) < 0) lastLab = null;
  function rememberLab(lab) {
    lastLab = lab;
    try { if (lab) root.localStorage.setItem(LAST_LAB_KEY, lab); else root.localStorage.removeItem(LAST_LAB_KEY); } catch (e) { /* ignore */ }
  }
  var completing = null; // challenge id whose completion screen is about to show
  var earned = null; // a challenge recorded as finished whose window has not been shown yet (see game.earn)
  // Open views listen for setting changes so Settings can apply them live, without
  // re-mounting (and restarting) a challenge. The list is cleared on every route.
  var settingListeners = [];
  function notifySetting(k, v) {
    settingListeners.slice().forEach(function (fn) { try { fn(k, v); } catch (e) { if (root.console) console.error(e); } });
  }
  var game = {
    state: function () { return state; },
    settings: function () { return state.settings; },
    setSetting: function (k, v) { state.settings[k] = v; saveSoon(); notifySetting(k, v); },
    onSetting: function (fn) { settingListeners.push(fn); },
    isMuted: function () { return muted; },
    saveSoon: saveSoon,
    notePlayed: function (where) {
      state.stats.notesPlayed++;
      if (where === 'sandbox') { state.stats.sandboxNotes++; if (state.stats.sandboxNotes === 100) checkAchievements(); }
      saveSoon();
    },
    stat: function (k, d) { state.stats[k] = (state.stats[k] || 0) + d; saveSoon(); checkAchievements(); },
    flag: function (k) { if (!state.stats[k]) { state.stats[k] = true; saveNow(); checkAchievements(); } },
    chordFound: function (name, quality) {
      if (state.stats.chordsFound.indexOf(name) < 0) { state.stats.chordsFound.push(name); saveSoon(); }
      if (quality === 'diminished' || quality === 'augmented') game.flag('oddChord');
      checkAchievements();
    },
    dailyDone: submitDaily,
    earStreak: function (n) { if (n > state.stats.earBestStreak) { state.stats.earBestStreak = n; checkAchievements(); } },
    bonus: function (id, i) {
      var rec = ensureRecord(id);
      if (rec.bonus[i]) return false;
      var prev = P.totalStars(state);
      rec.bonus[i] = true;
      saveNow();
      setTimeout(function () {
        if (completing === id) return; // the completion screen already lists it
        ui.toast(rec.done ? 'Bonus goal reached: +1 star!' : 'Bonus goal reached! It counts as a star when you finish.', { icon: '★', kind: 'gold' });
        audio.sfx('unlock');
      }, 90);
      if (currentFrame && currentFrame.id === id) currentFrame.refresh();
      rewardCheck(prev); checkAchievements();
      return true;
    },
    /** Records a finished challenge at once. Where a closing song plays first, this comes before it, so leaving during the
     *  song loses nothing; complete() then only shows the window (1.2.7). */
    earn: function (id) {
      if (earned && earned.id === id) return earned;
      var rec = ensureRecord(id);
      rememberLab(C.get(id).lab); // Continue on the hub stays in this lab, after a reload as well
      completing = id;
      earned = { id: id, first: !rec.done };
      rec.done = true; rec.plays++;
      checkAchievements();
      saveNow();
      return earned;
    },
    complete: function (id) {
      var prev = P.totalStars(state);
      var first = game.earn(id).first, frame = currentFrame;
      earned = null;
      // Wait a moment so bonus goals reached in the same instant show on the completion screen.
      setTimeout(function () {
        if (currentFrame && currentFrame === frame && currentFrame.id === id) { currentFrame.refresh(); showCompletion(id, first); }
        rewardCheck(prev); checkAchievements();
        setTimeout(function () { if (completing === id) completing = null; }, 300);
      }, 60);
    }
  };

  // ---------------------------------------------------------------- topbar
  var starCount = null; var soundBtn = null;
  function updateTopbar() {
    if (starCount) starCount.textContent = String(P.totalStars(state));
    if (soundBtn) {
      var on = audio.canPlay() && !muted;
      soundBtn.innerHTML = on ? '🔊' : '🔇';
      soundBtn.setAttribute('aria-label', on ? 'Sound on. Tap to mute.' : 'Sound off. Tap to turn sound on.');
      soundBtn.classList.toggle('off', !on);
    }
  }
  /* The top bar stays on screen, so whatever the keyboard reaches must stop below it, not under it (1.2.5). Its height changes with
     the window and the text size, so it is measured. */
  function keepBelowTopbar(bar) {
    function set() { doc.documentElement.style.scrollPaddingTop = (bar.offsetHeight ? bar.offsetHeight + 10 : 0) + 'px'; }
    if (root.ResizeObserver) new root.ResizeObserver(set).observe(bar);
    root.addEventListener('resize', set);
    set();
  }
  function buildTopbar() {
    var bar = doc.getElementById('topbar');
    if (!buildTopbar.kept) { buildTopbar.kept = true; keepBelowTopbar(bar); }
    ui.clear(bar);
    starCount = h('span', { class: 'star-num' }, '0');
    soundBtn = h('button', { type: 'button', class: 'icon-btn sound-btn', onclick: toggleSound });
    bar.appendChild(h('a', { href: '#hub', class: 'brand', 'aria-label': 'Theory Lab home' }, h('span', { class: 'brand-logo', html: art.logo() }), h('span', { class: 'brand-name' }, 'Theory Lab')));
    bar.appendChild(h('div', { class: 'top-right' },
      h('a', { href: '#trophies', class: 'star-pill', 'aria-label': 'Stars and trophies' }, h('span', { 'aria-hidden': 'true' }, '★'), starCount),
      soundBtn,
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Settings', onclick: openSettings }, '⚙')));
    updateTopbar();
  }
  function toggleSound() {
    var wasOff = pressOff; pressOff = false;
    if (!audio.canPlay() || wasOff) {
      audio.unlock().then(function (ok) {
        muted = false; audio.setVolume(state.settings.volume); updateTopbar(); notifySetting('muted', false);
        ui.toast(ok ? 'Sound is on.' : 'Sound could not start. Check your volume and silent switch, then try again.', { icon: ok ? '🔊' : '⚠' });
        if (ok) audio.sfx('power');
      });
      return;
    }
    muted = !muted;
    audio.setVolume(muted ? 0 : state.settings.volume);
    updateTopbar();
    notifySetting('muted', muted);
  }
  audio.onChange(updateTopbar);

  // ---------------------------------------------------------------- views
  var view = null; var cleanups = []; var quietRoute = false;
  function runCleanups() {
    cleanups.forEach(function (fn) { try { fn(); } catch (e) { if (root.console) console.error(e); } });
    cleanups = []; currentFrame = null; settingListeners = [];
    if (earned) { earned = null; completing = null; setTimeout(function () { rewardCheck(); checkAchievements(); }, 60); } // left during its closing song
    audio.cancelAll();
  }
  function go(hash) { if (root.location.hash === hash) route(); else root.location.hash = hash; }
  function route() {
    pendingRefresh = false;
    ui.closeAllModals();
    runCleanups();
    var hash = root.location.hash || '#hub';
    var parts = hash.replace(/^#\/?/, '').split(/[\/-]/);
    ui.clear(view);
    if (!quietRoute) { view.scrollTop = 0; try { root.scrollTo(0, 0); } catch (e) { /* ignore */ } }
    try {
      if (parts[0] === 'lab' && C.LABS[parts[1]]) renderLab(parts[1]);
      else if (parts[0] === 'play' && C.get(parts[1])) renderChallenge(parts[1]);
      else if (parts[0] === 'sandbox') renderSandbox();
      else if (parts[0] === 'trophies') renderTrophies();
      else if (parts[0] === 'daily') renderDaily();
      else if (parts[0] === 'notebook') renderNotebook();
      else renderHub();
    } catch (err) {
      showError(err);
    }
    updateTopbar();
    var heading = view.querySelector('h1, h2');
    if (heading && !quietRoute) { heading.setAttribute('tabindex', '-1'); try { heading.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  /** What the menu screens show: when it changes after another tab saves, they are redrawn. */
  function progressSignature() {
    return [P.totalStars(state), P.doneCount(state), Object.keys(state.achievements).length,
      state.daily.lastDate, state.daily.lastScore, state.daily.streak, state.stats.chordsFound.length, lastLab].join('|');
  }
  /** Redraws a menu screen (hub, lab list, notebook, trophies) in place after a cross-tab merge.
   *  A challenge, the Sandbox or the Daily Experiment is never re-mounted mid-round, and an open
   *  window is left alone. Scroll position and keyboard focus stay where they were. */
  var pendingRefresh = false;
  function refreshQuietly() {
    if (/^#\/?(play|sandbox|daily)/.test(root.location.hash)) return;
    if (ui.modalOpen()) { pendingRefresh = true; return; }
    var y = root.pageYOffset || 0;
    var a = doc.activeElement; var mark = null;
    if (a && a !== view && view.contains(a)) {
      ['href', 'data-term', 'data-challenge', 'id'].some(function (k) { var v = a.getAttribute(k); if (v) mark = [k, v]; return !!v; });
    }
    quietRoute = true;
    try { route(); } finally { quietRoute = false; }
    try { root.scrollTo(0, y); } catch (e) { /* ignore */ }
    if (mark) {
      var same = Array.prototype.filter.call(view.querySelectorAll('[' + mark[0] + ']'), function (el) { return el.getAttribute(mark[0]) === mark[1]; })[0];
      if (same) { try { same.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }
  function showError(err) {
    if (root.console) console.error(err);
    ui.clear(view);
    view.appendChild(h('section', { class: 'panel error-card' },
      h('div', { class: 'error-art', html: art.character('fizz', 'oops') }),
      h('h2', {}, 'Oops, a beaker tipped over.'),
      h('p', {}, 'Something went wrong while opening this part of the lab. Your progress is saved.'),
      h('a', { class: 'btn btn-primary', href: '#hub' }, 'Back to the lab')));
  }

  function starsRow(n, max, cls) {
    var row = h('span', { class: 'stars ' + (cls || ''), 'aria-label': n + ' of ' + max + ' stars' });
    for (var i = 0; i < max; i++) row.appendChild(h('span', { class: 'star' + (i < n ? ' on' : ''), 'aria-hidden': 'true' }, i < n ? '★' : '☆'));
    return row;
  }

  // ---- hub
  function renderHub() {
    var stars = P.totalStars(state); var rank = P.rankFor(stars);
    var sugg = P.nextSuggestion(state, lastLab);
    var doneAll = P.doneCount(state);
    var msg;
    if (!state.seenIntro) {
      msg = 'Welcome to Theory Lab! I’m Fizz, your lab assistant. Every station here teaches music by letting you mess with sound. Start anywhere: there’s no wrong order, and no penalty for wrong answers.';
      state.seenIntro = true; saveSoon();
    } else if (stars === P.MAX_STARS) msg = 'Every challenge complete.';
    else if (doneAll === C.LIST.length) msg = 'Every challenge complete. Hunt down the remaining bonus stars, or go make noise in the Sandbox.';
    else msg = 'Welcome back, ' + rank.name + '. ' + (sugg ? 'Next up: ' + sugg.id + ', ' + sugg.title + '.' : '');
    var guide = new ui.Guide('fizz', doneAll ? 'excited' : 'happy', msg);
    var next = rank.next;
    var pct = next ? Math.round((stars - P.RANKS[rank.index].stars) / (next.stars - P.RANKS[rank.index].stars) * 100) : 100;
    view.appendChild(h('section', { class: 'hub-hero' },
      h('div', { class: 'hub-scene', 'aria-hidden': 'true', html: art.hubScene() }),
      h('h1', { class: 'hub-title' }, 'Theory Lab', h('span', { class: 'version-tag' }, 'v' + VERSION.replace(/\.0$/, ''))),
      h('p', { class: 'hub-sub' }, 'Learn music theory by experimenting with sound.'),
      guide.el,
      h('div', { class: 'hub-stats' },
        h('div', { class: 'rank-box' },
          h('span', { class: 'mini-label' }, 'Rank'), h('strong', { class: 'rank-name' }, rank.name),
          h('div', { class: 'rank-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': 'Progress to next rank' }, h('span', { style: { width: pct + '%' } })),
          h('span', { class: 'rank-next' }, next ? (next.stars - stars) + ' more ★ to ' + next.name : 'Top rank reached')),
        h('div', { class: 'stat-box' }, h('span', { class: 'mini-label' }, 'Stars'), h('strong', {}, stars + ' / ' + P.MAX_STARS)),
        h('div', { class: 'stat-box' }, h('span', { class: 'mini-label' }, 'Challenges'), h('strong', {}, doneAll + ' / ' + C.LIST.length)),
        sugg ? h('a', { class: 'btn btn-primary continue-btn', href: '#play-' + sugg.id }, (doneAll ? 'Continue: ' : 'Start: ') + sugg.title + ' →') : null)));

    var grid = h('div', { class: 'stations' });
    P.LAB_IDS.forEach(function (lab) {
      var L = C.LABS[lab];
      grid.appendChild(h('a', { class: 'station-card lab-' + lab, href: '#lab-' + lab },
        h('div', { class: 'station-pic', html: art.station(lab) }),
        h('div', { class: 'station-body' },
          h('h2', { class: 'station-name' }, L.name),
          h('p', { class: 'station-blurb' }, L.blurb),
          h('div', { class: 'station-meta' }, h('span', {}, P.doneCount(state, lab) + ' / ' + C.byLab(lab).length + ' done'), starsRow(P.labStars(state, lab), C.byLab(lab).length * 3, 'small')))));
    });
    grid.appendChild(h('a', { class: 'station-card lab-sandbox', href: '#sandbox' },
      h('div', { class: 'station-pic', html: art.station('sandbox') }),
      h('div', { class: 'station-body' },
        h('h2', { class: 'station-name' }, 'Sandbox'),
        h('p', { class: 'station-blurb' }, 'Free experiment mode. Loop beats, play the keyboard and build chords with no goals at all.'),
        h('div', { class: 'station-meta' }, h('span', {}, 'Always open'), h('span', {}, unlockedCount() + ' sounds unlocked')))));
    view.appendChild(grid);
    var today = P.dateKey(); var playedToday = state.daily.lastDate === today;
    view.appendChild(h('a', { class: 'daily-card', href: '#daily' },
      h('span', { class: 'daily-icon', 'aria-hidden': 'true' }, '\uD83D\uDCC5'),
      h('span', { class: 'daily-body' },
        h('strong', { class: 'daily-title' }, 'Daily Experiment'),
        h('span', { class: 'daily-sub' }, playedToday
          ? 'Done today: ' + state.daily.lastScore + ' of 6. Streak: ' + state.daily.streak + (state.daily.streak === 1 ? ' day' : ' days') + '. Practice again or come back tomorrow.'
          : 'Six mixed puzzles, new every day.' + (state.daily.streak ? ' Streak: ' + state.daily.streak + (state.daily.streak === 1 ? ' day' : ' days') + '.' : ''))),
      h('span', { class: 'daily-go' }, playedToday ? 'Practice \u2192' : 'Play today \u2192')));
    view.appendChild(h('div', { class: 'hub-links' },
      h('a', { class: 'btn btn-ghost', href: '#notebook' }, '\uD83D\uDCD3 Lab notebook'),
      h('a', { class: 'btn btn-ghost', href: '#trophies' }, '🏆 Trophy shelf'),
      h('button', { type: 'button', class: 'btn btn-ghost', onclick: openHowTo }, '❓ How to play'),
      h('button', { type: 'button', class: 'btn btn-ghost', onclick: openSettings }, '⚙ Settings')));
  }
  function unlockedCount() {
    var s = P.totalStars(state);
    return P.INSTRUMENTS.concat(P.KITS).filter(function (x) { return s >= x.stars; }).length;
  }

  // ---- lab menu
  function renderLab(lab) {
    var L = C.LABS[lab];
    var guide = new ui.Guide(HOSTS[lab], 'happy', labGreeting(lab));
    view.appendChild(h('section', { class: 'lab-head lab-' + lab },
      h('a', { class: 'back', href: '#hub' }, '← Lab hub'),
      h('div', { class: 'lab-banner station-pic', 'aria-hidden': 'true', html: art.station(lab) }),
      h('h1', { class: 'lab-title' }, h('span', { 'aria-hidden': 'true' }, LAB_ICONS[lab] + ' '), L.name),
      h('p', { class: 'lab-blurb' }, L.blurb),
      guide.el));
    var list = h('ol', { class: 'challenge-list' });
    C.byLab(lab).forEach(function (c) {
      var rec = P.record(state, c.id);
      var unlocked = P.isUnlocked(state, c.id);
      var inner = [
        h('span', { class: 'ch-code' }, c.id),
        h('span', { class: 'ch-body' }, h('strong', { class: 'ch-title' }, c.title), h('span', { class: 'ch-tag' }, unlocked ? c.tagline : 'Locked: finish ' + C.byLab(lab)[c.n - 2].title + ' first.')),
        h('span', { class: 'ch-side' }, unlocked ? starsRow(P.starsFor(state, c.id), 3) : h('span', { class: 'lock', 'aria-hidden': 'true' }, '🔒'),
          h('span', { class: 'ch-state' }, rec.done ? 'Replay' : unlocked ? 'Play' : ''))
      ];
      list.appendChild(h('li', {}, unlocked
        ? h('a', { class: 'challenge-card' + (rec.done ? ' done' : ''), href: '#play-' + c.id, 'data-challenge': c.id }, inner)
        : h('div', { class: 'challenge-card locked', 'aria-disabled': 'true', 'data-challenge': c.id }, inner)));
    });
    view.appendChild(list);
    if (lab !== 'ear') {
      view.appendChild(h('a', { class: 'challenge-card free', href: '#sandbox' },
        h('span', { class: 'ch-code' }, '∞'),
        h('span', { class: 'ch-body' }, h('strong', { class: 'ch-title' }, 'Free experiment'), h('span', { class: 'ch-tag' }, 'Open the Sandbox: the beat grid and keyboard with no goals.')),
        h('span', { class: 'ch-side' }, h('span', { class: 'ch-state' }, 'Open'))));
    } else {
      view.appendChild(h('p', { class: 'hint center on-dark' }, 'No sound available? Every Ear Lab puzzle has a visual mode that shows a picture of the sound.'));
    }
  }
  function labGreeting(lab) {
    var d = P.doneCount(state, lab);
    var lines = {
      rhythm: ['I’m Tock. I keep time around here. Rhythm is just sound arranged in time, so let’s arrange some.', 'Back for more beats? Pick up where you left off.', 'You’ve finished every rhythm challenge. Chase the bonus stars, or go jam in the Sandbox.'],
      chord: ['Hi, I’m Octavia. Eight arms, one keyboard. Let’s learn how notes stack into chords.', 'Welcome back to the keys. Ready for the next recipe?', 'Every chord challenge done. My tentacles salute you.'],
      ear: ['I’m Echo. I listen for a living. Let’s train your ears, one sound at a time.', 'Ears warmed up? Let’s keep going.', 'You’ve cleared the Ear Lab. Replays give you fresh sounds every time.'],
      melody: ['I’m Wren. I sing for a living, and I read every note I sing. Let’s learn how tunes are written down and how they find their way home.', 'Back to the staff? Let’s pick up the tune.', 'Every melody challenge done. You read, shape and write tunes now. Replays bring new notes and keys.']
    };
    return lines[lab][d === 0 ? 0 : d === C.byLab(lab).length ? 2 : 1];
  }

  // ---- challenge frame
  function frameContext(id, stage, guide, hostEl) {
    var timers = [];
    var ctx = {
      challenge: C.get(id), stage: stage, guide: guide, audio: audio, game: game,
      rng: T.makeRng(seedValue()),
      onCleanup: function (fn) { cleanups.push(fn); },
      later: function (fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; },
      setBeatSpeed: function (sec) { hostEl.style.setProperty('--beat', sec + 's'); },
      setPlaying: function (on) { hostEl.classList.toggle('playing', on); },
      beat: function () { hostEl.classList.remove('beat'); void hostEl.offsetWidth; hostEl.classList.add('beat'); },
      setListening: function (on) { hostEl.classList.toggle('listening', on); }
    };
    cleanups.push(function () { timers.forEach(clearTimeout); });
    return ctx;
  }
  function seedValue() {
    var m = /[?&]seed=(\d+)/.exec(root.location.search);
    return m ? Number(m[1]) : (Date.now() ^ Math.floor(Math.random() * 1e9));
  }
  function renderChallenge(id) {
    var c = C.get(id);
    if (!P.isUnlocked(state, id)) {
      ui.toast('Finish the previous challenge to unlock ' + c.title + '.', { icon: '🔒' });
      root.location.replace('#lab-' + c.lab);
      return;
    }
    var L = C.LABS[c.lab];
    var guide = new ui.Guide(HOSTS[c.lab], 'happy', c.intro);
    var starsBox = h('span', { class: 'frame-stars' });
    var bonusList = h('ul', { class: 'bonus-list' });
    var extrasLabel = h('span', {});
    var roomy = (root.innerWidth || 1024) > 860 && (root.innerHeight || 800) > 620;
    var refresh = function () {
      var rec = P.record(state, id);
      ui.clear(starsBox); starsBox.appendChild(starsRow(P.starsFor(state, id), 3));
      extrasLabel.textContent = 'Bonus stars: ' + ((rec.bonus[0] ? 1 : 0) + (rec.bonus[1] ? 1 : 0)) + ' of 2 \u00B7 Lab notes';
      ui.clear(bonusList);
      c.bonus.forEach(function (b, i) {
        bonusList.appendChild(h('li', { class: rec.bonus[i] ? 'got' : '' },
          h('span', { class: 'bonus-check', 'aria-hidden': 'true' }, rec.bonus[i] ? '★' : '☆'),
          h('span', {}, b), h('span', { class: 'sr-only' }, rec.bonus[i] ? ' (earned)' : ' (not yet)')));
      });
    };
    var stage = h('div', { class: 'stage' });
    view.appendChild(h('section', { class: 'challenge lab-' + c.lab, 'data-challenge': id },
      h('div', { class: 'frame-head' },
        h('a', { class: 'back', href: '#lab-' + c.lab }, '← ' + L.name),
        h('div', { class: 'frame-title' }, h('span', { class: 'ch-code' }, c.id), h('h1', {}, c.title)),
        starsBox),
      h('div', { class: 'frame-top' },
        guide.el,
        h('div', { class: 'goal-card' },
          h('h2', { class: 'goal-h' }, 'Goal'),
          h('p', { class: 'goal-text' }, c.goal),
          h('details', { class: 'goal-extras', open: roomy },
            h('summary', {}, extrasLabel),
            h('h3', { class: 'goal-h small' }, 'Bonus stars'),
            bonusList,
            h('h3', { class: 'goal-h small' }, 'Lab notes'),
            h('p', { class: 'notes-text' }, c.notes)))),
      stage));
    refresh();
    currentFrame = { id: id, refresh: refresh };
    var ctx = frameContext(id, stage, guide, guide.el);
    TL.labs[c.lab].mount(ctx);
    TL.current = ctx;
  }

  function renderSandbox() {
    var guide = new ui.Guide('fizz', 'cheer', '');
    view.appendChild(h('section', { class: 'lab-head lab-sandbox' },
      h('a', { class: 'back', href: '#hub' }, '← Lab hub'),
      h('h1', { class: 'lab-title' }, h('span', { 'aria-hidden': 'true' }, '🧪 '), 'Sandbox'),
      h('p', { class: 'lab-blurb' }, 'Free experiment mode. Nothing to pass, nothing to fail. Your groove and sound choices are saved on this device.'),
      guide.el));
    var stage = h('div', { class: 'stage sandbox-stage' });
    view.appendChild(stage);
    var ctx = frameContext('sandbox', stage, guide, guide.el);
    ctx.challenge = null;
    TL.labs.sandbox.mount(ctx);
    TL.current = ctx;
  }

  function renderDaily() {
    var key = P.dateKey();
    var practice = state.daily.lastDate === key; // today's run is already scored
    var guide = new ui.Guide('echo', 'excited', '');
    view.appendChild(h('section', { class: 'lab-head lab-ear' },
      h('a', { class: 'back', href: '#hub' }, '\u2190 Lab hub'),
      h('h1', { class: 'lab-title' }, h('span', { 'aria-hidden': 'true' }, '\uD83D\uDCC5 '), 'Daily Experiment'),
      h('p', { class: 'lab-blurb' }, practice
        ? 'Practice run: six fresh mixed puzzles. Today’s score (' + state.daily.lastScore + ' of 6) is already saved and will not change.'
        : 'Six mixed puzzles from across the labs. Everyone gets the same set today; tomorrow brings a new one.'),
      guide.el));
    var stage = h('div', { class: 'stage' });
    view.appendChild(stage);
    var ctx = frameContext('daily', stage, guide, guide.el);
    ctx.challenge = null;
    TL.labs.ear.mountDaily(ctx, key, practice);
    TL.current = ctx;
  }

  // Short sound examples for the glossary. Each returns nothing; sounds are scheduled on the audio clock.
  function demoSeq(notes, gap, opts) {
    var t = audio.now() + 0.05;
    notes.forEach(function (n, i) { if (n !== null) audio.playNote(n, Object.assign({ time: t + i * gap, duration: gap * 0.9 }, opts || {})); });
  }
  function demoClicks(count, gap, accentEvery) {
    var t = audio.now() + 0.05;
    for (var i = 0; i < count; i++) audio.click({ time: t + i * gap, accent: accentEvery ? i % accentEvery === 0 : false });
  }
  function demoChords(chords, gap) {
    var t = audio.now() + 0.05;
    chords.forEach(function (c, i) { audio.playChord(c, { time: t + i * gap, duration: gap * 0.95 }); });
  }
  var DEMOS = {
    'Beat': function () { demoClicks(8, 0.5); },
    'Measure (bar)': function () { demoClicks(8, 0.45, 4); },
    'Tempo': function () { demoClicks(4, 0.75); var t = audio.now() + 3.3; for (var i = 0; i < 8; i++) audio.click({ time: t + i * 0.3 }); },
    'Rest': function () { demoSeq([72, 72, null, 72, null, 72, 72, 72], 0.35, { instrument: 'marimba' }); },
    'Time signature': function () { demoClicks(6, 0.42, 3); var t = audio.now() + 3; for (var i = 0; i < 8; i++) audio.click({ time: t + i * 0.42, accent: i % 4 === 0 }); },
    'Syncopation': function () { var t = audio.now() + 0.05; [0, 0.75, 1.5, 2.25, 2.5].forEach(function (b) { audio.drum('kick', { time: t + b * 0.5 }); }); [1, 3].forEach(function (b) { audio.drum('snare', { time: t + b * 0.5 }); }); },
    'Half step': function () { demoSeq([60, 61, 60, 61], 0.5); },
    'Whole step': function () { demoSeq([60, 62, 60, 62], 0.5); },
    'Interval': function () { demoSeq([60, 67], 0.6); audio.playChord([60, 67], { time: audio.now() + 1.4, duration: 1 }); },
    'Octave': function () { demoSeq([60, 72, 60, 72], 0.5); },
    'Chord (triad)': function () { demoSeq([60, 64, 67], 0.35); audio.playChord([60, 64, 67], { time: audio.now() + 1.2, duration: 1.2 }); },
    'Major / minor': function () { demoChords([[60, 64, 67], [60, 63, 67]], 1.2); },
    'Inversion': function () { demoChords([[60, 64, 67], [64, 67, 72], [67, 72, 76]], 0.9); },
    'Scale': function () { demoSeq([60, 62, 64, 65, 67, 69, 71, 72], 0.3); },
    'Key': function () { demoSeq([60, 62, 64, 65, 67, 69, 71, 72], 0.25); audio.playChord([60, 64, 67], { time: audio.now() + 2.2, duration: 1.4 }); },
    'Progression': function () { demoChords([[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67]], 0.9); },
    'Cadence': function () { demoChords([[60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 67], [60, 64, 67], [60, 65, 69], [59, 62, 67], [60, 64, 69]], 0.8); },
    'Staff': function () { demoSeq([64, 67, 71, 74, 77], 0.45); },
    'Key signature': function () { demoSeq([67, 69, 71, 72, 74, 76, 78, 79], 0.3); },
    'Step and leap': function () { demoSeq([64, 65, 67, 65, 64, null, 60, 67, 64, 72], 0.4); },
    'Natural minor': function () { demoSeq([69, 71, 72, 74, 76, 77, 79, 81], 0.3); },
    'Tonic': function () { demoSeq([64, 62, 60, 62, 64, 65, 67, 71, 72], 0.4); },
    'Passing note': function () { demoChords([[48, 52, 55]], 1.8); demoSeq([64, 65, 67, 72], 0.45); }
  };
  function playDemo(term) {
    if (!audio.canPlay()) { ui.toast('Turn sound on with the speaker button to hear examples.', { icon: '\uD83D\uDD07' }); return; }
    audio.cancelAll();
    DEMOS[term]();
  }
  var GLOSSARY = [
    ['Beat', 'The steady pulse you tap your foot to.'],
    ['Measure (bar)', 'A group of beats. The time signature says how many.'],
    ['Tempo', 'How fast the beat goes, in beats per minute (BPM).'],
    ['Rest', 'A planned silence that lasts a set number of beats.'],
    ['Time signature', 'Two numbers: beats per measure on top, the note that gets one beat below.'],
    ['Syncopation', 'Accents placed between the beats, on the "and".'],
    ['Half step', 'The distance from one key to the very next key, black or white.'],
    ['Whole step', 'Two half steps.'],
    ['Interval', 'The distance between two notes, counted in half steps.'],
    ['Octave', 'Twelve half steps: the same note name, higher or lower.'],
    ['Chord (triad)', 'Three notes stacked in thirds and played together.'],
    ['Major / minor', 'Chord or scale colors. Major sounds bright, minor sounds darker. The third decides it.'],
    ['Inversion', 'The same chord with a note other than the root at the bottom.'],
    ['Scale', 'Notes climbing in a fixed step pattern. Major: W W H W W W H.'],
    ['Key', 'The scale a piece is built from, and its home note.'],
    ['Progression', 'A series of chords, often written as Roman numerals like I-IV-V-I.'],
    ['Cadence', 'How a phrase ends: home on I (finished) or somewhere else (unfinished).'],
    ['Staff', 'Five lines and four spaces for writing notes. Higher on the staff means higher in pitch.'],
    ['Step and leap', 'A step moves to the next line or space. A leap skips at least one.'],
    ['Natural minor', 'A darker scale with the recipe W H W W H W W. A minor uses only white keys.'],
    ['Key signature', 'The sharps or flats written at the start of each line. They name the key.'],
    ['Tonic', 'The home note of a key. Melodies that end on it sound finished.'],
    ['Passing note', 'A note outside the chord that links two chord notes, usually between beats.']
  ];
  function renderNotebook() {
    var guide = new ui.Guide('fizz', 'think', 'This notebook fills in as you finish challenges. Each page keeps the lesson from that experiment.');
    view.appendChild(h('section', { class: 'lab-head' },
      h('a', { class: 'back', href: '#hub' }, '\u2190 Lab hub'),
      h('h1', { class: 'lab-title' }, h('span', { 'aria-hidden': 'true' }, '\uD83D\uDCD3 '), 'Lab notebook'),
      h('p', { class: 'lab-blurb' }, P.doneCount(state) + ' of ' + C.LIST.length + ' pages unlocked.'),
      guide.el));
    P.LAB_IDS.forEach(function (lab) {
      var list = h('div', { class: 'nb-pages' });
      C.byLab(lab).forEach(function (c) {
        var open = P.record(state, c.id).done;
        list.appendChild(h('article', { class: 'nb-page' + (open ? '' : ' locked') },
          h('h3', {}, h('span', { class: 'ch-code' }, c.id), ' ', c.title),
          open ? h('p', {}, c.notes) : h('p', { class: 'muted' }, '\uD83D\uDD12 Finish ' + c.title + ' to unlock this page.'),
          open ? h('a', { class: 'nb-link', href: '#play-' + c.id }, 'Replay ' + c.id + ' \u2192') : null));
      });
      view.appendChild(h('section', { class: 'panel lab-' + lab }, h('h2', { class: 'panel-title' }, C.LABS[lab].name), list));
    });
    view.appendChild(h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Key terms'),
      h('dl', { class: 'glossary' }, GLOSSARY.map(function (g) {
        return [h('dt', {}, g[0]), h('dd', {}, g[1], ' ', DEMOS[g[0]] ? h('button', { type: 'button', class: 'hear-btn', 'data-term': g[0], 'aria-label': 'Hear an example of ' + g[0], onclick: function () { playDemo(g[0]); } }, '\u25B6 Hear it') : null)];
      }))));
  }

  function renderTrophies() {
    var stars = P.totalStars(state); var rank = P.rankFor(stars);
    view.appendChild(h('section', { class: 'lab-head' },
      h('a', { class: 'back', href: '#hub' }, '← Lab hub'),
      h('h1', { class: 'lab-title' }, '🏆 Trophy shelf'),
      h('p', { class: 'lab-blurb' }, stars + ' of ' + P.MAX_STARS + ' stars · Rank: ' + rank.name)));
    var shelf = h('ul', { class: 'trophies' });
    P.ACHIEVEMENTS.forEach(function (a) {
      var got = !!state.achievements[a.id];
      shelf.appendChild(h('li', { class: 'trophy' + (got ? ' got' : '') },
        h('span', { class: 'trophy-icon', 'aria-hidden': 'true' }, got ? a.icon : '🔒'),
        h('strong', {}, a.title), h('span', {}, a.text),
        h('span', { class: 'sr-only' }, got ? 'Unlocked.' : 'Locked.')));
    });
    view.appendChild(h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Achievements'), shelf));
    var ladder = h('ol', { class: 'ladder' });
    P.RANKS.forEach(function (r, i) { ladder.appendChild(h('li', { class: i <= rank.index ? 'got' : '' }, h('strong', {}, r.name), h('span', {}, r.stars + ' ★'))); });
    var sounds = h('ul', { class: 'sound-list' });
    P.INSTRUMENTS.concat(P.KITS).forEach(function (s) {
      var got = stars >= s.stars;
      sounds.appendChild(h('li', { class: got ? 'got' : '' }, h('span', { 'aria-hidden': 'true' }, got ? '🔓 ' : '🔒 '), s.name, h('span', { class: 'muted' }, s.stars ? ' (' + s.stars + ' ★)' : ' (starter)')));
    });
    var st = state.stats;
    view.appendChild(h('div', { class: 'two-col' },
      h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Ranks'), ladder),
      h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Sandbox sounds'), sounds)));
    view.appendChild(h('section', { class: 'panel' }, h('h2', { class: 'panel-title' }, 'Lab records'),
      h('ul', { class: 'records' },
        h('li', {}, 'Notes played: ', h('strong', {}, String(st.notesPlayed))),
        h('li', {}, 'Sandbox loops: ', h('strong', {}, String(st.sandboxLoops))),
        h('li', {}, 'Best Ear Lab streak: ', h('strong', {}, String(st.earBestStreak))),
        h('li', {}, 'Chords discovered (' + st.chordsFound.length + '): ', h('strong', {}, st.chordsFound.length ? st.chordsFound.join(', ') : 'none yet')))));
  }

  // ---------------------------------------------------------------- completion
  function showCompletion(id, first) {
    var c = C.get(id); var rec = P.record(state, id);
    var n = P.starsFor(state, id);
    var next = C.nextInLab(id);
    audio.sfx('fanfare');
    ui.confetti();
    var lines = h('ul', { class: 'bonus-list' });
    c.bonus.forEach(function (b, i) {
      lines.appendChild(h('li', { class: rec.bonus[i] ? 'got' : '' }, h('span', { class: 'bonus-check', 'aria-hidden': 'true' }, rec.bonus[i] ? '★' : '☆'), h('span', {}, b),
        h('span', { class: 'sr-only' }, rec.bonus[i] ? ' (earned)' : ' (not yet)')));
    });
    var rewards = h('ul', { class: 'reward-list' });
    var body = h('div', {},
      starsRow(n, 3, 'big'),
      h('div', { class: 'rewards', hidden: true }, h('h3', { class: 'rewards-h' }, 'New in the lab'), rewards),
      h('p', { class: 'complete-msg' }, first ? 'Nice work. That is a new skill in your lab notebook.' : 'Completed again. Every replay brings new targets and sounds.'),
      first && next ? h('p', { class: 'unlock-msg' }, '🔓 Unlocked: ' + next.id + ' ' + next.title) : null,
      n < 3 ? h('p', { class: 'muted' }, 'Bonus goals still open. Keep playing here or replay to catch them.') : h('p', { class: 'muted' }, 'All three stars. Lab-grade work.'),
      lines);
    var actions = [];
    if (next) actions.push({ label: 'Next: ' + next.title + ' →', primary: true, id: 'next-challenge', onClick: function () { go('#play-' + next.id); } });
    else actions.push({ label: 'Back to ' + C.LABS[c.lab].name, primary: true, id: 'to-lab', onClick: function () { go('#lab-' + c.lab); } });
    actions.push({ label: 'Replay', id: 'replay', onClick: function () { route(); } });
    actions.push({ label: c.lab === 'ear' ? 'Keep listening' : 'Keep playing', id: 'keep-playing',
      onClick: function (api) {
        api.close('keep');
        var nextRound = view.querySelector('.next-round:not([hidden])');
        if (nextRound) nextRound.focus();
      } });
    rewardSink = rewards;
    var tb = doc.getElementById('toasts'); if (tb) ui.clear(tb); // the completion screen takes over
    ui.modal({ title: c.id + ' complete: ' + c.title, art: art.character(HOSTS[c.lab], 'cheer'), body: body, actions: actions, cls: 'complete',
      onClose: function () { if (rewardSink === rewards) rewardSink = null; } });
    ui.announce(n + ' of 3 stars.' + (first && next ? ' Unlocked: ' + next.id + ' ' + next.title + '.' : ''));
  }

  // ---------------------------------------------------------------- settings & help
  function openSettings() {
    var vol = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: state.settings.volume, 'aria-label': 'Volume', id: 'set-volume',
      oninput: function () { state.settings.volume = Number(vol.value); if (!muted) audio.setVolume(state.settings.volume); saveSoon(); } });
    var labels = TL.labs.chord.toggle('Show key labels on the keyboard', state.settings.labels, function (on) { game.setSetting('labels', on); });
    var visual = TL.labs.chord.toggle('Visual mode (show a picture of every sound in the Ear Lab, Daily and Melody Lab)', state.settings.visual, function (on) { game.setSetting('visual', on); });
    var big = TL.labs.chord.toggle('Larger text', state.settings.bigText, function (on) { game.setSetting('bigText', on); applyPrefs(); });
    var calm = TL.labs.chord.toggle('Reduce motion (no confetti or wobbles)', state.settings.calm, function (on) { game.setSetting('calm', on); applyPrefs(); });
    var soundState = audio.supported ? (audio.canPlay() ? 'running' : 'off') : 'not supported in this browser';
    var body = h('div', { class: 'settings' },
      h('label', { class: 'set-row' }, h('span', {}, 'Volume'), vol),
      h('div', { class: 'set-row' }, labels.el),
      h('div', { class: 'set-row' }, visual.el),
      h('div', { class: 'set-row' }, big.el),
      h('div', { class: 'set-row' }, calm.el),
      h('label', { class: 'set-row' }, h('span', {}, 'Tap Along timing'),
        (function () {
          var out = h('output', { id: 'tap-offset-out' }, Math.round((state.settings.tapOffset || 0) * 1000) + ' ms');
          var r = h('input', { type: 'range', min: -200, max: 200, step: 10, value: Math.round((state.settings.tapOffset || 0) * 1000), id: 'tap-offset', 'aria-label': 'Tap Along timing adjustment in milliseconds',
            oninput: function () { state.settings.tapOffset = Number(r.value) / 1000; out.textContent = r.value + ' ms'; saveSoon(); } });
          return h('span', { class: 'offset-ctl' }, r, out);
        })()),
      h('p', { class: 'muted small' }, 'If Tap Along always judges you late (or early) on this device, move the timing slider toward that number. Most people never need it.'),
      h('div', { class: 'set-row' }, h('span', {}, 'Sound engine: ' + soundState),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'test-sound', onclick: function () {
          audio.unlock().then(function (ok) { updateTopbar(); if (ok) audio.playChord([60, 64, 67, 72], { arpeggio: true, spread: 0.1 }); else ui.toast('Sound is unavailable right now.', { icon: '⚠' }); });
        } }, '▶ Test sound')),
      h('div', { class: 'set-row backup-row' },
        h('span', {}, 'Backup'),
        h('span', { class: 'backup-btns' },
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'backup-save', onclick: saveBackupFile }, '\u2B07 Save backup file'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'backup-copy', onclick: copyBackupCode }, 'Copy backup code'),
          store.unreadableCopies().length ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'backup-unreadable', onclick: function () { setTimeout(showUnreadableCopies, 50); } }, 'View unreadable save copies') : null,
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'backup-restore', onclick: function () { setTimeout(openRestore, 50); } }, 'Restore\u2026'),
          store.kept() ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'backup-undo', onclick: function () { setTimeout(undoRestore, 50); } }, 'Undo last restore or reset') : null)),
      h('p', { class: 'muted small' }, 'A backup holds your stars, achievements, notebook pages, settings and Sandbox groove. Keep the file somewhere safe, or paste the code into a note. Restoring on another device or browser brings your progress with you.'),
      h('p', { class: 'muted small' }, 'No sound on iPhone? Turn the volume up and check the silent switch. Sound starts after your first tap.'),
      h('p', { class: 'muted small' }, 'Progress saves on this device only' + (store.isPersistent() ? '.' : (store.onlyInThisTab() ? '. This browser refused the last save (its storage may be full), so newer progress is only in this tab. Export a backup before closing it.' : store.isFull() ? '. This browser has no room to save right now. What you saved earlier is safe.' : '. This browser is blocking storage, so progress will reset when you close the page.')) + ' No account, no tracking, no internet needed after loading.'),
      h('p', { class: 'muted small' }, 'Theory Lab v' + VERSION + '. All sounds are synthesized live in your browser.'));
    ui.modal({
      title: 'Settings', body: body, cls: 'settings-modal',
      actions: [
        { label: 'Reset progress…', danger: true, id: 'reset-progress', close: true, onClick: function () { setTimeout(confirmReset, 50); } },
        // Settings apply live. Re-mounting an open challenge, the Sandbox or the Daily Experiment
        // would restart it and lose the round, so only other screens are refreshed.
        { label: 'Done', primary: true, id: 'settings-done', onClick: function () { if (!/^#\/?(play|sandbox|daily)/.test(root.location.hash)) route(); } }
      ]
    });
  }
  // ---------------------------------------------------------------- backup and restore
  function summaryOf(st) {
    return P.totalStars(st) + ' \u2605, ' + P.doneCount(st) + ' of ' + C.LIST.length + ' challenges, ' + Object.keys(st.achievements).length + ' achievements';
  }
  function backupText() { saveNow(); return store.newerSaveText() || S.exportBackup(state); }
  function downloadText(text, name) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name });
    doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function saveBackupFile() {
    try {
      downloadText(backupText(), 'theory-lab-backup-' + P.dateKey() + '.json');
      ui.toast('Backup file created. If nothing downloaded, use Copy backup code instead.', { icon: '\u2B07', ms: 5000 });
    } catch (e) { showBackupCode(); }
  }
  /** Downloads the raw text of a save that could not be read, so it is never lost for good. */
  function copyBackupCode() {
    var text = backupText();
    var done = function () { ui.toast('Backup code copied. Paste it into a note or message to yourself.', { icon: '\uD83D\uDCCB', ms: 5000 }); };
    try {
      if (root.navigator.clipboard && root.navigator.clipboard.writeText) { root.navigator.clipboard.writeText(text).then(done, function () { showBackupCode(); }); return; }
    } catch (e) { /* fall through */ }
    showBackupCode();
  }
  function showBackupCode() {
    var ta = h('textarea', { class: 'backup-text', readonly: true, 'aria-label': 'Backup code', rows: 6 }); ta.value = backupText();
    ui.modal({ title: 'Your backup code', body: h('div', {}, h('p', {}, 'Select all of this text and copy it somewhere safe.'), ta), actions: [{ label: 'Done', primary: true }] });
    setTimeout(function () { try { ta.focus(); ta.select(); } catch (e) { /* ignore */ } }, 60);
  }
  function showUnreadableCopies() {
    var copies = store.unreadableCopies();
    var body = h('div', {}, h('p', {}, 'These are the original saved texts that Theory Lab could not read. Copy or download them before changing anything else.'));
    copies.forEach(function (text, index) {
      var label = 'Unreadable save copy ' + (index + 1);
      var ta = h('textarea', { class: 'backup-text', readonly: true, 'aria-label': label, rows: 4 });
      ta.value = text;
      body.appendChild(h('div', {}, h('p', {}, label), ta,
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () {
          try {
            var url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
            var a = h('a', { href: url, download: 'theory-lab-unreadable-' + (index + 1) + '.txt' });
            doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
            setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          } catch (e) { ta.focus(); ta.select(); }
        } }, 'Download copy')));
    });
    ui.modal({ title: 'Unreadable save copies', body: body, actions: [{ label: 'Done', primary: true }] });
  }
  function openRestore() {
    var parsed = null;
    var preview = h('div', { class: 'restore-preview', role: 'status', 'aria-live': 'polite' });
    var ta = h('textarea', { class: 'backup-text', id: 'restore-text', rows: 5, 'aria-label': 'Paste a backup code', placeholder: 'Paste a backup code here' });
    var file = h('input', { type: 'file', id: 'restore-file', accept: '.json,application/json,text/plain', 'aria-label': 'Choose a backup file' });
    var confirmBtn = null;
    function check(text) { show(S.parseBackup(text)); }
    function show(result) {
      parsed = result;
      ui.clear(preview);
      if (!parsed.ok) { preview.className = 'restore-preview bad'; preview.appendChild(h('p', {}, parsed.error)); }
      else {
        preview.className = 'restore-preview good';
        preview.appendChild(h('p', {}, h('strong', {}, 'Backup' + (parsed.exportedAt ? ' from ' + new Date(parsed.exportedAt).toLocaleString() : '') + ': '), summaryOf(parsed.state) + '.'));
        if (parsed.damaged) preview.appendChild(h('p', { id: 'restore-damaged' }, 'Some parts of this backup are damaged and will be left out. Keep the backup file.'));
        preview.appendChild(h('p', {}, 'Restoring replaces the progress on this device (' + summaryOf(state) + '). You can undo it afterwards from Settings.'));
      }
      if (confirmBtn) confirmBtn.disabled = !parsed.ok;
    }
    ta.addEventListener('input', function () { check(ta.value); });
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return;
      if (f.size > 200000) { ta.value = ''; check('x'.repeat(200001)); return; }
      var r = new FileReader();
      r.onload = function () { ta.value = String(r.result || ''); check(ta.value); };
      r.onerror = function () { show({ ok: false, error: 'That file could not be read.' }); };
      r.readAsText(f);
    });
    var m = ui.modal({
      title: 'Restore progress', cls: 'restore-modal',
      body: h('div', { class: 'restore-body' },
        h('label', { class: 'restore-label' }, h('span', { class: 'mini-label' }, 'Backup file'), file),
        h('label', { class: 'restore-label' }, h('span', { class: 'mini-label' }, 'Or paste a backup code'), ta),
        preview),
      actions: [
        { label: 'Cancel', id: 'restore-cancel' },
        { label: 'Restore this backup', primary: true, id: 'restore-confirm', close: false, onClick: function (api) {
          if (!parsed || !parsed.ok || !replaceProgress(parsed.state)) return;
          api.close('restored');
          ui.toast('Progress restored: ' + summaryOf(state) + '.', { icon: '\u2705', ms: 5000 });
          go('#hub'); route();
        } }
      ]
    });
    confirmBtn = m.el.querySelector('#restore-confirm');
    check('');
  }
  function undoRestore() {
    var prev = store.kept();
    if (!prev) { ui.toast('There is nothing to undo.', { icon: '\u2139' }); return; }
    ui.modal({
      title: 'Undo the last restore or reset?', body: 'This brings back the progress you had before (' + summaryOf(prev.state) + ').',
      actions: [
        { label: 'Keep current progress', id: 'undo-cancel' },
        { label: 'Bring it back', primary: true, id: 'undo-confirm', onClick: function () {
          if (!replaceProgress(prev.state)) return;
          ui.toast('Previous progress is back.', { icon: '\u21A9', ms: 4000 });
          go('#hub'); route();
        } }
      ]
    });
  }

  function confirmReset() {
    ui.modal({
      title: 'Reset all progress?', body: 'This clears every star, achievement and saved groove on this device. A safety copy is kept, so Settings can undo it.',
      actions: [
        { label: 'Keep my progress', primary: true, id: 'reset-cancel' },
        { label: 'Yes, reset', danger: true, id: 'reset-confirm', onClick: function () {
          if (!replaceProgress(S.defaultState())) return;
          ui.toast('Progress reset. Fresh lab coat, fresh start.', { icon: '🧼' });
          go('#hub');
        } }
      ]
    });
  }
  function openHowTo() {
    ui.modal({
      title: 'How Theory Lab works', art: art.character('fizz', 'excited'),
      body: h('div', {},
        h('p', {}, 'Each lab has six challenges that unlock in order. Finish a challenge to earn its first star. Each one also has two bonus goals worth a star each.'),
        h('p', {}, 'Mistakes never cost you anything. Wrong answers come with an explanation, and the Ear Lab even makes the next sound easier.'),
        h('p', {}, 'Stars raise your rank and unlock new instruments and drum kits for the Sandbox, where you can experiment freely.'),
        h('p', {}, 'Replays bring new targets and new sounds, so every run is different. The Daily Experiment gives you six fresh mixed puzzles every day.'),
        h('p', {}, 'The Lab Notebook collects each lesson as you finish challenges, plus a glossary of key terms.'),
        (root.matchMedia && root.matchMedia('(hover: none)').matches) ? null
          : h('p', {}, 'On a computer, the letter keys A to K play the piano, Tab and Enter work on every button, and Esc closes a window like this one.')),
      actions: [{ label: 'Got it', primary: true }]
    });
  }

  // ---------------------------------------------------------------- power-up screen
  function showSplash() {
    var splash = doc.getElementById('splash');
    var unsupported = !audio.supported;
    var saved = P.totalStars(state); // a returning player is greeted; the tap itself is what lets a browser play sound
    // The power-up screen is a modal dialog: keep Tab on its buttons until it closes (Esc does nothing).
    var trapTab = function (e) {
      if (e.key !== 'Tab' || splash.hidden || splash.classList.contains('gone')) return;
      var f = splash.querySelectorAll('button:not([disabled])');
      if (!f.length) return;
      var first = f[0]; var last = f[f.length - 1];
      if (!splash.contains(doc.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    doc.addEventListener('keydown', trapTab, true);
    var start = function (withSound) {
      var finish = function () {
        doc.removeEventListener('keydown', trapTab, true);
        splash.classList.add('gone');
        setTimeout(function () { splash.hidden = true; }, 450);
        route();
        if (loadStatus === 'future') blockNewerSave();
        if (loadStatus === 'corrupt') ui.toast('Your saved progress could not be read. Theory Lab will keep the unreadable copy before saving new progress. Settings can show it.', { icon: '⚠', ms: 9000,
          action: { label: 'Show the unreadable copy', onClick: function () { saveNow(); setTimeout(showUnreadableCopies, 50); } } });
        if (loadStatus === 'loaded' && damagedParts) ui.toast('Some parts of your saved progress are damaged and were left out. Theory Lab will keep an exact copy before saving. Settings can show it.', { icon: '⚠', ms: 9000 });
        if (store.isFull()) ui.toast('This browser has no room to save right now. What you saved earlier is safe. New progress stays in this tab until there is room.', { icon: '⚠', ms: 9000 });
        else if (!store.isPersistent()) ui.toast('This browser is blocking local storage. Progress will last until you close the page.', { icon: '⚠', ms: 6000 });
      };
      // A quiet start lasts for this visit only. The Ear Lab already shows pictures while sound is off,
      // so the saved visual-mode setting stays the player's own choice and unmuting brings sound back.
      if (!withSound) { finish(); return; }
      audio.unlock().then(function (ok) {
        updateTopbar();
        if (ok) audio.sfx('power');
        else ui.toast('Sound did not start. You can turn it on later with the speaker button.', { icon: '⚠', ms: 5000 });
        finish();
      });
    };
    ui.clear(splash);
    splash.appendChild(h('div', { class: 'splash-card' },
      h('div', { class: 'splash-art', html: art.character('fizz', 'excited') }),
      h('h1', { class: 'splash-title' }, 'Theory Lab'),
      h('p', { class: 'splash-sub' }, saved ? 'Welcome back, ' + P.rankFor(saved).name + '. Your ' + saved + (saved === 1 ? ' star is' : ' stars are') + ' here.' : 'A hands-on music theory laboratory. Make sounds, break things, learn why they work.'),
      unsupported ? h('p', { class: 'notice' }, 'This browser cannot play Web Audio, so the lab will run in visual mode.') : null,
      unsupported ? null : h('button', { type: 'button', class: 'btn btn-power', id: 'power-on', onclick: function () { start(true); } },
        h('span', { class: 'power-icon', 'aria-hidden': 'true' }, '⚡'), 'Power up the lab'),
      h('button', { type: 'button', class: 'btn btn-ghost', id: 'start-silent', onclick: function () { start(false); } }, unsupported ? 'Enter the lab' : 'Start without sound (visual mode)'),
      h('p', { class: 'muted small' }, 'Best with headphones or speakers. On iPhone, check that the silent switch is off.')));
    var btn = doc.getElementById('power-on') || doc.getElementById('start-silent');
    if (btn) setTimeout(function () { btn.focus(); }, 50);
  }

  // ---------------------------------------------------------------- boot
  function applyPrefs() {
    var el = doc.documentElement;
    el.classList.toggle('big-text', !!state.settings.bigText);
    el.classList.toggle('calm', !!state.settings.calm);
  }
  function boot() {
    applyPrefs();
    // Older builds may have closed between recording a win and awarding it.
    if (loadStatus === 'loaded' && P.newAchievements(state).length) {
      P.newAchievements(state).forEach(function (id) { state.achievements[id] = Date.now(); });
      saveNow();
    }
    view = doc.getElementById('view');
    buildTopbar();
    doc.addEventListener('tl-modal-closed', function () {
      if (pendingRefresh) refreshQuietly();
    });
    root.addEventListener('storage', function (e) {
      if (e.key === LAST_LAB_KEY) {
        var lab = P.LAB_IDS.indexOf(e.newValue) >= 0 ? e.newValue : null;
        if (lab !== lastLab) { lastLab = lab; refreshQuietly(); }
        return;
      }
      if (typeof e.key !== 'string' || (e.key !== S.KEY && e.key.indexOf(S.NOTE_PREFIX) !== 0)) return;
      store.sync(); // two tabs that save in the same instant can miss each other
      if (blockSave()) return;
      var stored = store.peek();
      if (!stored) return;
      var before = progressSignature();
      reconcileDaily(stored);
      S.mergeInto(state, stored); // keep this tab's settings and Sandbox
      rewardedStars = Math.max(rewardedStars, P.totalStars(state));
      updateTopbar();
      if (store.onlyInThisTab()) saveNow(); // the other tab may have made room
      if (progressSignature() !== before) refreshQuietly();
    });
    // Any gesture revives audio that iOS or the browser suspended (calls, backgrounding).
    ['pointerdown', 'touchend', 'keydown'].forEach(function (ev) {
      doc.addEventListener(ev, function () { if (ev !== 'touchend') pressOff = !audio.canPlay(); if (audio.ctx) audio.ensureRunning(); }, { capture: true, passive: true });
    });
    root.addEventListener('hashchange', route);
    var errCount = 0;
    root.addEventListener('error', function (e) {
      if (errCount++ < 3) ui.toast('Something hiccupped in the lab. Your progress is safe.', { icon: '⚠' });
      if (root.console && e && e.error) console.error(e.error);
    });
    root.addEventListener('unhandledrejection', function (e) {
      if (errCount++ < 3) ui.toast('Something hiccupped in the lab. Your progress is safe.', { icon: '⚠' });
      if (root.console) console.error(e && e.reason);
    });
    showSplash();
  }

  TL.app = {
    boot: boot, game: game, audio: audio, go: go, route: route,
    state: function () { return state; }, store: store, version: VERSION
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof self !== 'undefined' ? self : this);
