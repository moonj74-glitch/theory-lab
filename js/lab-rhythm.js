/* Theory Lab — Rhythm Lab challenges (R1–R6): beat grid, measure builder, echo dictation and tap-along. */
(function (root) {
  'use strict';
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var ui = TL.ui; var h = ui.h; var W = TL.widgets;

  var MELODY = [67, 69, 72, 69, 67, 64, 62, 64, 67, 72, 71, 69];

  function tempoControl(initial, min, max, onInput) {
    var out = h('output', { class: 'tempo-out' }, initial + ' BPM');
    var input = h('input', {
      type: 'range', min: min, max: max, step: 2, value: initial, class: 'tempo', 'aria-label': 'Tempo in beats per minute',
      oninput: function () { out.textContent = input.value + ' BPM'; onInput(Number(input.value)); }
    });
    return { el: h('label', { class: 'tempo-wrap' }, h('span', { class: 'mini-label' }, 'Tempo ', out), input), input: input };
  }

  /** Builds the audio + visual events for playing measures from the builder. */
  function builderEvents(state, tempo, audio, builder, opts) {
    var spb = 60 / tempo; var events = []; var start = 0; var noteIndex = 0;
    var cap = T.meterBeats(state.meter);
    state.measures.forEach(function (items, mi) {
      var total = T.measureTotal(items);
      var len = Math.max(cap, total);
      if (opts.clicks !== false) {
        for (var b = 0; b < cap; b++) {
          (function (beat, at) { events.push({ at: at, sound: function (t) { return audio.click({ time: t, accent: beat === 0 }); }, visual: opts.onBeat ? function () { opts.onBeat(beat); } : null }); })(b, (start + b) * spb);
        }
      }
      var cursor = 0;
      items.forEach(function (id, ii) {
        var d = T.DURATIONS[id];
        var pitch = MELODY[noteIndex % MELODY.length];
        if (!d.rest) noteIndex++;
        events.push({
          at: (start + cursor) * spb,
          sound: d.rest ? null : function (t) { return audio.playNote(pitch, { time: t, duration: d.beats * spb * 0.9, instrument: 'marimba', velocity: 0.85 }); },
          visual: function () { builder.highlight(mi, ii); }
        });
        cursor += d.beats;
      });
      start += len;
    });
    events.push({ at: start * spb, visual: function () { builder.highlight(-1, -1); } });
    return { events: events, total: start * spb + 0.25 };
  }

  // ---------------------------------------------------------------- grid (R1, R2)
  function mountGrid(ctx) {
    var c = ctx.challenge; var audio = ctx.audio; var game = ctx.game;
    var completed = false;
    var transport = new TL.Transport(audio); transport.tempo = 96;
    var grid = new W.BeatGrid({
      meter: c.meter,
      onToggle: function (row, step, on) { if (on && !transport.playing) audio.drum(row, { kit: 'lab' }); evaluate(); },
      onAudition: function (row) { audio.drum(row, { kit: 'lab' }); }
    });
    ctx.onCleanup(function () { grid.destroy(); });
    var playBtn = h('button', { type: 'button', class: 'btn btn-primary btn-play', 'data-action': 'play', onclick: togglePlay }, '▶ Play');
    var tempo = tempoControl(96, 60, 160, function (v) { transport.tempo = v; ctx.setBeatSpeed(60 / v); });
    var clearBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () { grid.setPattern(C.emptyPattern(T.gridSteps(c.meter))); evaluate(); } }, 'Clear');
    var chip = h('div', { class: 'status-chip', 'aria-hidden': 'true' });

    ctx.stage.appendChild(h('div', { class: 'panel' },
      h('div', { class: 'transport' }, playBtn, tempo.el, clearBtn),
      grid.el,
      h('p', { class: 'hint' }, 'Tap squares to add or remove sounds. Tap a row name to hear that drum.'),
      chip));

    function evaluate() {
      var r = C.checkGrid(c.id, grid.pattern);
      var msg = r.message + (r.ok && !transport.playing && !completed ? ' Press Play to hear it.' : '');
      ctx.guide.say(msg, r.ok ? 'excited' : 'happy');
      chip.textContent = r.ok ? 'Pattern ready' : 'Keep building';
      chip.className = 'status-chip ' + (r.ok ? 'ok' : '');
      return r;
    }
    function togglePlay() {
      if (transport.playing) { transport.stop(); return; }
      ctx.setBeatSpeed(60 / transport.tempo);
      transport.start({
        stepBeats: 0.5,
        steps: function () { return T.gridSteps(c.meter); },
        onStep: function (step, time) {
          C.GRID_ROWS.forEach(function (row) { if (grid.pattern[row.id][step]) audio.drum(row.id, { time: time, kit: 'lab' }); });
        },
        onVisual: function (step) { grid.setPlayhead(step); if (step % 2 === 0) ctx.beat(); },
        onLoop: function () {
          var r = evaluate();
          if (!r.ok) return;
          if (r.bonus[0]) game.bonus(c.id, 0);
          if (c.id === 'R1' && transport.tempo >= 140) game.bonus(c.id, 1);
          if (c.id === 'R2' && r.bonus[1]) game.bonus(c.id, 1);
          if (!completed) { completed = true; game.complete(c.id); }
        },
        onStop: function () { grid.setPlayhead(-1); playBtn.textContent = '▶ Play'; ctx.setPlaying(false); evaluate(); }
      });
      playBtn.textContent = '■ Stop';
      ctx.setPlaying(true);
      ctx.guide.say(evaluate().ok ? 'Listen to it loop. When the measure comes around again, I will check it.' : 'Playing. Keep editing while it loops; changes are instant.', 'happy');
    }
    ctx.onCleanup(function () { transport.stop(); });
    evaluate();
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { grid: grid, transport: transport, evaluate: evaluate };
  }

  // ---------------------------------------------------------------- builder (R3, R4)
  function mountBuilder(ctx) {
    var c = ctx.challenge; var audio = ctx.audio; var game = ctx.game;
    var completed = false; var tempoValue = 90;
    var timeline = new TL.Timeline(audio);
    var builder = new W.MeasureBuilder({
      meter: c.meter, measures: c.measures, allowMeter: !!c.meterChoice,
      onChange: function (state, info) {
        if (info.added && !T.DURATIONS[info.added].rest) {
          audio.playNote(67, { duration: Math.min(1.4, T.DURATIONS[info.added].beats * 60 / tempoValue * 0.9), instrument: 'marimba', velocity: 0.7 });
        } else if (info.added) audio.click({ accent: false });
        evaluate();
      },
      onMessage: function (msg, mood) { ctx.guide.say(msg, mood || 'think'); },
      onOverflow: function () {
        game.flag('overflow');
        setTimeout(function () { ctx.guide.say('Overflow! Changing the time signature shrank the beaker, so some notes no longer fit. Tap blocks to take them out.', 'oops'); }, 10);
      }
    });
    var playBtn = h('button', { type: 'button', class: 'btn btn-primary btn-play', 'data-action': 'play', onclick: play }, '▶ Play');
    var tempo = tempoControl(tempoValue, 60, 140, function (v) { tempoValue = v; ctx.setBeatSpeed(60 / v); });
    var clearBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () { timeline.stop(); builder.highlight(-1, -1); playBtn.textContent = '▶ Play'; ctx.setPlaying(false); builder.clear(); } }, 'Clear');
    var chip = h('div', { class: 'status-chip', 'aria-hidden': 'true' });
    ctx.stage.appendChild(h('div', { class: 'panel' },
      h('div', { class: 'transport' }, playBtn, tempo.el, clearBtn),
      builder.el,
      h('p', { class: 'hint' }, 'Tap a note or rest to add it. Tap a block in a measure to remove it. Clicks mark each beat when you play.'),
      chip));

    function evaluate() {
      var r = C.checkBuilder(c.id, builder.state());
      if (!timeline.playing) ctx.guide.say(r.message, r.ok ? 'excited' : 'happy');
      chip.textContent = r.ok ? 'Ready to play' : 'Keep building';
      chip.className = 'status-chip ' + (r.ok ? 'ok' : '');
      return r;
    }
    function play() {
      if (timeline.playing) { timeline.stop(); builder.highlight(-1, -1); playBtn.textContent = '▶ Play'; ctx.setPlaying(false); evaluate(); return; }
      var state = builder.state();
      var seq = builderEvents(state, tempoValue, audio, builder, { onBeat: function () { ctx.beat(); } });
      ctx.setBeatSpeed(60 / tempoValue); ctx.setPlaying(true);
      playBtn.textContent = '■ Stop';
      var count = []; for (var i = 1; i <= T.meterBeats(state.meter); i++) count.push(i === 1 ? 'ONE' : String(i));
      ctx.guide.say('Listen and count along: ' + count.join(' ') + '...', 'happy');
      timeline.play(seq.events, seq.total, function () {
        playBtn.textContent = '▶ Play'; ctx.setPlaying(false);
        var r = evaluate();
        if (r.ok) {
          if (r.bonus[0]) game.bonus(c.id, 0);
          if (r.bonus[1]) game.bonus(c.id, 1);
          if (!completed) { completed = true; game.complete(c.id); }
        }
      });
    }
    ctx.onCleanup(function () { timeline.stop(); });
    evaluate();
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { builder: builder, timeline: timeline, evaluate: evaluate, play: play };
  }

  // ---------------------------------------------------------------- R5 Echo Beats
  function mountEcho(ctx) {
    var c = ctx.challenge; var audio = ctx.audio; var game = ctx.game;
    var rounds = C.echoRounds(ctx.rng);
    var idx = 0; var checks = 0; var completed = false; var mode = null; var tempoValue = 96;
    var transport = new TL.Transport(audio); transport.tempo = tempoValue;
    var grid = new W.BeatGrid({
      meter: '4/4',
      onToggle: function (row, step, on) { if (on && !transport.playing) audio.drum(row, { kit: 'lab' }); },
      onAudition: function (row) { audio.drum(row, { kit: 'lab' }); }
    });
    ctx.onCleanup(function () { grid.destroy(); });
    var task = h('div', { class: 'task' });
    var hearBtn = h('button', { type: 'button', class: 'btn btn-primary btn-play', 'data-action': 'hear', onclick: function () { play('target'); } }, '▶ Hear the beat');
    var mineBtn = h('button', { type: 'button', class: 'btn btn-ghost', 'data-action': 'mine', onclick: function () { play('mine'); } }, '▶ Play mine');
    var checkBtn = h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'check', onclick: check }, '✓ Check');
    var hintBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', hidden: true, onclick: hint }, 'Show one hint');
    var tempo = tempoControl(tempoValue, 60, 160, function (v) { tempoValue = v; transport.tempo = v; ctx.setBeatSpeed(60 / v); });
    var ghostToggle = TL.labs.chord.toggle('Show the beat (visual mode)', false, function (on) { grid.setGhost(on ? rounds[Math.min(idx, 2)] : null); });
    ctx.stage.appendChild(h('div', { class: 'panel' },
      task,
      h('div', { class: 'transport' }, hearBtn, mineBtn, checkBtn, tempo.el),
      grid.el,
      h('div', { class: 'kb-tools' }, ghostToggle.el, hintBtn,
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { grid.setPattern(C.emptyPattern(8)); if (ghostToggle.on) grid.setGhost(rounds[idx]); } }, 'Clear'))));

    function renderTask() {
      ui.clear(task);
      task.appendChild(h('div', { class: 'task-title' }, idx < 3 ? h('span', {}, 'Beat ', h('b', { class: 'target-name' }, String(idx + 1)), ' of 3') : 'All three echoed!'));
      task.appendChild(h('ol', { class: 'chips' }, ['Kick and snare', 'Add hi-hats', 'Syncopation'].map(function (t, i) {
        return h('li', { class: 'chip ' + (i < idx ? 'done' : i === idx ? 'now' : 'next') }, (i < idx ? '✓ ' : '') + t);
      })));
    }
    function play(which) {
      if (transport.playing) { var was = mode; transport.stop(); if (was === which) return; }
      mode = which;
      var pat = which === 'target' ? rounds[Math.min(idx, 2)] : grid.pattern;
      transport.start({
        stepBeats: 0.5, steps: function () { return 8; },
        onStep: function (step, time) { C.GRID_ROWS.forEach(function (r) { if (pat[r.id][step]) audio.drum(r.id, { time: time, kit: 'lab' }); }); },
        onVisual: function (step) { grid.setPlayhead(step); if (step % 2 === 0) ctx.beat(); },
        onLoop: function (n) { if (which === 'target' && n >= 2) transport.stop(); },
        onStop: function () { grid.setPlayhead(-1); mode = null; hearBtn.textContent = '▶ Hear the beat'; mineBtn.textContent = '▶ Play mine'; ctx.setPlaying(false); }
      });
      (which === 'target' ? hearBtn : mineBtn).textContent = '■ Stop';
      ctx.setBeatSpeed(60 / tempoValue); ctx.setPlaying(true);
    }
    function check() {
      if (completed && idx >= 3) return;
      checks++;
      var r = C.compareEcho(rounds[idx], grid.pattern);
      if (!r.ok) {
        audio.sfx('soft');
        ctx.guide.say(r.message + ' Press Hear the beat to compare.', 'think');
        if (checks >= 2) hintBtn.hidden = false;
        return;
      }
      audio.sfx('good');
      if (checks === 1) game.bonus(c.id, 0);
      if (idx === 2 && tempoValue >= 120) game.bonus(c.id, 1);
      idx++; checks = 0; hintBtn.hidden = true;
      renderTask();
      if (idx >= 3) {
        completed = true;
        ctx.guide.say(r.message + ' You can hear a beat and write it down. That is real musicianship.', 'cheer');
        game.complete(c.id);
        return;
      }
      ctx.guide.say(r.message + ' Here comes beat ' + (idx + 1) + '.', 'excited');
      transport.stop();
      grid.setPattern(C.emptyPattern(8));
      if (ghostToggle.on) grid.setGhost(rounds[idx]);
      ctx.later(function () { play('target'); }, 700);
    }
    function hint() {
      var r = C.compareEcho(rounds[idx], grid.pattern);
      if (!r.hint) return;
      grid.toggle(r.hint.row, r.hint.step, r.hint.on);
      ctx.guide.say('Hint applied: ' + (r.hint.on ? 'added' : 'removed') + ' the ' + r.hint.row.replace('hat', 'hi-hat') + ' on ' + T.stepPhrase(r.hint.step) + '.', 'happy');
    }
    ctx.onCleanup(function () { transport.stop(); });
    renderTask();
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = { rounds: rounds, grid: grid, index: function () { return idx; }, check: check };
  }

  // ---------------------------------------------------------------- R6 Tap Along
  function mountTap(ctx) {
    var c = ctx.challenge; var audio = ctx.audio; var game = ctx.game;
    var rounds = C.tapRounds(ctx.rng);
    var idx = 0; var completed = false; var tempoValue = 80; var phase = 'idle';
    var taps = []; var t0 = 0; var lastResult = null; var runSpb = 60 / tempoValue; var runTempo = tempoValue;
    var timeline = new TL.Timeline(audio);
    var task = h('div', { class: 'task' });
    var strip = h('div', { class: 'tap-strip', 'aria-label': 'Rhythm to play' });
    var countEl = h('div', { class: 'count-big', 'aria-live': 'polite' }, '');
    var pad = h('button', { type: 'button', class: 'tap-pad', 'aria-label': 'Tap pad: tap on every note' }, h('span', {}, 'TAP'));
    var listenBtn = h('button', { type: 'button', class: 'btn btn-ghost', 'data-action': 'listen', onclick: listen }, '▶ Listen');
    var goBtn = h('button', { type: 'button', class: 'btn btn-primary btn-play', 'data-action': 'go', onclick: go }, 'Go!');
    var nextBtn = h('button', { type: 'button', class: 'btn btn-primary', hidden: true, 'data-action': 'next-rhythm', onclick: nextRhythm }, 'Next rhythm →');
    var tempo = tempoControl(tempoValue, 50, 140, function (v) { tempoValue = v; ctx.setBeatSpeed(60 / v); });
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); tap(e.timeStamp); });
    pad.addEventListener('click', function (e) { if (e.detail === 0) tap(e.timeStamp); });
    function onKey(e) {
      if (e.repeat || ui.modalOpen()) return;
      var key = (e.key || '').toLowerCase(); // Caps Lock gives J and F
      if (key === ' ' || key === 'j' || key === 'f') {
        var tag = (e.target && e.target.tagName) || '';
        if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
        // during a run Space is a tap even while Go still has the focus
        if (key === ' ' && phase !== 'play' && phase !== 'count' && e.target !== pad && /BUTTON|A/.test(tag)) return;
        e.preventDefault(); tap(e.timeStamp);
      }
    }
    root.document.addEventListener('keydown', onKey);
    // A hidden tab pauses the visuals but not the clicks, so a run would be judged with no taps.
    // Hiding the tab cancels the listen or run instead; Go starts it again from the count-in.
    function onHide() {
      if (root.document.visibilityState !== 'hidden' || phase === 'idle') return;
      timeline.stop();
      phase = 'idle'; taps = []; countEl.textContent = ''; ctx.setPlaying(false);
      renderStrip(null);
      ctx.guide.say('Paused while you were away. Press Go to restart the run, or Listen to hear it again.', 'think');
    }
    root.document.addEventListener('visibilitychange', onHide);
    ctx.onCleanup(function () { root.document.removeEventListener('keydown', onKey); root.document.removeEventListener('visibilitychange', onHide); timeline.stop(); });
    ctx.stage.appendChild(h('div', { class: 'panel' },
      task,
      h('div', { class: 'transport' }, listenBtn, goBtn, tempo.el, nextBtn),
      strip,
      h('div', { class: 'tap-zone' }, countEl, pad),
      h('p', { class: 'hint' }, (root.matchMedia && root.matchMedia('(hover: none)').matches ? 'Tap the pad' : 'Tap the pad, or press Space, J or F') + ' when each note should start; hold still on rests. Slower tempos count just the same.')));

    function spb() { return 60 / tempoValue; }
    function pulsePad() { pad.classList.remove('pulse'); void pad.offsetWidth; pad.classList.add('pulse'); }
    function renderTask() {
      ui.clear(task);
      task.appendChild(h('div', { class: 'task-title' }, idx < 3 ? h('span', {}, 'Rhythm ', h('b', { class: 'target-name' }, String(idx + 1)), ' of 3') : 'All three played!'));
      task.appendChild(h('ol', { class: 'chips' }, ['Quarters and halves', 'Add eighths', 'Rests and offbeats'].map(function (t, i) {
        return h('li', { class: 'chip ' + (i < idx ? 'done' : i === idx ? 'now' : 'next') }, (i < idx ? '✓ ' : '') + t);
      })));
    }
    function renderStrip(grades) {
      ui.clear(strip);
      var items = rounds[Math.min(idx, 2)]; var at = 0; var noteNo = 0;
      var bar = h('div', { class: 'tap-bar' });
      items.forEach(function (id, i) {
        var d = T.DURATIONS[id];
        if (at === 4) { strip.appendChild(bar); bar = h('div', { class: 'tap-bar' }); }
        var g = !d.rest && grades ? grades[noteNo] : null;
        bar.appendChild(h('div', { class: 'block tap-note' + (d.rest ? ' rest' : '') + (g ? ' g-' + g.grade : ''), style: { flexGrow: d.beats }, 'data-i': i, 'aria-label': d.name },
          h('span', { class: 'blk-icon', html: TL.art.noteIcon(id) }),
          h('span', { class: 'blk-beats' }, g ? (g.grade === 'perfect' ? 'Perfect' : g.grade === 'good' ? 'Good' : 'Missed') : T.formatBeats(d.beats))));
        if (!d.rest) noteNo++;
        at += d.beats;
      });
      strip.appendChild(bar);
    }
    function light(i) {
      var els = strip.querySelectorAll('.tap-note');
      for (var k = 0; k < els.length; k++) els[k].classList.toggle('playing', Number(els[k].getAttribute('data-i')) === i);
    }
    function rhythmEvents(offsetBeats, withNotes) {
      var ev = []; var items = rounds[idx]; var at = 0; var s = spb();
      items.forEach(function (id, i) {
        var d = T.DURATIONS[id];
        (function (beat) {
          ev.push({ at: (offsetBeats + beat) * s, sound: withNotes && !d.rest ? function (t) { return audio.playNote(72, { time: t, duration: d.beats * s * 0.85, instrument: 'marimba' }); } : null, visual: function () { light(i); } });
        })(at);
        at += d.beats;
      });
      for (var b = 0; b < 8; b++) {
        (function (beat) { ev.push({ at: (offsetBeats + beat) * s, sound: function (t) { return audio.click({ time: t, accent: beat % 4 === 0 }); }, visual: function () { ctx.beat(); pulsePad(); } }); })(b);
      }
      ev.push({ at: (offsetBeats + 8) * s, visual: function () { light(-1); } });
      return ev;
    }
    function listen() {
      if (phase !== 'idle') return;
      phase = 'listen'; renderStrip(null);
      ctx.setBeatSpeed(spb()); ctx.setPlaying(true);
      ctx.guide.say('Listen and watch: each note lights up as it plays.', 'happy');
      timeline.play(rhythmEvents(0, true), 8 * spb() + 0.2, function () { phase = 'idle'; ctx.setPlaying(false); ctx.guide.say('Your turn when you are ready. Press Go.', 'happy'); });
    }
    function go() {
      if (phase !== 'idle' || idx >= 3) return;
      phase = 'count'; taps = []; renderStrip(null); nextBtn.hidden = true;
      var s = spb(); runSpb = s; runTempo = tempoValue; // a run is judged at the speed it was played
      var ev = [];
      for (var k = 0; k < 4; k++) {
        (function (n) { ev.push({ at: n * s, sound: function (t) { return audio.click({ time: t, accent: n === 0 }); }, visual: function () { countEl.textContent = String(n + 1); pulsePad(); } }); })(k);
      }
      ev.push({ at: 4 * s - 0.2, visual: function () { phase = 'play'; countEl.textContent = 'Go!'; } });
      ev = ev.concat(rhythmEvents(4, false));
      ctx.setBeatSpeed(s); ctx.setPlaying(true);
      ctx.guide.say('Count in: 1, 2, 3, 4... then tap!', 'excited');
      var start = timeline.play(ev, 12 * s + 0.35, finish);
      t0 = start + 4 * s;
    }
    function latency() { var a = audio.ctx; return a && audio.canPlay() ? (a.outputLatency || a.baseLatency || 0) : 0; }
    /** Time of a tap on the audio clock, as the player heard it. */
    function tapTime(evStamp) {
      var heard = typeof evStamp === 'number' && evStamp > 0 ? audio.heardTimeFromPerf(evStamp) : null;
      var t = heard !== null ? heard : audio.now() - latency();
      return t - (game.settings().tapOffset || 0);
    }
    function tap(evStamp) {
      var when = tapTime(evStamp);
      pad.classList.remove('hit'); void pad.offsetWidth; pad.classList.add('hit');
      audio.playNote(84, { duration: 0.08, instrument: 'marimba', velocity: 0.6 });
      if (phase === 'play' || phase === 'count') taps.push(when - t0);
    }
    function finish() {
      phase = 'idle'; countEl.textContent = ''; ctx.setPlaying(false);
      var times = C.onsets(rounds[idx]).map(function (o) { return o.beat * runSpb; });
      var res = C.judgeTaps(times, taps.filter(function (t) { return t > -0.4; }));
      lastResult = res;
      renderStrip(res.grades);
      offerAdjust(res);
      if (!res.pass) { audio.sfx('soft'); ctx.guide.say(res.message + ' Press Go to try again.', 'think'); return; }
      audio.sfx('good');
      if (res.flawless) { game.bonus(c.id, 0); game.flag('flawless'); }
      if (runTempo >= 100) game.bonus(c.id, 1);
      idx++;
      renderTask();
      if (idx >= 3) {
        completed = true;
        ctx.guide.say(res.message + ' Three rhythms read and played. You are sight-reading!', 'cheer');
        game.complete(c.id);
        return;
      }
      nextBtn.hidden = false;
      ctx.guide.say(res.message + ' Ready for the next rhythm?', 'excited');
    }
    // A consistent lean (say 70 ms late every time) usually comes from the device, not the player.
    var adjustBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', hidden: true, 'data-action': 'adjust-timing' });
    task.parentNode.insertBefore(h('div', { class: 'adjust-row' }, adjustBtn), task.nextSibling);
    function offerAdjust(res) {
      adjustBtn.hidden = true;
      if (res.hits < 3 || res.tendency === 'centered') return;
      var ms = Math.round(res.avgOffset * 1000);
      adjustBtn.textContent = 'You tapped about ' + Math.abs(ms) + ' ms ' + res.tendency + '. Adjust timing for this device';
      adjustBtn.onclick = function () {
        var cur = game.settings().tapOffset || 0;
        var next = Math.max(-0.2, Math.min(0.2, cur + res.avgOffset));
        game.setSetting('tapOffset', Math.round(next * 1000) / 1000);
        adjustBtn.hidden = true;
        ctx.guide.say('Timing adjusted by ' + Math.round(res.avgOffset * 1000) + ' ms. You can fine-tune it in Settings.', 'happy');
      };
      adjustBtn.hidden = false;
    }
    function nextRhythm() { nextBtn.hidden = true; renderStrip(null); ctx.guide.say('New rhythm. Listen first, or press Go when you are ready.', 'happy'); }
    renderTask(); renderStrip(null);
    ctx.guide.say(c.intro, 'happy');
    ctx.debug = {
      rounds: rounds, index: function () { return idx; }, phase: function () { return phase; },
      t0: function () { return t0; }, spb: spb, latency: latency, tap: tap, result: function () { return lastResult; }
    };
  }

  TL.labs = TL.labs || {};
  TL.labs.rhythm = {
    mount: function (ctx) {
      var tool = ctx.challenge.tool;
      if (tool === 'grid') return mountGrid(ctx);
      if (tool === 'echo') return mountEcho(ctx);
      if (tool === 'tap') return mountTap(ctx);
      return mountBuilder(ctx);
    },
    builderEvents: builderEvents, tempoControl: tempoControl, MELODY: MELODY
  };
})(typeof self !== 'undefined' ? self : this);
