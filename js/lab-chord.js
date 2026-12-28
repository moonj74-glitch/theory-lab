/* Theory Lab — Chord Lab challenges (C1–C6): keyboard, notes, intervals, chords. */
(function (root) {
  'use strict';
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var ui = TL.ui; var h = ui.h; var W = TL.widgets; var art = TL.art;

  /** Shared keyboard station: readout, staff, task panel, keyboard and toggles. */
  function station(ctx, opts) {
    var game = ctx.game; var audio = ctx.audio;
    var range = W.keyboardRange();
    var readName = h('div', { class: 'read-name' }, '♪');
    var touchOnly = !!(root.matchMedia && root.matchMedia('(hover: none)').matches);
    var readSub = h('div', { class: 'read-sub' }, touchOnly ? 'Tap a key to hear it and see its name.' : 'Click a key, or use your computer keys A to K.');
    var staffBox = h('div', { class: 'staff-box' });
    var task = h('div', { class: 'task' });
    var kb = new W.Keyboard({
      start: range[0], end: range[1], mode: opts.mode, maxSelect: 4, labels: game.settings().labels,
      play: function (m) { audio.playNote(m, { duration: 0.9, instrument: 'keys' }); game.notePlayed(); },
      onPress: opts.onPress, onSelect: opts.onSelect,
      onFull: function () { ctx.guide.say('Four notes is the limit here, so the oldest one was swapped out.', 'think'); }
    });
    var labelsBtn = toggle('Key labels', game.settings().labels, function (on) { kb.setLabels(on); game.setSetting('labels', on); if (opts.onLabels) opts.onLabels(on); });
    var tools = h('div', { class: 'kb-tools' }, labelsBtn.el);
    var extra = opts.tools ? opts.tools(kb) : null;
    if (extra) append(tools, extra);
    ctx.stage.appendChild(h('div', { class: 'panel chord-panel' },
      h('div', { class: 'chord-top' }, h('div', { class: 'readout', 'aria-live': 'off' }, readName, readSub), staffBox),
      task,
      h('div', { class: 'kb-wrap' }, kb.el),
      tools,
      h('p', { class: 'hint kb-hint' }, 'Computer keys: A W S E D F T G Y H U J K play C4 up to C5.')));
    ctx.onCleanup(function () { kb.destroy(); });
    // Settings applies key labels live, so the round is not restarted.
    game.onSetting(function (k, v) { if (k === 'labels') { kb.setLabels(v); labelsBtn.set(v); } });

    function showNotes(midis, title, sub) {
      var spelled = T.spellNotes(midis);
      staffBox.innerHTML = art.staff(spelled.map(function (s) { return { midi: s.midi, name: s.name, cls: 'n-sel' }; }), {});
      if (title !== undefined) readName.textContent = title;
      if (sub !== undefined) readSub.textContent = sub;
    }
    function describeNote(m) {
      var pc = T.mod12(m);
      return (T.isBlack(m) ? 'Black key: ' : 'White key: ') + T.LANDMARKS[pc] + '.';
    }
    function describeSet(sel) {
      var id = T.identify(sel);
      if (id.kind === 'empty') return { title: '—', sub: 'Tap keys to light them up.', id: id };
      if (id.kind === 'note') return { title: T.keyLabel(id.pc) + T.octaveOf(id.midi), sub: describeNote(id.midi), id: id };
      if (id.kind === 'octave') return { title: T.pcName(id.pc) + ' + ' + T.pcName(id.pc), sub: 'The same note in different octaves.', id: id };
      if (id.kind === 'interval') return { title: id.name, sub: T.noteName(id.low) + ' to ' + T.noteName(id.high) + ': ' + T.halfSteps(id.semitones) + '.', id: id };
      if (id.kind === 'triad') {
        var pos = id.inversion === 0 ? 'root position' : id.inversion === 1 ? '1st inversion' : '2nd inversion';
        return { title: id.name, sub: id.spelled.map(T.displayName).join(' - ') + ' (' + pos + ')', id: id };
      }
      return { title: 'Note cluster', sub: id.pcs.length + ' different notes.', id: id };
    }
    showNotes([]);
    return { kb: kb, task: task, staffBox: staffBox, showNotes: showNotes, describeNote: describeNote, describeSet: describeSet, readName: readName, readSub: readSub };
  }
  /** Marks the notes of a triad (near `near`) as hints on the keyboard, keeping them in range. */
  function hintTriad(kb, rootPc, quality, near) {
    var base = 60 + T.mod12(rootPc);
    if (near !== undefined && base + 12 <= kb.end && Math.abs(base + 12 - near) < Math.abs(base - near)) base += 12;
    var marks = {};
    T.QUALITIES[quality].intervals.forEach(function (iv) {
      var m = base + iv; while (m > kb.end) m -= 12; while (m < kb.start) m += 12;
      marks[m] = 'hint';
    });
    kb.setMarks(marks);
  }
  function append(el, c) { (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x) el.appendChild(x); }); }
  function toggle(label, on, onChange) {
    var b = h('button', { type: 'button', class: 'toggle' + (on ? ' on' : ''), role: 'switch', 'aria-checked': on ? 'true' : 'false' },
      h('span', { class: 'toggle-track', 'aria-hidden': 'true' }, h('span', { class: 'toggle-knob' })), h('span', { class: 'toggle-label' }, label));
    var api = { el: b, on: on, set: function (v) { api.on = v; b.classList.toggle('on', v); b.setAttribute('aria-checked', v ? 'true' : 'false'); } };
    b.addEventListener('click', function () { api.set(!api.on); onChange(api.on); });
    return api;
  }
  function chips(list, current, render) {
    return h('ol', { class: 'chips' }, list.map(function (item, i) {
      var state = i < current ? 'done' : i === current ? 'now' : 'next';
      return h('li', { class: 'chip ' + state, 'aria-current': state === 'now' ? 'step' : null }, render(item, i, state));
    }));
  }

  // ---------------------------------------------------------------- C1 Note Hunt
  function noteHunt(ctx) {
    var c = ctx.challenge; var game = ctx.game;
    var targets = C.noteHuntTargets(ctx.rng);
    var idx = 0; var labelsUsed = false; var octaves = {}; var done = false; var misses = 0;
    var st = station(ctx, {
      mode: 'play',
      onPress: function (m) {
        var pc = T.mod12(m);
        octaves[pc] = octaves[pc] || {}; octaves[pc][T.octaveOf(m)] = true;
        if (Object.keys(octaves[pc]).length >= 2) game.bonus(c.id, 1);
        st.showNotes([m], T.keyLabel(pc) + T.octaveOf(m), st.describeNote(m));
        if (done) return;
        var res = C.checkNoteHunt(targets[idx], m, [st.kb.start, st.kb.end]);
        if (res.correct) {
          misses = 0; st.kb.setMarks({});
          if (st.kb.labels) labelsUsed = true;
          st.kb.flash(m, 'good'); ctx.audio.sfx('good');
          idx++;
          renderTask();
          if (idx >= targets.length) {
            done = true;
            if (!labelsUsed) game.bonus(c.id, 0);
            ctx.guide.say(res.message + ' That is all five. You can read the keyboard map now.', 'cheer');
            game.complete(c.id);
          } else ctx.guide.say(res.message + ' Next, find ' + targets[idx].name + '.', 'excited');
        } else {
          st.kb.flash(m, 'oops');
          misses++;
          if (misses >= 2) {
            // After two misses, light the nearest matching key so nobody stays stuck.
            var best = null;
            for (var k = st.kb.start; k <= st.kb.end; k++) if (T.mod12(k) === targets[idx].pc && (best === null || Math.abs(k - m) < Math.abs(best - m))) best = k;
            var hm = {}; hm[best] = 'hint'; st.kb.setMarks(hm);
          }
          ctx.guide.say(res.message + (misses >= 2 ? ' Look for the glowing key.' : ''), 'think');
        }
      }
    });
    function renderTask() {
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, idx < targets.length ? h('span', {}, 'Find: ', h('b', { class: 'target-name' }, targets[idx].name)) : 'All found!'));
      st.task.appendChild(chips(targets, idx, function (t, i, s) { return (s === 'done' ? '✓ ' : '') + t.name; }));
    }
    renderTask();
    ctx.guide.say(c.intro + ' First, find ' + targets[0].name + '.', 'happy');
    ctx.debug = { targets: targets, kb: st.kb, index: function () { return idx; } };
  }

  // ---------------------------------------------------------------- C2 Interval Ladder
  function intervalLadder(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var kbEnd = W.keyboardRange()[1];
    var rounds = C.intervalRounds(ctx.rng, [60, 62, 64, 65, 67].filter(function (r) { return r + 12 <= kbEnd; }));
    var idx = 0; var done = false;
    var counterOn = game.settings().counter;
    var counterUsed = false; // the bonus needs the whole ladder done with the counter off
    var counter;
    var st = station(ctx, {
      mode: 'play',
      tools: function () {
        counter = toggle('Half-step counter', counterOn, function (on) { counterOn = on; game.setSetting('counter', on);
          if (!on && idx === 0) counterUsed = false; // off before the first interval is built: the whole ladder is still ahead
          setRound(); });
        var hear = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { var r = rounds[Math.min(idx, rounds.length - 1)]; audio.playNote(r.root, {}); audio.playNote(r.root + r.semitones, { time: audio.now() + 0.6 }); } }, '▶ Hear the target');
        return [counter.el, hear];
      },
      onPress: function (m) {
        var r = rounds[Math.min(idx, rounds.length - 1)];
        if (m - r.root === 12) game.bonus(c.id, 0);
        var d = m - r.root;
        st.showNotes([r.root, m].filter(function (x, i, a) { return a.indexOf(x) === i; }),
          d === 0 ? 'Root' : d > 0 ? T.intervalName(d) : 'Below the root',
          T.noteName(r.root) + ' to ' + T.noteName(m) + ': ' + T.halfSteps(Math.abs(d)) + (d < 0 ? ' down' : '') + '.');
        if (done) return;
        var res = C.checkInterval(r, m);
        if (res.correct) {
          st.kb.flash(m, 'good');
          audio.playNote(r.root, { time: audio.now() + 0.35, duration: 0.8 }); audio.playNote(m, { time: audio.now() + 0.35, duration: 0.8 });
          if (counterOn) counterUsed = true;
          idx++;
          if (idx >= rounds.length) {
            done = true; st.kb.setMarks({}); st.kb.setBadges({});
            renderTask();
            if (!counterUsed) game.bonus(c.id, 1);
            ctx.guide.say(res.message + ' Five intervals measured. Those distances are the building blocks of every chord.', 'cheer');
            game.complete(c.id);
          } else {
            ctx.guide.say(res.message + ' Next: ' + T.intervalName(rounds[idx].semitones).toLowerCase() + ' above ' + T.noteName(rounds[idx].root) + '.', 'excited');
            ctx.later(setRound, 450);
          }
        } else {
          st.kb.flash(m, 'oops');
          misses++;
          if (misses >= 2) { var hm2 = {}; hm2[r.root] = 'root'; hm2[r.root + r.semitones] = 'hint'; st.kb.setMarks(hm2); }
          ctx.guide.say(res.message + (misses >= 2 ? ' The glowing key is the answer; listen to how far it is.' : ''), 'think');
        }
      }
    });
    var misses = 0;
    function setRound() {
      misses = 0;
      if (counterOn && idx < rounds.length) counterUsed = true;
      renderTask();
      if (idx >= rounds.length) return;
      var r = rounds[idx]; var marks = {}; marks[r.root] = 'root';
      st.kb.setMarks(marks);
      var badges = {};
      if (counterOn) for (var m = r.root + 1; m <= st.kb.end && m <= r.root + 12; m++) badges[m] = m - r.root;
      st.kb.setBadges(badges);
    }
    function renderTask() {
      ui.clear(st.task);
      if (idx < rounds.length) {
        var r = rounds[idx];
        st.task.appendChild(h('div', { class: 'task-title' }, 'Build ', h('b', { class: 'target-name' }, T.intervalName(r.semitones)), ' above ', h('b', {}, T.noteName(r.root)),
          h('span', { class: 'task-sub' }, ' (' + T.halfSteps(r.semitones) + ' up)')));
      } else st.task.appendChild(h('div', { class: 'task-title' }, 'Ladder complete!'));
      st.task.appendChild(chips(rounds, idx, function (r, i, s) { return (s === 'done' ? '✓ ' : '') + T.INTERVALS[r.semitones].short; }));
    }
    setRound();
    audio.playNote(rounds[0].root, {});
    ctx.guide.say(c.intro + ' The glowing key is your root.', 'happy');
    ctx.debug = { rounds: rounds, kb: st.kb, index: function () { return idx; } };
  }

  // ---------------------------------------------------------------- C3 Major Recipe
  function majorRecipe(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var collected = []; var names = []; var done = false; var wrongs = 0;
    var st = station(ctx, {
      mode: 'select',
      tools: function (kb) {
        return [
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { audio.playChord(kb.getSelection(), { arpeggio: true, spread: 0.12 }); } }, '▶ Strum'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { kb.setSelection([]); onSelect([]); } }, 'Clear keys')
        ];
      },
      onSelect: function (sel) { onSelect(sel); }
    });
    function onSelect(sel) {
      var d = st.describeSet(sel);
      st.showNotes(sel, d.title, d.sub);
      var res = C.checkMajorRecipe(sel, collected);
      if (res.chord.kind === 'triad') game.chordFound(res.chord.name, res.chord.quality);
      if (done) return;
      var mood = res.status === 'new' ? 'cheer' : res.status === 'wrong' ? 'think' : 'happy';
      if (res.status === 'new') {
        collected.push(res.chord.rootPc); names.push(res.chord.name);
        setTimeout(function () { audio.playChord(sel, { arpeggio: true, spread: 0.07, duration: 1.4 }); }, 160);
        audio.sfx('good');
        if (T.isBlack(res.chord.rootPc)) game.bonus(c.id, 0);
        if (res.chord.inversion > 0) game.bonus(c.id, 1);
        renderTask();
        if (collected.length >= 3) {
          done = true;
          ctx.guide.say(res.message + ' Three major chords. You know the recipe now.', 'cheer');
          game.complete(c.id);
          return;
        }
        res.message += ' ' + (3 - collected.length) + ' to go. Change the notes to try another root.';
      }
      if (res.status === 'new') { wrongs = 0; st.kb.setMarks({}); }
      if (res.status === 'wrong') {
        wrongs++;
        if (wrongs >= 2 && sel.length) {
          hintTriad(st.kb, sel[0], 'major', sel[0]);
          res.message += ' The glowing keys make ' + T.chordName(T.mod12(sel[0]), 'major') + '.';
        }
      }
      ctx.guide.say(res.message, mood);
    }
    function renderTask() {
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, 'Major chords built: ', h('b', {}, String(collected.length)), ' of 3'));
      var jars = h('div', { class: 'jars' });
      for (var i = 0; i < 3; i++) jars.appendChild(h('div', { class: 'jar' + (names[i] ? ' full' : '') }, names[i] || 'empty'));
      st.task.appendChild(jars);
    }
    renderTask();
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { kb: st.kb, collected: collected };
  }

  // ---------------------------------------------------------------- C4 Mood Swing
  function moodSwing(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var orders = C.makeOrders(ctx.rng);
    var idx = 0; var served = []; var lastTriad = null; var done = false; var wrongs = 0;
    var st = station(ctx, {
      mode: 'select',
      tools: function (kb) {
        return [
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { audio.playChord(kb.getSelection(), { arpeggio: true, spread: 0.12 }); } }, '▶ Strum'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { kb.setSelection([]); onSelect([]); } }, 'Clear keys')
        ];
      },
      onSelect: function (sel) { onSelect(sel); }
    });
    function onSelect(sel) {
      var d = st.describeSet(sel);
      st.showNotes(sel, d.title, d.sub);
      var id = d.id;
      if (id.kind === 'triad') {
        game.chordFound(id.name, id.quality);
        if (lastTriad && lastTriad.id.rootPc === id.rootPc && lastTriad.id.quality !== id.quality &&
            /major|minor/.test(id.quality) && /major|minor/.test(lastTriad.id.quality)) {
          var a = lastTriad.sel; var diff = a.filter(function (x) { return sel.indexOf(x) < 0; }).length + sel.filter(function (x) { return a.indexOf(x) < 0; }).length;
          if (diff === 2) { game.bonus(c.id, 0); }
        }
        lastTriad = { id: id, sel: sel.slice() };
      }
      if (done) return;
      var res = C.checkOrder(orders[idx], sel);
      if (res.correct) {
        served.push({ notes: sel.slice(), name: id.name });
        wrongs = 0; st.kb.setMarks({});
        if (id.inversion > 0) game.bonus(c.id, 1);
        audio.sfx('good');
        setTimeout(function () { audio.playChord(sel, { duration: 1.2 }); }, 160);
        idx++;
        renderTask();
        if (idx >= orders.length) { done = true; finale(); return; }
        ctx.guide.say(res.message + ' Next order: ' + T.chordName(orders[idx].root, orders[idx].quality) + '.', 'excited');
      } else {
        if (id.kind === 'triad' && ++wrongs >= 2) { hintTriad(st.kb, orders[idx].root, orders[idx].quality, sel[0]); res.message += ' The glowing keys show it.'; }
        ctx.guide.say(res.message, id.kind === 'triad' ? 'think' : 'happy');
      }
    }
    function finale() {
      game.earn(c.id); // done now: leaving during the closing playback keeps it
      ctx.guide.say('All four orders served. Here is your progression!', 'cheer');
      var t = audio.now() + 0.9; var dur = 1.05;
      served.forEach(function (s, i) {
        audio.playChord(s.notes, { time: t + i * dur, duration: dur * 0.95, instrument: 'keys' });
        audio.playNote(s.notes[0] - 12, { time: t + i * dur, duration: dur * 0.95, instrument: 'keys', velocity: 0.7 });
        audio.drum('kick', { time: t + i * dur }); audio.drum('hat', { time: t + i * dur + dur / 2 });
      });
      var cards = st.task.querySelectorAll('.order');
      served.forEach(function (s, i) { ctx.later(function () { if (cards[i]) { cards[i].classList.add('glow'); ctx.later(function () { cards[i].classList.remove('glow'); }, dur * 900); } }, (0.9 + i * dur) * 1000); });
      ctx.later(function () { game.complete(c.id); }, (0.9 + served.length * dur) * 1000 + 200);
    }
    function renderTask() {
      ui.clear(st.task);
      st.task.appendChild(h('div', { class: 'task-title' }, idx < orders.length ? h('span', {}, 'Order ' + (idx + 1) + ' of 4: ', h('b', { class: 'target-name' }, T.chordName(orders[idx].root, orders[idx].quality))) : 'All orders served!'));
      var row = h('div', { class: 'orders' });
      orders.forEach(function (o, i) {
        var state = i < idx ? 'done' : i === idx ? 'now' : 'next';
        row.appendChild(h('div', { class: 'order ' + state + ' q-' + o.quality },
          h('span', { class: 'order-num' }, '#' + (i + 1)),
          h('span', { class: 'order-name' }, T.chordName(o.root, o.quality)),
          h('span', { class: 'order-mood' }, state === 'done' ? '✓ served' : o.quality === 'major' ? 'bright' : 'dark')));
      });
      st.task.appendChild(row);
    }
    renderTask();
    ctx.guide.say(c.intro + ' First order: ' + T.chordName(orders[0].root, orders[0].quality) + '.', 'happy');
    ctx.debug = { orders: orders, kb: st.kb, index: function () { return idx; } };
  }

  // ---------------------------------------------------------------- C5 Scale Stairs
  /** C5 (major) and M3 (minor, via challenge.scale): climb a scale one step at a time. */
  function scaleStairs(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var type = c.scale || 'major'; var S = C.SCALE_TYPES[type];
    var notesOf = function (r) { return C.scaleNotes(r, type); };
    var namesOf = function (r) { return C.spellScale(r, type); };
    var roots = S.roots; var round = 0; var index = 1; var labelsUsed = false; var misses = 0;
    var lap = false; var done = false; var recent = []; var finished = [];
    var nextBtn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', hidden: true, 'data-action': 'next-scale', onclick: function () { nextBtn.hidden = true; lap = false; setRound(); } }, 'Next scale →');
    var st = station(ctx, {
      mode: 'play',
      tools: function () { return [h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { playScale(notesOf(roots[Math.min(round, 2)])); } }, '▶ Hear the scale'), nextBtn]; },
      onPress: function (m) {
        recent.push(m); if (recent.length > 8) recent.shift();
        if (recent.length === 8 && finished.some(function (sc) { return sc.slice().reverse().every(function (x, i) { return recent[i] === x; }); })) {
          if (game.bonus(c.id, 1)) ctx.guide.say('All the way back down. Scales go both ways!', 'cheer');
          recent = [];
        }
        st.showNotes([m], T.keyLabel(T.mod12(m)) + T.octaveOf(m), st.describeNote(m));
        if (done || lap) return;
        var root = roots[round];
        var res = C.checkScaleStep(root, index, m, type);
        if (!res.correct) { st.kb.flash(m, 'oops'); misses++; mark(); ctx.guide.say(res.message + (misses >= 2 ? ' The next step is glowing.' : ''), 'think'); return; }
        misses = 0;
        if (st.kb.labels) labelsUsed = true;
        st.kb.flash(m, 'good');
        index++;
        mark();
        if (index < 8) { ctx.guide.say(res.message + ' Next: ' + (S.steps[index - 1] === 2 ? 'whole step.' : 'half step.'), 'excited'); return; }
        var scale = notesOf(root);
        finished.push(scale); recent = [];
        ctx.later(function () { playScale(scale); }, 250);
        if (!labelsUsed) game.bonus(c.id, 0);
        round++;
        lap = round < roots.length; // until Next scale is pressed, the stairs show the scale just climbed
        renderTask();
        if (round >= roots.length) {
          done = true;
          ctx.guide.say(namesOf(root)[0] + ' ' + S.label + ', complete! You have climbed three scales. Bonus: try climbing back down from the top.', 'cheer');
          game.complete(c.id);
          return;
        }
        nextBtn.hidden = false;
        ctx.guide.say(namesOf(root).join(' ') + '. Scale complete! For a bonus star, climb back down from the top. Then press Next scale.', 'cheer');
      }
    });
    function playScale(sc) { var t = audio.now() + 0.05; sc.forEach(function (m, i) { audio.playNote(m, { time: t + i * 0.28, duration: 0.3 }); }); }
    function mark() {
      if (round >= roots.length) return;
      var sc = notesOf(roots[round]); var marks = {};
      sc.slice(0, index).forEach(function (m, i) { marks[m] = i === 0 ? 'root' : 'good'; });
      if (misses >= 2 && index < sc.length) marks[sc[index]] = 'hint';
      st.kb.setMarks(marks);
      renderTask();
    }
    function renderTask() {
      ui.clear(st.task);
      var shown = lap ? round - 1 : round, r = Math.min(shown, roots.length - 1);
      var names = namesOf(roots[r]);
      st.task.appendChild(h('div', { class: 'task-title' }, shown < roots.length ? h('span', {}, 'Scale ' + (shown + 1) + ' of 3: ', h('b', { class: 'target-name' }, names[0] + ' ' + S.label)) : 'Three scales climbed!'));
      var stairs = h('ol', { class: 'stairs', 'aria-label': 'Scale steps' });
      names.forEach(function (n, i) {
        var placed = round > r || i < index || round >= roots.length;
        stairs.appendChild(h('li', { class: 'stair' + (placed ? ' done' : i === index ? ' now' : ''), style: { '--i': i } }, placed ? n : i === index ? '?' : ''));
        if (i < 7) stairs.appendChild(h('li', { class: 'step-gap', 'aria-label': S.steps[i] === 2 ? 'whole step' : 'half step' }, S.steps[i] === 2 ? 'W' : 'H'));
      });
      st.task.appendChild(stairs);
    }
    function setRound() { index = 1; labelsUsed = false; mark(); audio.playNote(roots[round], {}); ctx.guide.say('Next: ' + namesOf(roots[round])[0] + ' ' + S.label + '. The root is lit. Climb: whole step first.', 'happy'); }
    mark();
    audio.playNote(roots[0], {});
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { kb: st.kb, round: function () { return round; }, index: function () { return index; }, next: function () { nextBtn.click(); } };
  }

  // ---------------------------------------------------------------- C6 Song Builder
  function songBuilder(ctx) {
    var c = ctx.challenge; var game = ctx.game; var audio = ctx.audio;
    var keyPc = 0; var round = 0; var slot = 0; var built = []; var done = false; var busy = false; var minorUsed = false; var wrongs = 0;
    var keySeg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Key' });
    C.SONG_KEYS.forEach(function (k) {
      keySeg.appendChild(h('button', { type: 'button', role: 'radio', class: 'seg' + (k.pc === keyPc ? ' on' : ''), 'aria-checked': k.pc === keyPc ? 'true' : 'false', 'data-key': k.name,
        onclick: function () { setKey(k.pc); } }, h('span', { class: 'seg-text' }, k.name)));
    });
    var st = station(ctx, {
      mode: 'select',
      tools: function (kb) {
        return [
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { audio.playChord(kb.getSelection(), { arpeggio: true, spread: 0.12 }); } }, '▶ Strum'),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { kb.setSelection([]); onSelect([]); } }, 'Clear keys')
        ];
      },
      onSelect: function (sel) { onSelect(sel); }
    });
    function setKey(pc) {
      if (busy) return;
      var keepKey = keySeg.contains(document.activeElement);
      keyPc = pc; slot = 0; built = [];
      minorUsed = false; wrongs = 0; st.kb.setMarks({}); // the hint and the minor chord belonged to the old key
      Array.prototype.forEach.call(keySeg.children, function (b) { var on = b.getAttribute('data-key') === T.rootName(pc, 'major'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
      renderTask();
      if (keepKey) keySeg.querySelector('[aria-checked="true"]').focus();
      ctx.guide.say('Key of ' + T.rootName(pc, 'major') + ' major. The chord cards now show its six chords. This progression starts over in the new key.', 'happy');
    }
    function voice(rootPc, quality) {
      var r = 60 + rootPc; if (r > 66) r -= 12;
      var notes = T.QUALITIES[quality].intervals.map(function (iv) { return r + iv; });
      return notes.map(function (m) { return m < 57 ? m + 12 : m; });
    }
    function onSelect(sel) {
      var d = st.describeSet(sel);
      st.showNotes(sel, d.title, d.sub);
      if (d.id.kind === 'triad') game.chordFound(d.id.name, d.id.quality);
      if (done || busy) return;
      var R = C.SONG_ROUNDS[round];
      if (R.numerals) {
        var res = C.checkSongChord(keyPc, R.numerals[slot], sel);
        if (res.correct) accept(sel, R.numerals[slot], res.message);
        else if (T.uniqueSorted(sel.map(T.mod12)).length >= 3 || d.id.kind === 'triad') {
          if (d.id.kind === 'triad' && ++wrongs >= 2) { var tg = C.diatonic(keyPc, R.numerals[slot]); hintTriad(st.kb, tg.rootPc, tg.quality, sel[0]); res.message += ' The glowing keys show it.'; }
          ctx.guide.say(res.message, 'think');
        }
        else ctx.guide.say(res.message, 'happy');
        return;
      }
      if (sel.length < 3) { ctx.guide.say('Build any chord from the cards. Slot ' + (slot + 1) + (slot === 0 || slot === 3 ? ' needs I, the home chord.' : ' can be any of the six.'), 'happy'); return; }
      var cr = C.checkCompose(keyPc, slot, sel);
      if (cr.accepted) accept(sel, cr.num, cr.message); else ctx.guide.say(cr.message, 'think');
    }
    function accept(sel, num, msg) {
      built.push({ notes: sel.slice(), num: num });
      wrongs = 0; st.kb.setMarks({});
      slot++;
      if (round === 2 && /^(ii|iii|vi)$/.test(num)) minorUsed = true;
      audio.sfx('good');
      ctx.later(function () { audio.playChord(sel, { duration: 1.0 }); }, 150);
      renderTask();
      if (slot < 4) { ctx.guide.say(msg + ' Next chord: ' + nextLabel() + '.', 'excited'); return; }
      finishRound();
    }
    function nextLabel() {
      var R = C.SONG_ROUNDS[round];
      if (R.numerals) return R.numerals[slot] + ' (' + C.diatonic(keyPc, R.numerals[slot]).name + ')';
      return slot === 3 ? 'I to bring it home' : 'your choice';
    }
    function award() {
      if (keyPc !== 0) game.bonus(c.id, 1);
      if (round === 2) { game.flag('composed'); if (minorUsed) game.bonus(c.id, 0); }
    }
    function finishRound() {
      busy = true;
      var last = round === C.SONG_ROUNDS.length - 1;
      if (last) { game.earn(c.id); award(); } // done now: leaving during the closing song keeps it
      ctx.guide.say('Here is your song!', 'cheer');
      var t = audio.now() + 0.7; var dur = 1.0;
      for (var pass = 0; pass < 2; pass++) {
        built.forEach(function (b, i) {
          var at = t + (pass * 4 + i) * dur;
          audio.playChord(b.notes, { time: at, duration: dur * 0.95 });
          audio.playNote(36 + T.mod12(C.diatonic(keyPc, b.num).rootPc) + 12, { time: at, duration: dur * 0.9, velocity: 0.7 });
          audio.drum('kick', { time: at }); audio.drum('hat', { time: at + dur / 2 }); audio.drum('snare', { time: at + dur / 2 });
        });
      }
      var cards = st.task.querySelectorAll('.order');
      for (var k = 0; k < 8; k++) {
        (function (k) { ctx.later(function () { var el = cards[k % 4]; if (el) { el.classList.remove('glow'); void el.offsetWidth; el.classList.add('glow'); } }, (0.7 + k * dur) * 1000); })(k);
      }
      ctx.later(function () {
        busy = false;
        if (!last) award();
        round++; slot = 0; built = [];
        if (round >= C.SONG_ROUNDS.length) { done = true; renderTask(); ctx.guide.say('Three songs built, one of them your own. That is how songwriters sketch.', 'cheer'); game.complete(c.id); return; }
        renderTask();
        ctx.guide.say(C.SONG_ROUNDS[round].name + ' next. First chord: ' + nextLabel() + '.', 'excited');
      }, (0.7 + 8 * dur) * 1000 + 200);
    }
    function renderTask() {
      ui.clear(st.task);
      var R = C.SONG_ROUNDS[Math.min(round, 2)];
      st.task.appendChild(h('div', { class: 'task-title' }, done ? 'All three songs built!' : h('span', {}, 'Song ' + (round + 1) + ' of 3: ', h('b', { class: 'target-name' }, R.name), ' in ' + T.rootName(keyPc, 'major') + ' major')));
      var row = h('div', { class: 'orders' });
      for (var i = 0; i < 4; i++) {
        var b = built[i]; var state = done || i < slot ? 'done' : i === slot ? 'now' : 'next';
        var num = b ? b.num : R.numerals ? R.numerals[i] : (i === 0 || i === 3 ? 'I' : '?');
        var name = b ? C.diatonic(keyPc, b.num).name : num === '?' ? 'your pick' : C.diatonic(keyPc, num).name;
        row.appendChild(h('div', { class: 'order ' + state + ' q-' + (num === '?' ? 'free' : C.diatonic(keyPc, num).quality) },
          h('span', { class: 'order-num' }, num), h('span', { class: 'order-name' }, name), h('span', { class: 'order-mood' }, state === 'done' ? '✓ built' : state === 'now' ? 'build this' : '')));
      }
      st.task.appendChild(row);
      var cardsRow = h('div', { class: 'deg-cards', role: 'group', 'aria-label': 'Chords in this key (tap to hear)' });
      C.DEGREES.forEach(function (dg) {
        var ch = C.diatonic(keyPc, dg.num);
        cardsRow.appendChild(h('button', { type: 'button', class: 'deg-card q-' + ch.quality, 'data-num': dg.num, onclick: function () { audio.playChord(voice(ch.rootPc, ch.quality), { arpeggio: true, spread: 0.08 }); } },
          h('b', {}, dg.num), h('span', {}, ch.name), h('small', {}, ch.spelled.join('-'))));
      });
      st.task.appendChild(h('div', { class: 'deg-head' }, h('p', { class: 'mini-label deg-label' }, 'Chord cards for this key: tap to hear one'),
        h('div', { class: 'key-pick' }, h('span', { class: 'mini-label' }, 'Key'), keySeg)));
      st.task.appendChild(cardsRow);
    }
    renderTask();
    ctx.guide.say(c.intro + ' First chord: ' + nextLabel() + '.', 'happy');
    ctx.debug = { kb: st.kb, round: function () { return round; }, slot: function () { return slot; }, key: function () { return keyPc; }, busy: function () { return busy; } };
  }

  TL.labs = TL.labs || {};
  TL.labs.chord = {
    mount: function (ctx) {
      var tool = ctx.challenge.tool;
      if (tool === 'hunt') return noteHunt(ctx);
      if (tool === 'interval') return intervalLadder(ctx);
      if (tool === 'major') return majorRecipe(ctx);
      if (tool === 'scale') return scaleStairs(ctx);
      if (tool === 'song') return songBuilder(ctx);
      return moodSwing(ctx);
    },
    station: station, toggle: toggle, scaleStairs: scaleStairs, chips: chips, hintTriad: hintTriad
  };
})(typeof self !== 'undefined' ? self : this);
