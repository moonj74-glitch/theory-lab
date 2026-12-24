/* Theory Lab — progress, stars, ranks, unlocks, achievements (pure, no DOM). */
(function (root, factory) {
  var C = (typeof module === 'object' && module.exports) ? require('./challenges.js') : root.TL.challenges;
  var mod = factory(C);
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else { root.TL = root.TL || {}; root.TL.progress = mod; }
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  var MAX_STARS = C.LIST.length * 3;
  var LAB_IDS = Object.keys(C.LABS);

  function record(state, id) {
    return (state.challenges && state.challenges[id]) || { done: false, bonus: [false, false], plays: 0 };
  }
  function starsFor(state, id) {
    var r = record(state, id);
    if (!r.done) return 0;
    return 1 + (r.bonus[0] ? 1 : 0) + (r.bonus[1] ? 1 : 0);
  }
  function totalStars(state) {
    return C.LIST.reduce(function (sum, c) { return sum + starsFor(state, c.id); }, 0);
  }
  function labStars(state, lab) {
    return C.byLab(lab).reduce(function (sum, c) { return sum + starsFor(state, c.id); }, 0);
  }
  function doneCount(state, lab) {
    var list = lab ? C.byLab(lab) : C.LIST;
    return list.filter(function (c) { return record(state, c.id).done; }).length;
  }
  /** A challenge unlocks once the previous one in its lab is complete. */
  function isUnlocked(state, id) {
    var c = C.get(id); if (!c) return false;
    if (c.n === 1) return true;
    var prev = C.byLab(c.lab)[c.n - 2];
    return record(state, prev.id).done;
  }
  /** First unfinished, unlocked challenge — used for the hub's "Continue" button.
   *  With `preferLab` (the lab of the challenge finished last), the next unfinished challenge in
   *  that lab comes first, so Continue keeps the player where they were. Otherwise, or once that
   *  lab is finished, it rotates across the labs as before. */
  function nextSuggestion(state, preferLab) {
    var labs = LAB_IDS;
    if (preferLab && labs.indexOf(preferLab) >= 0) {
      var own = C.byLab(preferLab).filter(function (c) { return !record(state, c.id).done && isUnlocked(state, c.id); })[0];
      if (own) return own;
    }
    for (var round = 1; round <= C.LIST.length; round++) {
      for (var i = 0; i < labs.length; i++) {
        var c = C.byLab(labs[i])[round - 1];
        if (c && !record(state, c.id).done && isUnlocked(state, c.id)) return c;
      }
    }
    return null;
  }

  var RANKS = [
    { stars: 0, name: 'Lab Visitor' },
    { stars: 3, name: 'Lab Intern' },
    { stars: 10, name: 'Research Assistant' },
    { stars: 20, name: 'Sound Scientist' },
    { stars: 32, name: 'Senior Harmonist' },
    { stars: 44, name: 'Chief Composer' },
    { stars: 54, name: 'Lab Director' },
    { stars: 72, name: 'Maestro' }
  ];
  function rankFor(stars) {
    var r = RANKS[0];
    RANKS.forEach(function (k) { if (stars >= k.stars) r = k; });
    var idx = RANKS.indexOf(r);
    return { name: r.name, index: idx, next: RANKS[idx + 1] || null };
  }

  var INSTRUMENTS = [
    { id: 'keys', name: 'Lab Piano', stars: 0 },
    { id: 'bell', name: 'Glass Bells', stars: 6 },
    { id: 'synth', name: 'Retro Synth', stars: 14 },
    { id: 'pad', name: 'Nebula Pad', stars: 24 },
    { id: 'organ', name: 'Lab Organ', stars: 34 }
  ];
  var KITS = [
    { id: 'lab', name: 'Lab Kit', stars: 0 },
    { id: 'junk', name: 'Junkyard Kit', stars: 10 },
    { id: 'boom', name: 'Boom Kit', stars: 20 },
    { id: 'hand', name: 'Hand Drums', stars: 30 }
  ];
  function isSoundUnlocked(state, list, id) {
    var item = list.filter(function (x) { return x.id === id; })[0];
    return !!item && totalStars(state) >= item.stars;
  }

  var ACHIEVEMENTS = [
    { id: 'first-spark', icon: '✨', title: 'First Spark', text: 'Complete your first challenge.',
      test: function (s) { return doneCount(s) >= 1; } },
    { id: 'rhythm-done', icon: '🥁', title: 'Steady Hands', text: 'Complete every Rhythm Lab challenge.',
      test: function (s) { return doneCount(s, 'rhythm') === C.byLab('rhythm').length; } },
    { id: 'chord-done', icon: '🎹', title: 'Chord Chemist', text: 'Complete every Chord Lab challenge.',
      test: function (s) { return doneCount(s, 'chord') === C.byLab('chord').length; } },
    { id: 'ear-done', icon: '👂', title: 'Golden Ears', text: 'Complete every Ear Lab challenge.',
      test: function (s) { return doneCount(s, 'ear') === C.byLab('ear').length; } },
    { id: 'melody-done', icon: '🐦', title: 'Songbird', text: 'Complete every Melody Lab challenge.',
      test: function (s) { return doneCount(s, 'melody') === C.byLab('melody').length; } },
    { id: 'songwriter', icon: '🎶', title: 'Songwriter', text: 'Write a melody that fits its chords in Melody Maker.',
      test: function (s) { return !!s.stats.songwriter; } },
    { id: 'all-done', icon: '🥼', title: 'Full Lab Coat', text: 'Complete all ' + C.LIST.length + ' challenges.',
      test: function (s) { return doneCount(s) === C.LIST.length; } },
    { id: 'perfect', icon: '🌟', title: 'Perfectionist', text: 'Earn all 3 stars on one challenge.',
      test: function (s) { return C.LIST.some(function (c) { return starsFor(s, c.id) === 3; }); } },
    { id: 'stars-half', icon: '⭐', title: 'Star Collector', text: 'Earn ' + Math.ceil(MAX_STARS / 2) + ' stars.',
      test: function (s) { return totalStars(s) >= Math.ceil(MAX_STARS / 2); } },
    { id: 'stars-max', icon: '🏆', title: 'Lab Legend', text: 'Earn all ' + MAX_STARS + ' stars.',
      test: function (s) { return totalStars(s) >= MAX_STARS; } },
    { id: 'mad-scientist', icon: '🧪', title: 'Mad Scientist', text: 'Play 100 notes in the Sandbox.',
      test: function (s) { return s.stats.sandboxNotes >= 100; } },
    { id: 'groove', icon: '🔁', title: 'Groove Engineer', text: 'Let a Sandbox beat loop 16 times.',
      test: function (s) { return s.stats.sandboxLoops >= 16; } },
    { id: 'chord-explorer', icon: '🧭', title: 'Chord Explorer', text: 'Discover 8 different chords anywhere in the lab.',
      test: function (s) { return s.stats.chordsFound.length >= 8; } },
    { id: 'strange-chord', icon: '🌀', title: 'Strange Chemistry', text: 'Discover a diminished or augmented chord.',
      test: function (s) { return !!s.stats.oddChord; } },
    { id: 'overflow', icon: '💧', title: 'Overflow!', text: 'Change the time signature until a measure overflows.',
      test: function (s) { return !!s.stats.overflow; } },
    { id: 'ear-streak', icon: '🔥', title: 'On a Roll', text: 'Get 5 answers in a row in the Ear Lab.',
      test: function (s) { return s.stats.earBestStreak >= 5; } },
    { id: 'flawless', icon: '🎯', title: 'Right on Time', text: 'Play a Tap Along rhythm flawlessly.',
      test: function (s) { return !!s.stats.flawless; } },
    { id: 'composer', icon: '🎼', title: 'Composer', text: 'Write your own progression in Song Builder.',
      test: function (s) { return !!s.stats.composed; } },
    { id: 'daily-3', icon: '📅', title: 'Regular', text: 'Play the Daily Experiment 3 days in a row.',
      test: function (s) { return s.daily.streak >= 3; } },
    { id: 'daily-perfect', icon: '💎', title: 'Daily Perfect', text: 'Score 6 of 6 in a Daily Experiment.',
      test: function (s) { return s.daily.bestScore >= 6; } }
  ];
  /** Returns ids of achievements whose test passes but which are not yet recorded. */
  function newAchievements(state) {
    return ACHIEVEMENTS.filter(function (a) {
      return !state.achievements[a.id] && a.test(state);
    }).map(function (a) { return a.id; });
  }
  function achievement(id) { return ACHIEVEMENTS.filter(function (a) { return a.id === id; })[0] || null; }

  // ---------------------------------------------------------------- daily experiment
  function dateKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1; var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function dayNumber(key) { var p = key.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000); }
  /** Seed for the day's puzzles, the same for everyone on that date. */
  function daySeed(key) { return dayNumber(key) * 7919 + 17; }
  /** Returns the updated daily record after finishing a run on `key` with `score`. */
  function applyDaily(daily, key, score) {
    var out = { lastDate: key, streak: daily.streak, bestScore: Math.max(daily.bestScore, score), lastScore: score };
    if (!daily.lastDate) out.streak = 1;
    else {
      var gap = dayNumber(key) - dayNumber(daily.lastDate);
      if (gap === 0) out.streak = Math.max(1, daily.streak);
      else if (gap === 1) out.streak = daily.streak + 1;
      else out.streak = 1;
    }
    return out;
  }

  return {
    MAX_STARS: MAX_STARS, LAB_IDS: LAB_IDS, record: record, starsFor: starsFor, totalStars: totalStars, labStars: labStars,
    doneCount: doneCount, isUnlocked: isUnlocked, nextSuggestion: nextSuggestion,
    RANKS: RANKS, rankFor: rankFor, INSTRUMENTS: INSTRUMENTS, KITS: KITS, isSoundUnlocked: isSoundUnlocked,
    ACHIEVEMENTS: ACHIEVEMENTS, newAchievements: newAchievements, achievement: achievement,
    dateKey: dateKey, dayNumber: dayNumber, daySeed: daySeed, applyDaily: applyDaily
  };
});
