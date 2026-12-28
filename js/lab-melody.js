/* Theory Lab — Melody Lab challenges (M1–M6): reading the staff, steps and leaps, minor scales,
 * key signatures, landing a tune on home, and writing a melody over chords.
 * Reuses the Chord Lab's keyboard station (keyboard + staff + task panel). */
(function (root) {
  'use strict';
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var ui = TL.ui; var h = ui.h; var art = TL.art;
  var chord = TL.labs.chord;

  function playSeq(audio, notes, gap) {
    var t = audio.now() + 0.08;
    notes.forEach(function (m, i) { audio.playNote(m, { time: t + i * gap, duration: gap * 0.92 }); });
    return notes.length * gap;
  }
  function keyMarks(list, cls) { var marks = {}; list.forEach(function (m) { marks[m] = cls; }); return marks; }
  /** The nearest key on the visible keyboard with pitch class `pc`. */
  function keyFor(kb, pc, near) {
    var best = null;
    for (var m = kb.start; m <= kb.end; m++) if (T.mod12(m) === T.mod12(pc) && (best === null || Math.abs(m - near) < Math.abs(best - near))) best = m;
    return best;
  }

  // ---------------------------------------------------------------- M1 Staff Spotter
  function staffSpotter(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var idx = 0; var done = false; var misses = 0; var labelsUsed = false; var run = 0; var clean = true; var targets;
    var st = chord.station(ctx, {
      mode: 'play',
      tools: function () { return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-action': 'hear-note', onclick: function () { if (!done) audio.playNote(targets[idx], {}); } }, '▶ Hear the note')]; },
      onPress: function (m) {
        if (done) return;
        var t = targets[idx]; var res = C.checkStaffRead(t, m);
        if (!res.correct) {
          clean = false; run = 0; misses++;
          st.kb.flash(m, 'oops');
          if (misses >= 2) st.kb.setMarks(keyMarks([t], 'hint'));
          ctx.guide.say(res.message + (misses >= 2 ? ' The glowing key is the note on the staff.' : ''), 'think');
          return;
        }
        if (st.kb.labels) labelsUsed = true;
        run = clean ? run + 1 : 0; clean = true; // a note that took two tries does not start the streak
        if (run >= 4) game.bonus(c.id, 1);
        misses = 0; st.kb.setMarks({}); st.kb.flash(m, 'good'); audio.sfx('good');
        idx++;
        if (idx >= targets.length) {
          done = true; render();
          if (!labelsUsed) game.bonus(c.id, 0);
          ctx.guide.say(res.message + ' Six for six. You can read the treble staff!', 'cheer');
          game.complete(c.id);
          return;
        }
        render();
        ctx.guide.say(res.message + ' Next note.', 'excited');
      }
    });
    targets = C.staffTargets(ctx.rng, st.kb.end);
    function render() {
      var t = targets[Math.min(idx, targets.length - 1)];
      st.staffBox.innerHTML = art.staff(done ? [] : [{ midi: t, name: T.pcName(t), cls: 'n-now' }], {});
      st.readName.textContent = done ? 'All read!' : 'Note ' + (idx + 1) + ' of ' + targets.length;
      st.readSub.textContent = done ? 'Lines: E G B D F. Spaces: F A C E.' : 'Find the note on the staff. Higher on the staff = further right.';
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, done ? 'Six notes read!' : 'Play the note shown on the staff'));
      st.task.appendChild(chord.chips(targets, idx, function (m, i, s) { return s === 'done' ? '✓ ' + T.noteName(m) : String(i + 1); }));
    }
    render();
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { targets: targets, kb: st.kb, index: function () { return idx; } };
  }

  // ---------------------------------------------------------------- M2 Steps and Leaps
  function stepsAndLeaps(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var round = 0; var pos = 0; var errors = 0; var misses = 0; var hidden = false; var memory = false; var done = false; var mels;
    var hide; var peek = 0;
    var peeks = 0; // only goes up, so an old timer never closes a newer look
    // Visual mode (or no sound): a hidden melody is shown for a few seconds instead of heard, so the memory star stays reachable.
    function seeIt() { return !!game.settings().visual || game.isMuted() || !audio.canPlay(); }
    var st = chord.station(ctx, {
      mode: 'play',
      tools: function () {
        hide = chord.toggle('Hide the staff (play from memory)', false, function (on) {
          hidden = on; memory = on && pos === 0; render();
          if (on) { ctx.guide.say('Staff hidden. ' + (seeIt() ? 'Watch it for a moment' : 'Listen') + ', then play it back from memory.' + (pos > 0 ? ' Start the next melody hidden to earn the memory star.' : ''), 'happy'); hear(); }
        });
        return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-action': 'hear-melody', onclick: hear }, seeIt() ? '▶ Show and play the melody' : '▶ Hear the melody'), hide.el];
      },
      onPress: function (m) {
        if (done) return;
        if (peek) { peek = 0; render(); }
        var mel = mels[round]; var res = C.checkMelodyNote(mel, pos, m);
        if (!res.correct) {
          errors++; misses++;
          st.kb.flash(m, 'oops');
          if (misses >= 2) st.kb.setMarks(keyMarks([mel[pos]], 'hint'));
          ctx.guide.say(res.message + (misses >= 2 ? ' That key is glowing now.' : ''), 'think');
          return;
        }
        misses = 0; st.kb.setMarks({}); st.kb.flash(m, 'good');
        pos++;
        if (pos < mel.length) { render(); ctx.guide.say(res.message, 'excited'); return; }
        if (errors === 0) game.bonus(c.id, 0);
        if (hidden && memory) game.bonus(c.id, 1);
        var shape = C.melodyShape(mel);
        var summary = 'Melody ' + (round + 1) + ' played: ' + shape.steps + (shape.steps === 1 ? ' step' : ' steps') + ', ' + shape.leaps + (shape.leaps === 1 ? ' leap' : ' leaps') + (shape.repeats ? ', ' + shape.repeats + (shape.repeats === 1 ? ' repeat' : ' repeats') : '') + '.';
        audio.sfx('good');
        ctx.later(function () { playSeq(audio, mel, 0.4); }, 350);
        round++; pos = 0; errors = 0; memory = hidden;
        if (round >= mels.length) {
          done = true; render();
          ctx.guide.say(summary + ' Three melodies read. Steps keep a tune smooth; leaps give it a lift.', 'cheer');
          game.complete(c.id);
          return;
        }
        render();
        ctx.guide.say(summary + ' Next melody: ' + (round === 1 ? 'it has one leap in it.' : 'two leaps this time.'), 'excited');
      }
    });
    mels = C.melodyRounds(ctx.rng, st.kb.end);
    game.onSetting(function (k) {
      if (k !== 'visual' && k !== 'muted') return;
      ctx.stage.querySelector('[data-action="hear-melody"]').textContent = seeIt() ? '▶ Show and play the melody' : '▶ Hear the melody';
      if (hidden && !done) { if (seeIt()) hear(); else { peek = 0; render(); } }
    });
    function hear() {
      if (done) return;
      var len = game.isMuted() ? mels[round].length * 0.45 : playSeq(audio, mels[round], 0.45);
      if (hidden && seeIt()) {
        var mine = peek = ++peeks; render();
        ctx.later(function () { if (peek === mine) { peek = 0; render(); } }, len * 1000 + 2000);
      }
    }
    function render() {
      var mel = mels[Math.min(round, mels.length - 1)];
      if (hidden && !done && !peek) st.staffBox.innerHTML = '<div class="staff-hidden">Staff hidden<br><small>' + (seeIt() ? 'Press Show and play the melody' : 'Press Hear the melody') + '</small></div>';
      else st.staffBox.innerHTML = art.staff(mel.map(function (m, i) { return { midi: m, name: T.pcName(m), cls: done || i < pos ? 'n-done' : i === pos ? 'n-now' : 'n-sel' }; }), { sequence: true });
      st.readName.textContent = done ? 'Done!' : 'Note ' + (pos + 1) + ' of ' + mel.length;
      st.readSub.textContent = 'Step = next line or space. Leap = skip one or more.';
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, done ? 'Three melodies played!' : h('span', {}, 'Melody ' + (round + 1) + ' of 3: ', h('b', { class: 'target-name' }, round === 0 ? 'steps' : round === 1 ? 'one leap' : 'two leaps'))));
      if (!done) st.task.appendChild(chord.chips(mel, pos, function (m, i, s) { return s === 'done' ? (i === 0 ? '✓ start' : '✓ ' + C.moveName(mel[i - 1], m)) : String(i + 1); }));
    }
    render();
    ctx.guide.say(c.intro, 'happy');
    ctx.later(hear, 500);
    ctx.debug = { melodies: mels, kb: st.kb, round: function () { return round; }, pos: function () { return pos; }, hide: function (on) { if (hide.on !== on) hide.el.click(); } };
  }

  // ---------------------------------------------------------------- M4 Key Signatures
  function keySignatures(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var rounds = C.keySigRounds(ctx.rng); var round = 0; var phase = 'find'; var found = [];
    var allFirst = true; var misses = 0; var done = false;
    var hinted = false; // a glowing hint was shown in this round
    var st = chord.station(ctx, {
      mode: 'play',
      onPress: function (m) {
        if (done) return;
        var sig = rounds[round];
        if (phase === 'find') {
          var r = C.checkSigNote(sig, found, m);
          if (r.status === 'found') {
            found.push(T.mod12(m)); misses = 0; st.kb.setMarks(found.length ? keyMarks(found.map(function (pc) { return keyFor(st.kb, pc, m); }), 'good') : {});
            st.kb.flash(m, 'good'); audio.sfx('good');
            if (found.length === sig.count) { phase = 'home'; render(); ctx.guide.say(r.message + ' That is the whole key signature. Now play the home note of the major key.', 'excited'); }
            else { render(); ctx.guide.say(r.message + ' Find the next one.', 'excited'); }
          } else if (r.status === 'repeat') ctx.guide.say(r.message, 'happy');
          else {
            st.kb.flash(m, 'oops'); misses++;
            if (misses >= 2) {
              hinted = true;
              var next = C.sigAccidentals(sig).filter(function (a) { return found.indexOf(a.pc) < 0; })[0];
              st.kb.setMarks(keyMarks([keyFor(st.kb, next.pc, m)], 'hint'));
            }
            ctx.guide.say(r.message + (misses >= 2 ? ' One of them is glowing.' : ''), 'think');
          }
          return;
        }
        var res = C.checkKeyHome(sig, m);
        if (!res.correct) {
          allFirst = false; misses++;
          st.kb.flash(m, 'oops');
          if (misses >= 2) { hinted = true; st.kb.setMarks(keyMarks([keyFor(st.kb, sig.pc, m)], 'hint')); }
          ctx.guide.say(res.message + (misses >= 2 ? ' Home is glowing.' : ''), 'think');
          return;
        }
        misses = 0; st.kb.setMarks({}); st.kb.flash(m, 'good'); audio.sfx('good');
        if (sig.count >= 3 && !hinted) game.bonus(c.id, 1);
        var base = 60 + sig.pc; if (base > 66) base -= 12;
        ctx.later(function () { playSeq(audio, C.scaleNotes(base, 'major'), 0.22); }, 300);
        round++;
        if (round >= rounds.length) {
          done = true; render();
          if (allFirst) game.bonus(c.id, 0);
          ctx.guide.say(res.message + ' Four key signatures decoded. You can find a major key from its signature now.', 'cheer');
          game.complete(c.id);
          return;
        }
        phase = 'find'; found = []; hinted = false; render();
        ctx.guide.say(res.message + ' Next: ' + C.sigWords(rounds[round]) + '. Play the notes it changes.', 'excited');
      }
    });
    function render() {
      var sig = rounds[Math.min(round, rounds.length - 1)];
      st.staffBox.innerHTML = art.staff([], { keySig: { type: sig.type, count: sig.count } });
      st.readName.textContent = done ? 'Done!' : C.sigWords(sig);
      st.readSub.textContent = done ? 'Sharps: F C G D A E B. Flats: B E A D G C F.' : phase === 'find' ? 'Play each note the key signature changes.' : 'Now play the home note of the major key.';
      ui.clear(st.task);
      if (done) { st.task.appendChild(h('div', { class: 'task-title' }, 'Four key signatures decoded!')); return; }
      st.task.appendChild(h('div', { class: 'task-title' }, h('span', {}, 'Key signature ' + (round + 1) + ' of 4: ', h('b', { class: 'target-name' }, C.sigWords(sig)))));
      var steps = C.sigAccidentals(sig).map(function (a) { return { label: a.name, got: found.indexOf(a.pc) >= 0 }; });
      steps.push({ label: 'home', got: false });
      // Unlike ordered challenges, any still-missing item is a valid next choice.
      st.task.appendChild(h('ol', { class: 'chips' }, steps.map(function (step, i) {
        var home = i === steps.length - 1;
        var active = !step.got && (home === (phase === 'home'));
        return h('li', { class: 'chip ' + (step.got ? 'done' : active ? 'now' : 'next'),
          'aria-current': home && active ? 'step' : null },
          step.got ? '✓ ' + step.label : home ? 'Home note?' : '?');
      })));
    }
    render();
    ctx.guide.say(c.intro + ' First: ' + C.sigWords(rounds[0]) + '.', 'happy');
    ctx.debug = { rounds: rounds, kb: st.kb, round: function () { return round; }, phase: function () { return phase; } };
  }

  // ---------------------------------------------------------------- M5 Finish the Tune
  function finishTune(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var rounds = C.tuneRounds(ctx.rng); var round = 0; var allFirst = true; var misses = 0; var done = false; var busy = false; var ending = null;
    var st = chord.station(ctx, {
      mode: 'play',
      tools: function () { return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-action': 'hear-tune', onclick: function () { if (!busy && !done) playTune(rounds[round]); } }, '▶ Hear the tune')]; },
      onPress: function (m) {
        if (done || busy) return;
        var t = rounds[round]; var res = C.checkFinish(t, m);
        if (!res.correct) {
          allFirst = false; misses++;
          st.kb.flash(m, 'oops');
          ctx.later(function () { playSeq(audio, t.notes.slice(-2).concat([m]), 0.36); }, 450);
          if (misses >= 2) st.kb.setMarks(keyMarks([t.home], 'hint'));
          ctx.guide.say(res.message + (misses >= 2 ? ' Try the glowing key.' : ''), 'think');
          return;
        }
        if (res.byStep) game.bonus(c.id, 1);
        misses = 0; st.kb.setMarks({}); st.kb.flash(m, 'good');
        ending = m; busy = true; render();
        if (round + 1 === rounds.length) {
          if (allFirst) game.bonus(c.id, 0);
          game.earn(c.id);
        }
        ctx.guide.say(res.message + (res.byStep ? ' And you landed by step, the smoothest way home.' : ''), 'cheer');
        var dur = playSeq(audio, t.notes.concat([m]), 0.36);
        ctx.later(function () {
          busy = false; ending = null; round++;
          if (round >= rounds.length) {
            done = true; render();
            ctx.guide.say('Four tunes brought home. Your ears know where the tonic lives.', 'cheer');
            game.complete(c.id);
            return;
          }
          render();
          ctx.guide.say('Next tune, in ' + rounds[round].key + ' major. Listen, then play the last note.', 'excited');
          playTune(rounds[round]);
        }, dur * 1000 + 600);
      }
    });
    function playTune(t) {
      var t0 = audio.now() + 0.08;
      C.tunePlan(t).forEach(function (e) {
        if (e.type === 'chord') audio.playChord(e.midis, { time: t0 + e.time, duration: 0.9, velocity: 0.55 });
        else audio.playNote(e.midi, { time: t0 + e.time, duration: 0.39 });
      });
    }
    function spell(t) { return function (m) { return T.pcName(m, t.key === 'F' ? 'flat' : null); }; }
    function render() {
      var t = rounds[Math.min(round, rounds.length - 1)]; var sp = spell(t);
      var sig = C.KEY_SIGS[t.key];
      var notes = t.notes.map(function (m) { return { midi: m, name: sp(m), cls: 'n-sel' }; });
      if (ending !== null) notes.push({ midi: ending, name: sp(ending), cls: 'n-done' });
      st.staffBox.innerHTML = art.staff(done ? [] : notes, { sequence: true, slots: 8, width: 300, keySig: sig ? { type: sig.type, count: sig.count } : null });
      st.readName.textContent = done ? 'Done!' : t.key + ' major';
      st.readSub.textContent = done ? 'The tonic is home.' : 'Which note makes the tune sound finished?';
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, done ? 'Four tunes finished!' : h('span', {}, 'Tune ' + (round + 1) + ' of 4 in ', h('b', { class: 'target-name' }, t.key + ' major'), ': play the last note')));
      st.task.appendChild(chord.chips(rounds, round, function (r, i, s) { return (s === 'done' ? '✓ ' : '') + r.key; }));
    }
    render();
    ctx.guide.say(c.intro, 'happy');
    ctx.later(function () { playTune(rounds[0]); }, 600);
    ctx.debug = { rounds: rounds, kb: st.kb, round: function () { return round; }, busy: function () { return busy; } };
  }

  // ---------------------------------------------------------------- M6 Melody Maker
  function melodyMaker(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    // First play is in C major (white keys only); replays alternate with G major for variety.
    var rec = game.state().challenges[c.id]; var keyPc = rec && rec.plays % 2 ? 7 : 0;
    var keyName = T.rootName(keyPc, 'major');
    var round = 0; var notes = []; var done = false; var busy = false;
    var undo = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-action': 'undo-note', onclick: function () { if (!busy && notes.length) { notes.pop(); render(); prompt(); } } }, '↶ Undo note');
    var st = chord.station(ctx, {
      mode: 'play',
      tools: function () { return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'data-action': 'hear-chords', onclick: function () { if (!busy) playback(false); } }, '▶ Hear the chords'), undo]; },
      onPress: function (m) {
        if (done || busy) return;
        var R = C.COMPOSE_ROUNDS[round];
        var res = C.checkComposeNote(keyPc, R.numerals, notes.length, m);
        if (!res.accepted) { st.kb.flash(m, 'oops'); ctx.guide.say(res.message, 'think'); return; }
        st.kb.flash(m, 'good');
        notes.push(m);
        var passing = C.passingNotes(keyPc, R.numerals, notes);
        var madePassing = passing.indexOf(notes.length - 2) >= 0 ? ' That made ' + T.pcName(notes[notes.length - 2]) + ' a passing note.' : '';
        render();
        if (notes.length < 8) { ctx.guide.say(res.message + madePassing + ' ' + nextWords(), 'excited'); return; }
        var shape = C.melodyShape(notes);
        if (shape.steps && shape.leaps) game.bonus(c.id, 0);
        if (passing.length) game.bonus(c.id, 1);
        game.flag('songwriter');
        if (round + 1 === C.COMPOSE_ROUNDS.length) game.earn(c.id);
        busy = true;
        ctx.guide.say(res.message + madePassing + ' Here it is with the chords.', 'cheer');
        var dur = playback(true);
        ctx.later(function () {
          busy = false; round++; notes = [];
          if (round >= C.COMPOSE_ROUNDS.length) {
            done = true; render();
            ctx.guide.say('Two melodies written, both fitting their chords. That is real songwriting.', 'cheer');
            game.complete(c.id);
            return;
          }
          render();
          ctx.guide.say('New chords for melody 2: ' + C.COMPOSE_ROUNDS[round].numerals.join(' - ') + '. ' + nextWords(), 'excited');
        }, dur * 1000 + 500);
      }
    });
    function chordAt(slot) { return C.diatonic(keyPc, C.COMPOSE_ROUNDS[Math.min(round, 1)].numerals[Math.floor(slot / 2)]); }
    function voice(ch) {
      var r = 48 + ch.rootPc; if (r > 54) r -= 12;
      return T.QUALITIES[ch.quality].intervals.map(function (iv) { return r + iv; }).map(function (m) { return m < 45 ? m + 12 : m; });
    }
    /** Plays the chords (and the melody, if `withMelody`); returns the length in seconds. */
    function playback(withMelody) {
      var t = audio.now() + 0.2; var bar = 1.1;
      for (var i = 0; i < 4; i++) {
        var ch = chordAt(i * 2);
        audio.playChord(voice(ch), { time: t + i * bar, duration: bar * 0.95, velocity: 0.55 });
        audio.playNote(36 + ch.rootPc, { time: t + i * bar, duration: bar * 0.9, velocity: 0.5 });
      }
      if (withMelody) notes.forEach(function (m, k) { audio.playNote(m, { time: t + k * bar / 2, duration: bar / 2 * 0.9 }); });
      return 4 * bar + 0.3;
    }
    function nextWords() {
      var slot = notes.length;
      if (slot >= 8) return '';
      var ch = chordAt(slot);
      if (slot === 7) return 'Last note: bring it home to ' + keyName + '.';
      return slot % 2 === 0 ? 'Next, on the beat of ' + ch.name + ': ' + C.util.listWords(ch.spelled) + ' (glowing).' : 'Next, between beats: any note in ' + keyName + ' major' + (keyPc ? ' (F♯, not F).' : ', so any white key.');
    }
    function prompt() { ctx.guide.say(nextWords(), 'happy'); }
    function render() {
      var slot = notes.length;
      st.staffBox.innerHTML = art.staff(notes.map(function (m) { return { midi: m, name: T.pcName(m), cls: 'n-done' }; }), { sequence: true, slots: 8, width: 300, keySig: keyPc ? { type: 'sharp', count: 1 } : null });
      st.readName.textContent = done ? 'Done!' : 'Note ' + Math.min(slot + 1, 8) + ' of 8';
      st.readSub.textContent = 'On the beat: a chord note. Between beats: anything in the key.';
      // Guide the ear: chord tones glow on the beat, the tonic glows for the last note.
      if (done || busy || slot >= 8) st.kb.setMarks({});
      else if (slot === 7) st.kb.setMarks(keyMarks(inRange(keyPc), 'hint'));
      else if (slot % 2 === 0) st.kb.setMarks(keyMarks([].concat.apply([], T.triadPcs(chordAt(slot).rootPc, chordAt(slot).quality).map(inRange)), 'hint'));
      else st.kb.setMarks({});
      ui.clear(st.task);
      if (done) { st.task.appendChild(h('div', { class: 'task-title' }, 'Two melodies written!')); return; }
      var R = C.COMPOSE_ROUNDS[round];
      st.task.appendChild(h('div', { class: 'task-title' }, h('span', {}, R.name + ' of 2 over ', h('b', { class: 'target-name' }, R.numerals.join(' - ')), ' in ' + keyName + ' major')));
      var row = h('div', { class: 'orders' });
      R.numerals.forEach(function (num, i) {
        var ch = C.diatonic(keyPc, num); var a = notes[i * 2]; var b = notes[i * 2 + 1];
        var state = slot >= i * 2 + 2 ? 'done' : slot >= i * 2 ? 'now' : 'next';
        row.appendChild(h('div', { class: 'order ' + state + ' q-' + ch.quality },
          h('span', { class: 'order-num' }, num), h('span', { class: 'order-name' }, ch.name),
          h('span', { class: 'order-mood' }, (a !== undefined ? T.pcName(a) : '·') + '  ' + (b !== undefined ? T.pcName(b) : '·'))));
      });
      st.task.appendChild(row);
    }
    function inRange(pc) { var out = []; for (var m = st.kb.start; m <= Math.min(st.kb.end, C.MELODY_HI); m++) if (T.mod12(m) === T.mod12(pc)) out.push(m); return out; }
    render();
    ctx.guide.say(c.intro + ' ' + nextWords(), 'happy');
    ctx.debug = { kb: st.kb, keyPc: keyPc, round: function () { return round; }, notes: function () { return notes.slice(); }, busy: function () { return busy; } };
  }

  TL.labs = TL.labs || {};
  TL.labs.melody = {
    mount: function (ctx) {
      var tool = ctx.challenge.tool;
      if (tool === 'staffRead') return staffSpotter(ctx);
      if (tool === 'melodyRead') return stepsAndLeaps(ctx);
      if (tool === 'scale') return chord.scaleStairs(ctx);
      if (tool === 'keySig') return keySignatures(ctx);
      if (tool === 'cadenceNote') return finishTune(ctx);
      return melodyMaker(ctx);
    }
  };
})(typeof self !== 'undefined' ? self : this);
