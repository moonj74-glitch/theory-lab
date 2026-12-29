/* Theory Lab — Ear Lab challenges (E1–E6) and the Daily Experiment with a visual mode for players without audio. */
(function (root) {
  'use strict';
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var ui = TL.ui; var h = ui.h; var art = TL.art;

  function chordNotes(rootMidi, quality) {
    return T.QUALITIES[quality].intervals.map(function (iv) { return rootMidi + iv; });
  }
  function chordMarks(notes, quality) {
    var marks = {}; var labels = ['R', '3', '5'];
    notes.forEach(function (m, i) { marks[m] = { cls: i === 1 ? 'mk-third' : 'mk-on', label: labels[i] }; });
    return marks;
  }
  function chordVisual(rootMidi, quality, title) {
    var notes = chordNotes(rootMidi, quality);
    var a = notes[1] - notes[0]; var b = notes[2] - notes[1];
    return h('figure', { class: 'viz-chord' },
      title ? h('figcaption', { class: 'viz-title' }, title) : null,
      h('div', { html: art.miniKeys(rootMidi - (T.isBlack(rootMidi) ? 1 : 0), rootMidi + 9, chordMarks(notes, quality), T.chordName(T.mod12(rootMidi), quality) + ' on a keyboard') }),
      h('p', { class: 'viz-cap' }, 'Root → middle: ' + T.halfSteps(a) + '. Middle → top: ' + T.halfSteps(b) + '. ' + (a === 4 ? 'Major: the middle note sits high.' : 'Minor: the middle note sits a half step lower.')));
  }

  var CONFIGS = {
    pitch: {
      adaptive: true, maxLevel: C.PITCH_GAPS.length - 1,
      make: function (rng, s) { return C.makePitchRound(rng, s.level); },
      question: function (r) { return 'Was the second note higher or lower than the first' + (r && r.options.indexOf('same') >= 0 ? ', or the same?' : '?'); },
      buttons: function (r) { return [{ label: '▶ Play both', play: 'both', main: true }, { label: 'Note 1', play: 'first' }, { label: 'Note 2', play: 'second' }]; },
      play: function (r, audio, which) {
        var t = audio.now() + 0.05;
        if (which !== 'second') audio.playNote(r.first, { time: t, duration: 0.65 });
        if (which !== 'first') audio.playNote(r.second, { time: which === 'second' ? t : t + 0.85, duration: 0.65 });
        return which === 'both' ? 1.6 : 0.8;
      },
      options: function (r) {
        var L = { higher: '⬆ Higher', lower: '⬇ Lower', same: '= Same' };
        return r.options.map(function (o) { return { value: o, label: L[o] }; });
      },
      check: C.checkPitch,
      visual: function (r, revealed) {
        return h('figure', { class: 'viz-pitch' }, h('div', { html: art.pitchLadder(r.first, r.second, revealed) }),
          h('p', { class: 'viz-cap' }, 'Each rung is one half step. Dot 2 is ' + (r.second === r.first ? 'level with' : r.second > r.first ? 'above' : 'below') + ' dot 1' + (r.second === r.first ? '.' : ' by ' + T.halfSteps(Math.abs(r.second - r.first)) + '.')));
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 4) game.bonus(id, 0); if (res.correct && r.gap === 1) game.bonus(id, 1); }
    },
    mood: {
      make: function (rng, s) { return C.makeMoodRound(rng, s.correct); },
      question: function (r) { return r.type === 'compare' ? 'Which one sounded darker: A or B? (That one is minor.)' : 'Is this chord major (bright) or minor (dark)?'; },
      buttons: function (r) {
        return r.type === 'compare'
          ? [{ label: '▶ Play A then B', play: 'both', main: true }, { label: 'A', play: 'A' }, { label: 'B', play: 'B' }]
          : [{ label: r.style === 'arpeggio' ? '▶ Play broken chord' : '▶ Play chord', play: 'both', main: true }];
      },
      play: function (r, audio, which) {
        var t = audio.now() + 0.05;
        if (r.type === 'compare') {
          if (which !== 'B') audio.playChord(chordNotes(r.root, r.order[0]), { time: t, duration: 1.1 });
          if (which !== 'A') audio.playChord(chordNotes(r.root, r.order[1]), { time: which === 'B' ? t : t + 1.45, duration: 1.1 });
          return which === 'both' ? 2.7 : 1.3;
        }
        audio.playChord(chordNotes(r.root, r.quality), { time: t, duration: r.style === 'arpeggio' ? 0.9 : 1.3, arpeggio: r.style === 'arpeggio', spread: 0.34 });
        return 1.6;
      },
      options: function (r) {
        return r.type === 'compare'
          ? [{ value: 'A', label: 'A was minor' }, { value: 'B', label: 'B was minor' }]
          : [{ value: 'major', label: '☀ Major (bright)' }, { value: 'minor', label: '☾ Minor (dark)' }];
      },
      check: C.checkMood,
      visual: function (r) {
        if (r.type === 'compare') return h('div', { class: 'viz-pair' }, chordVisual(r.root, r.order[0], 'Sound A'), chordVisual(r.root, r.order[1], 'Sound B'));
        return chordVisual(r.root, r.quality, r.style === 'arpeggio' ? 'Broken chord, bottom to top' : null);
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 4) game.bonus(id, 0); if (res.correct && r.style === 'arpeggio') game.bonus(id, 1); }
    },
    intervalEar: {
      make: function (rng, s) { return C.makeIntervalEarRound(rng, s.correct, s.missed); },
      question: function (r) { return (r.style === 'harmonic' ? 'Both notes sound together. ' : '') + 'Which interval is it?'; },
      buttons: function (r) { return [{ label: '▶ Play interval', play: 'both', main: true }]; },
      play: function (r, audio) {
        var t = audio.now() + 0.05; var top = r.root + r.semitones;
        if (r.style !== 'harmonic') { audio.playNote(r.root, { time: t, duration: 0.6 }); audio.playNote(top, { time: t + 0.7, duration: 0.6 }); }
        var ht = r.style === 'harmonic' ? t : t + 1.6;
        if (r.style !== 'melodic') { audio.playNote(r.root, { time: ht, duration: 1.0 }); audio.playNote(top, { time: ht, duration: 1.0 }); }
        return r.style === 'both' ? 2.8 : r.style === 'harmonic' ? 1.2 : 1.4;
      },
      options: function (r) { return r.options.map(function (s) { return { value: String(s), label: T.intervalName(s) }; }); },
      check: C.checkIntervalEar,
      visual: function (r) {
        var marks = {}; marks[r.root] = { cls: 'mk-on', label: '0' }; marks[r.root + r.semitones] = { cls: 'mk-third', label: String(r.semitones) };
        return h('figure', { class: 'viz-interval' },
          h('div', { html: art.miniKeys(r.root - (T.isBlack(r.root) ? 1 : 0), r.root + 13, marks, 'Interval on a keyboard') }),
          h('p', { class: 'viz-cap' }, 'Count the keys from the bottom note: ' + T.halfSteps(r.semitones) + ' = ' + T.intervalName(r.semitones).toLowerCase() + '.'));
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 3) game.bonus(id, 0); if (res.correct && r.style === 'harmonic') game.bonus(id, 1); }
    },
    diff: {
      adaptive: true, maxLevel: C.DIFF_SIZES.length - 1,
      make: function (rng, s) { return C.makeDiffRound(rng, s.level); },
      question: function (r) { return r.step === 'index' ? 'Which note changed in the second version?' : 'Did note ' + (r.changed + 1) + ' go higher or lower?'; },
      buttons: function () { return [{ label: '▶ Play both', play: 'both', main: true }, { label: 'First', play: 'a' }, { label: 'Second', play: 'b' }]; },
      play: function (r, audio, which, onNote) {
        var t = audio.now() + 0.05; var gap = 0.42;
        var playMel = function (mel, at, tag) {
          mel.forEach(function (m, i) {
            audio.playNote(m, { time: at + i * gap, duration: 0.36 });
            if (onNote) onNote(tag, i, (at + i * gap - audio.now()) * 1000);
          });
        };
        if (which !== 'b') playMel(r.a, t, 'a');
        if (which !== 'a') playMel(r.b, which === 'b' ? t : t + 4 * gap + 0.6, 'b');
        return which === 'both' ? 8 * gap + 0.9 : 4 * gap + 0.3;
      },
      options: function (r) {
        return r.step === 'index'
          ? ['1', '2', '3', '4'].map(function (v) { return { value: v, label: 'Note ' + v }; })
          : [{ value: 'higher', label: '⬆ Higher' }, { value: 'lower', label: '⬇ Lower' }];
      },
      check: C.checkDiff,
      visual: function (r, revealed) {
        return h('figure', { class: 'viz-contour' }, h('div', { html: art.contour(r.a, r.b, revealed ? r.changed : -1) }),
          h('p', { class: 'viz-cap' }, revealed ? 'Note ' + (r.changed + 1) + ' moved ' + (r.delta > 0 ? 'up' : 'down') + ' ' + T.halfSteps(Math.abs(r.delta)) + '.' : 'Compare the two shapes dot by dot.'));
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 3) game.bonus(id, 0); if (res.correct && Math.abs(r.delta) === 1) game.bonus(id, 1); }
    },
    rhythmMatch: {
      make: function (rng, s) { return C.makeRhythmMatchRound(rng, s.correct); },
      question: function () { return 'Which card matches the rhythm you heard?'; },
      buttons: function () { return [{ label: '▶ Play rhythm', play: 'both', main: true }]; },
      play: function (r, audio, which, onNote) {
        var spb = 60 / r.tempo; var t = audio.now() + 0.05; var at = 0; var right = r.cards[r.options.indexOf(r.answer)];
        for (var b = 0; b < 4; b++) audio.click({ time: t + b * spb, accent: b === 0 });
        right.forEach(function (id, i) {
          var d = T.DURATIONS[id];
          if (!d.rest) audio.playNote(72, { time: t + at * spb, duration: d.beats * spb * 0.85, instrument: 'marimba' });
          if (onNote) onNote('r', i, (t + at * spb - audio.now()) * 1000);
          at += d.beats;
        });
        return 4 * spb + 0.3;
      },
      options: function (r) {
        return r.options.map(function (l, i) {
          return { value: l, node: h('span', { class: 'rm-card' }, h('b', { class: 'rm-letter' }, l),
            h('span', { class: 'rm-notes', 'aria-label': C.rhythmWords(r.cards[i]) }, r.cards[i].map(function (id) { return h('span', { class: 'rm-note' + (T.DURATIONS[id].rest ? ' rest' : ''), html: art.noteIcon(id) }); }))) };
        });
      },
      wide: true,
      check: C.checkRhythmMatch,
      visual: function (r, revealed) {
        var right = r.cards[r.options.indexOf(r.answer)];
        return h('figure', { class: 'viz-rhythm' },
          h('figcaption', { class: 'viz-title' }, 'The rhythm as a timeline (' + r.tempo + ' BPM)'),
          h('div', { class: 'rm-timeline' }, right.map(function (id) { var d = T.DURATIONS[id]; return h('span', { class: 'rm-seg' + (d.rest ? ' rest' : ''), style: { flexGrow: d.beats } }, d.rest ? 'rest' : T.formatBeats(d.beats)); })),
          h('p', { class: 'viz-cap' }, revealed ? 'Card ' + r.answer + ': ' + C.rhythmWords(right) + '.' : 'Long bars ring longer; hatched bars are rests.'));
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 3) game.bonus(id, 0); if (res.correct && r.tempo >= 110) game.bonus(id, 1); }
    },
    homeBase: {
      make: function (rng, s) { return C.makeHomeRound(rng, s.correct); },
      question: function (r) { return r.type === 'finished' ? 'Did that sound finished (home) or unfinished (away)?' : 'Which chord did it end on?'; },
      buttons: function () { return [{ label: '▶ Play progression', play: 'both', main: true }]; },
      play: function (r, audio) {
        var t = audio.now() + 0.05; var d = 0.9;
        r.chords.forEach(function (num, i) {
          audio.playChord(HOME_V[num], { time: t + i * d, duration: i === 3 ? 1.6 : d * 0.95 });
          audio.playNote(HOME_BASS[num], { time: t + i * d, duration: i === 3 ? 1.6 : d * 0.9, velocity: 0.7 });
        });
        return 4 * d + 0.9;
      },
      options: function (r) {
        return r.type === 'finished'
          ? [{ value: 'home', label: '⌂ Home (finished)' }, { value: 'away', label: '↗ Away (unfinished)' }]
          : r.options.map(function (n) { return { value: n, label: n + ' (' + C.HOME_NAMES[n] + ')' }; });
      },
      check: C.checkHome,
      visual: function (r, revealed) {
        var last = HOME_V[r.ending]; var marks = {};
        last.forEach(function (m) { marks[m] = { cls: m % 12 === 0 ? 'mk-third' : 'mk-on', label: T.pcName(m) }; });
        return h('figure', { class: 'viz-home' },
          h('div', { class: 'home-row' }, r.chords.map(function (n, i) { return h('span', { class: 'home-box' + (i === 3 ? ' last' : '') }, i < 3 || revealed ? n : '?'); })),
          h('div', { html: art.miniKeys(57, 72, marks, 'Last chord on a keyboard') }),
          h('p', { class: 'viz-cap' }, 'Last chord: ' + C.HOME_NAMES[r.ending] + '. Home in C is C major (C-E-G); its root C is highlighted when present.'));
      },
      bonus: function (r, res, s, game, id) { if (s.streak >= 4) game.bonus(id, 0); if (res.correct && r.ending === 'vi') game.bonus(id, 1); }
    },
    // Daily Experiment only (from the Melody Lab): the staff is the question, so it always shows.
    staffName: {
      alwaysVisual: true,
      make: function (rng) { return C.makeStaffRound(rng); },
      question: function () { return 'Which note is on the staff?'; },
      buttons: function () { return [{ label: '▶ Play note', play: 'both', main: true }]; },
      play: function (r, audio) { audio.playNote(r.midi, { time: audio.now() + 0.05, duration: 0.8 }); return 1; },
      options: function (r) { return r.options.map(function (l) { return { value: l, label: l }; }); },
      check: C.checkStaffName,
      visual: function (r) {
        return h('figure', { class: 'viz-staff' }, h('div', { class: 'staff-box', html: art.staff([{ midi: r.midi, name: T.pcName(r.midi), cls: 'n-now' }], {}) }),
          h('p', { class: 'viz-cap' }, 'Lines from the bottom: E G B D F. Spaces: F A C E.'));
      },
      bonus: function () {}
    }
  };
  var HOME_V = { I: [60, 64, 67], ii: [62, 65, 69], IV: [60, 65, 69], V: [59, 62, 67], vi: [60, 64, 69] };
  var HOME_BASS = { I: 48, ii: 50, IV: 53, V: 43, vi: 45 };

  /** Shared puzzle loop. A challenge uses one puzzle type until `need` answers are right;
   *  the Daily Experiment runs a fixed list of mixed puzzles once. */
  function mount(ctx, daily) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var s = { correct: 0, streak: 0, level: 0, completed: false, missed: {} };
    var plan = daily ? daily.plan : null;
    var pos = -1; var score = 0;
    var cfg = daily ? null : CONFIGS[c.tool];
    var round = null; var answered = false; var revealed = false;
    // Sound counts as off when the engine cannot play or the top-bar speaker is muted.
    function soundOff() { return !audio.canPlay() || (game.isMuted ? game.isMuted() : false); }
    var visualOn = game.settings().visual || soundOff();

    var dots = h('div', { class: 'ear-dots', 'aria-hidden': 'true' });
    var count = h('div', { class: 'ear-count' });
    var question = h('h3', { class: 'ear-q', tabindex: '-1' });
    var listen = h('div', { class: 'listen' });
    var optionsBox = h('div', { class: 'ear-options', role: 'group', 'aria-label': 'Answers' });
    var vizBox = h('div', { class: 'viz' });
    var nextBtn = h('button', { type: 'button', class: 'btn btn-primary next-round', hidden: true, onclick: function () { newRound(); } }, daily ? 'Next puzzle →' : 'Next sound →');
    var visualToggle = TL.labs.chord.toggle('Visual mode: show me the sound', visualOn, function (on) {
      visualOn = on; game.setSetting('visual', on); renderViz();
      ctx.guide.say(on ? 'Visual mode is on. Each puzzle shows a picture of the sound, so you can answer by sight as well as by ear.' : 'Visual mode is off. You will see the picture after you answer.', 'happy');
    });
    var noAudio = h('p', { class: 'notice' });
    function updateNotice() {
      var off = soundOff();
      noAudio.hidden = !(off && visualOn);
      noAudio.textContent = off && audio.canPlay()
        ? 'Sound is muted, so visual mode is on. Unmute from the top bar any time.'
        : 'Sound is off right now, so visual mode is on. Turn sound on from the top bar any time.';
    }
    updateNotice();
    // Settings and the top-bar mute apply live, without restarting the round.
    game.onSetting(function (k, v) {
      if (k === 'visual') visualOn = !!v;
      else if (k === 'muted') visualOn = v ? true : (game.settings().visual || soundOff());
      else return;
      visualToggle.set(visualOn); updateNotice(); renderViz();
    });
    var panel = h('div', { class: 'panel ear-panel' },
      h('div', { class: 'ear-progress' }, count, dots),
      noAudio,
      h('div', { class: 'ear-main' },
        h('div', { class: 'ear-left' }, listen, question, optionsBox, nextBtn),
        h('div', { class: 'ear-right' }, vizBox)),
      h('div', { class: 'kb-tools' }, visualToggle.el));
    ctx.stage.appendChild(panel);

    function renderProgress() {
      ui.clear(dots);
      if (daily) {
        count.textContent = 'Puzzle ' + Math.min(pos + 1, plan.length) + ' of ' + plan.length + '  ·  score ' + score;
        for (var k = 0; k < plan.length; k++) dots.appendChild(h('span', { class: 'dot' + (k < pos || (k === pos && answered) ? (plan[k].right ? ' on' : ' miss') : '') }));
        return;
      }
      count.textContent = 'Correct: ' + Math.min(s.correct, c.need) + ' of ' + c.need + (s.correct > c.need ? '  (+' + (s.correct - c.need) + ' extra)' : '') + (s.streak >= 2 ? '  ·  streak ' + s.streak : '');
      for (var i = 0; i < c.need; i++) dots.appendChild(h('span', { class: 'dot' + (i < s.correct ? ' on' : '') }));
    }
    function playRound(which) {
      if (!round) return;
      audio.cancelAll(); // a new playback replaces any sound still ringing
      ctx.setListening(true);
      var dur = cfg.play(round, audio, which, function (tag, i, ms) {
        ctx.later(function () {
          var dot = null;
          if (tag === 'r') dot = vizBox.querySelectorAll('.rm-seg')[i];
          else { var el = vizBox.querySelectorAll('.contour .ct-dot'); dot = el[(tag === 'b' ? 4 : 0) + i]; }
          if (dot) { dot.classList.add('sing'); setTimeout(function () { dot.classList.remove('sing'); }, 300); }
        }, Math.max(0, ms));
      });
      ctx.later(function () { ctx.setListening(false); }, (dur || 1) * 1000);
    }
    function renderListen() {
      ui.clear(listen);
      cfg.buttons(round).forEach(function (b) {
        listen.appendChild(h('button', { type: 'button', class: 'btn ' + (b.main ? 'btn-play btn-primary' : 'btn-ghost btn-sm'), 'data-play': b.play, onclick: function () { playRound(b.play); } }, b.label));
      });
    }
    function renderOptions() {
      ui.clear(optionsBox);
      optionsBox.classList.toggle('wide', !!cfg.wide);
      question.textContent = cfg.question(round);
      cfg.options(round).forEach(function (o) {
        optionsBox.appendChild(h('button', {
          type: 'button', class: 'btn btn-answer', 'data-value': o.value, disabled: answered,
          'aria-label': o.node ? 'Card ' + o.value + ': ' + o.node.querySelector('.rm-notes').getAttribute('aria-label') : null,
          onclick: function () { answer(o.value, this); }
        }, o.node || o.label));
      });
    }
    function renderViz() {
      ui.clear(vizBox);
      if (!round) return;
      if (visualOn || revealed || cfg.alwaysVisual) vizBox.appendChild(cfg.visual(round, revealed));
      else vizBox.appendChild(h('div', { class: 'viz-hidden' }, h('span', { 'aria-hidden': 'true' }, '👁'), h('p', {}, 'The picture of this sound appears after you answer. Turn on visual mode to see it first.')));
    }
    function rightValue() {
      return round.step === 'direction' ? (round.delta > 0 ? 'higher' : 'lower') : round.step === 'index' ? String(round.changed + 1) : String(round.answer);
    }
    function answer(value, btn) {
      if (answered || !round) return;
      var res = cfg.check(round, value);
      if (res.next) {
        round.step = res.next;
        audio.sfx('good');
        renderOptions();
        optionsBox.querySelector('button').focus();
        ctx.guide.say(res.message, 'excited');
        return;
      }
      var previousLevel = s.level;
      answered = true; revealed = true;
      if (res.correct) {
        s.correct++; s.streak++; score++;
        if (cfg.adaptive) s.level = Math.min(cfg.maxLevel, s.level + 1);
        audio.sfx('good');
        if (btn) btn.classList.add('right');
      } else {
        s.streak = 0;
        if (round.semitones !== undefined) s.missed[round.semitones] = (s.missed[round.semitones] || 0) + 1;
        if (cfg.adaptive) s.level = Math.max(0, s.level - 1);
        audio.sfx('soft');
        if (btn) btn.classList.add('wrong');
        var good = optionsBox.querySelector('[data-value="' + rightValue() + '"]');
        if (good) good.classList.add('right');
      }
      if (!daily) game.earStreak(s.streak);
      if (daily) plan[pos].right = res.correct;
      else cfg.bonus(round, res, s, game, c.id);
      var btns = optionsBox.querySelectorAll('button'); for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
      renderProgress(); renderViz();
      if (daily) {
        ctx.guide.say(res.message, res.correct ? 'excited' : 'think');
        if (pos === plan.length - 1) {
          var result = function (scored) {
            if (!ctx.stage.isConnected) return;
            daily.practice = !scored;
            ctx.later(finishDaily, 900);
          };
          if (daily.practice) result(false);
          else game.dailyDone(daily.key, score, result);
          return;
        }
        nextBtn.hidden = false; nextBtn.focus();
        return;
      }
      var extra = res.correct ? '' : (s.level < previousLevel ? ' No penalty: the next sound is a little easier.' : ' No penalty, just listen for it next time.');
      ctx.guide.say(res.message + extra, res.correct ? 'excited' : 'think');
      nextBtn.hidden = false;
      if (s.correct >= c.need && !s.completed) {
        s.completed = true;
        game.complete(c.id);
      } else nextBtn.focus();
    }
    function newRound() {
      var advancing = !!round;
      if (daily) {
        pos++;
        cfg = CONFIGS[plan[pos].type];
        round = plan[pos].round;
      } else round = cfg.make(ctx.rng, s);
      answered = false; revealed = false;
      nextBtn.hidden = true;
      renderListen(); renderOptions(); renderViz(); renderProgress();
      if (audio.canPlay()) ctx.later(function () { playRound('both'); }, 350);
      if (daily) ctx.guide.say(DAILY_NAMES[plan[pos].type] + ': ' + cfg.question(round), 'happy');
      else if (advancing) ctx.guide.say(cfg.question(round), 'happy');
      if (advancing) question.focus();
    }
    function finishDaily() {
      // Practice runs never change today's score, the streak or the best score.
      var rec = game.state().daily;
      ui.clear(panel);
      panel.appendChild(h('div', { class: 'daily-result' },
        h('h2', { tabindex: '-1' }, (daily.practice ? 'Practice score: ' : 'Today’s score: ') + score + ' of ' + plan.length),
        h('div', { class: 'ear-dots big', 'aria-hidden': 'true' }, plan.map(function (p) { return h('span', { class: 'dot ' + (p.right ? 'on' : 'miss') }); })),
        h('ul', { class: 'records' },
          h('li', {}, 'Day streak: ', h('strong', {}, rec.streak + (rec.streak === 1 ? ' day' : ' days'))),
          h('li', {}, 'Best daily score: ', h('strong', {}, rec.bestScore + ' of 6'))),
        h('p', { class: 'muted' }, daily.practice
          ? 'Practice runs use fresh puzzles and do not change today’s score. A new daily set arrives tomorrow.'
          : 'A new set of puzzles arrives tomorrow. Playing again today is practice; your streak only counts once a day.'),
        h('div', { class: 'modal-actions' },
          h('button', { type: 'button', class: 'btn btn-primary', id: 'daily-again', onclick: function () { TL.app.route(); } }, 'Practice again'),
          h('a', { class: 'btn btn-ghost', href: '#hub' }, 'Back to the lab'))));
      var heading = panel.querySelector('.daily-result h2');
      if (ui.modalOpen()) ui.announce(heading.textContent);
      else heading.focus();
      audio.sfx(score >= 5 ? 'fanfare' : 'good');
      if (score >= 5) ui.confetti();
      ctx.guide.say(score === plan.length ? 'A perfect day in the lab!' : score >= 4 ? 'Strong work. See you tomorrow for a fresh set.' : 'Every puzzle is practice. Come back tomorrow and the streak keeps growing.', score >= 4 ? 'cheer' : 'happy');
    }
    newRound();
    if (!daily) ctx.guide.say(c.intro, 'happy');
    ctx.debug = { state: s, round: function () { return round; }, answer: answer, newRound: newRound, score: function () { return score; }, pos: function () { return pos; } };
  }

  var DAILY_NAMES = { pitch: 'High or low', mood: 'Bright or dark', intervalEar: 'Interval', diff: 'Spot the difference', rhythmMatch: 'Rhythm match', homeBase: 'Home base', staffName: 'Staff reading' };
  /** Today's six puzzles: six different types, mid difficulty, the same for everyone on a date. */
  function dailyPlan(key, seed) {
    var rng = T.makeRng(seed === undefined ? TL.progress.daySeed(key) : seed);
    var mid = { pitch: { level: 3, correct: 3 }, mood: { correct: 3 }, intervalEar: { correct: 3 }, diff: { level: 1 }, rhythmMatch: { correct: 2 }, homeBase: { correct: 4 } };
    return T.shuffle(rng, Object.keys(DAILY_NAMES)).slice(0, 6).map(function (type) {
      return { type: type, round: CONFIGS[type].make(rng, Object.assign({ correct: 0, level: 0, streak: 0 }, mid[type])), right: false };
    });
  }
  /** practice: today's run is already scored, so this run gets fresh puzzles and is not recorded. */
  function mountDaily(ctx, key, practice) {
    var seed = practice ? ((TL.progress.daySeed(key) ^ Date.now()) >>> 0) : undefined;
    return mount(ctx, { key: key, plan: dailyPlan(key, seed), practice: !!practice });
  }

  TL.labs = TL.labs || {};
  TL.labs.ear = { mount: function (ctx) { return mount(ctx); }, mountDaily: mountDaily, dailyPlan: dailyPlan, CONFIGS: CONFIGS };
})(typeof self !== 'undefined' ? self : this);
