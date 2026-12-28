/* Theory Lab — Sandbox: free experiment mode with the beat grid, keyboard and measure builder. */
(function (root) {
  'use strict';
  var TL = root.TL; var T = TL.theory; var C = TL.challenges; var P = TL.progress; var ui = TL.ui; var h = ui.h; var W = TL.widgets;

  function randomGroove(meter, rng) {
    var steps = T.gridSteps(meter); var p = C.emptyPattern(steps);
    p.kick[0] = true;
    for (var s = 1; s < steps; s++) {
      if (s % 2 === 0 && meter !== '3/4' && (s / 2) % 2 === 1) p.snare[s] = true;
      else if (rng() < 0.18) p.kick[s] = true;
      if (rng() < 0.72) p.hat[s] = true;
      if (!p.snare[s] && rng() < 0.12) p.clap[s] = true;
    }
    if (meter === '3/4') { p.snare[2] = true; p.snare[4] = true; }
    p.hat[0] = true;
    return p;
  }

  function soundSelect(label, list, current, state, onPick) {
    var stars = P.totalStars(state);
    var sel = h('select', { class: 'select', 'aria-label': label, onchange: function () { onPick(sel.value); } });
    list.forEach(function (item) {
      var locked = stars < item.stars;
      sel.appendChild(h('option', { value: item.id, disabled: locked, selected: item.id === current }, item.name + (locked ? ' (unlocks at ' + item.stars + ' ★)' : '')));
    });
    return h('label', { class: 'select-wrap' }, h('span', { class: 'mini-label' }, label), sel);
  }

  function mount(ctx) {
    var game = ctx.game; var audio = ctx.audio; var state = game.state();
    var sb = state.sandbox;
    if (!P.isSoundUnlocked(state, P.INSTRUMENTS, sb.instrument)) sb.instrument = 'keys';
    if (!P.isSoundUnlocked(state, P.KITS, sb.kit)) sb.kit = 'lab';
    var meter = sb.meter; var steps = T.gridSteps(meter);
    var pattern = sb.pattern && sb.pattern.kick.length === steps ? sb.pattern : randomGroove(meter, ctx.rng);

    // ---- Beat lab
    var transport = new TL.Transport(audio); transport.tempo = sb.tempo;
    var save = function () { sb.pattern = grid.pattern; sb.meter = meter; sb.tempo = transport.tempo; game.saveSoon(); };
    var grid = new W.BeatGrid({
      meter: meter, pattern: pattern,
      onToggle: function (row, step, on) { if (on && !transport.playing) audio.drum(row, { kit: sb.kit }); save(); },
      onAudition: function (row) { audio.drum(row, { kit: sb.kit }); }
    });
    ctx.onCleanup(function () { grid.destroy(); });
    var playBtn = h('button', { type: 'button', class: 'btn btn-primary btn-play', 'data-action': 'play', onclick: togglePlay }, '▶ Play');
    var tempo = TL.labs.rhythm.tempoControl(sb.tempo, 60, 180, function (v) { transport.tempo = v; ctx.setBeatSpeed(60 / v); save(); });
    var seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Beat grid time signature' });
    Object.keys(T.METERS).forEach(function (m) {
      seg.appendChild(h('button', {
        type: 'button', role: 'radio', class: 'seg' + (m === meter ? ' on' : ''), 'aria-checked': m === meter ? 'true' : 'false', 'data-meter': m,
        onclick: function () {
          meter = m; grid.setMeter(m); save();
          Array.prototype.forEach.call(seg.children, function (b) { var on = b.getAttribute('data-meter') === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
          ctx.guide.say(m + ' has ' + T.meterBeats(m) + ' beats per measure. It feels like ' + T.METERS[m].feel + '.', 'happy');
        }
      }, h('span', { class: 'ts' }, h('b', {}, m.split('/')[0]), h('b', {}, m.split('/')[1]))));
    });
    var kitSel = soundSelect('Drum kit', P.KITS, sb.kit, state, function (v) { sb.kit = v; game.saveSoon(); audio.drum('kick', { kit: v }); audio.drum('snare', { kit: v, time: audio.now() + 0.25 }); });
    var beatPanel = h('section', { class: 'panel', 'aria-labelledby': 'sb-beat' },
      h('h3', { id: 'sb-beat', class: 'panel-title' }, 'Beat bench'),
      h('div', { class: 'transport' }, playBtn, tempo.el,
        h('div', { class: 'ts-pick' }, h('span', { class: 'mini-label' }, 'Time'), seg), kitSel,
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () { grid.setPattern(randomGroove(meter, Math.random)); save(); ctx.guide.say('A fresh random groove. Tweak it until it sounds like yours.', 'excited'); } }, '🎲 Random groove'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () { grid.setPattern(C.emptyPattern(T.gridSteps(meter))); save(); } }, 'Clear')),
      grid.el);

    function togglePlay() {
      if (transport.playing) { transport.stop(); return; }
      ctx.setBeatSpeed(60 / transport.tempo);
      transport.start({
        stepBeats: 0.5,
        steps: function () { return T.gridSteps(meter); },
        onStep: function (step, time) { C.GRID_ROWS.forEach(function (row) { if (grid.pattern[row.id][step]) audio.drum(row.id, { time: time, kit: sb.kit }); }); },
        onVisual: function (step) { grid.setPlayhead(step); if (step % 2 === 0) ctx.beat(); },
        onLoop: function () { game.stat('sandboxLoops', 1); },
        onStop: function (reason) { grid.setPlayhead(-1); playBtn.textContent = '▶ Play'; ctx.setPlaying(false); updateFloat(); if (reason === 'hidden') pausedAway = true; }
      });
      playBtn.textContent = '■ Stop'; ctx.setPlaying(true); updateFloat();
    }

    // ---- Keys
    var range = W.keyboardRange();
    var readName = h('div', { class: 'read-name' }, '♪');
    var readSub = h('div', { class: 'read-sub' }, 'Play anything. Chord mode lets keys stay lit so you can stack notes.');
    var staffBox = h('div', { class: 'staff-box', html: TL.art.staff([], {}) });
    var lastNote = null;
    var kb = new W.Keyboard({
      start: range[0], end: range[1], mode: 'play', labels: state.settings.labels, glide: true,
      play: function (m) { audio.playNote(m, { duration: sb.instrument === 'pad' ? 1.4 : 0.9, instrument: sb.instrument }); game.notePlayed('sandbox'); },
      onPress: function (m) {
        if (kb.mode === 'select') return;
        var notes = lastNote !== null && lastNote !== m ? [lastNote, m] : [m];
        staffBox.innerHTML = TL.art.staff(T.spellNotes([m]).map(function (s) { return { midi: s.midi, name: s.name, cls: 'n-sel' }; }), {});
        readName.textContent = T.keyLabel(T.mod12(m)) + T.octaveOf(m);
        readSub.textContent = notes.length === 2
          ? 'From ' + T.noteName(notes[0]) + ': ' + (m > notes[0] ? 'up ' : 'down ') + T.halfSteps(Math.abs(m - notes[0])) + ' (' + T.intervalName(m - notes[0]).toLowerCase() + ').'
          : (T.isBlack(m) ? 'Black key: ' : 'White key: ') + T.LANDMARKS[T.mod12(m)] + '.';
        lastNote = m;
      },
      onSelect: function (sel) {
        var id = T.identify(sel);
        var spelled = T.spellNotes(sel);
        staffBox.innerHTML = TL.art.staff(spelled.map(function (s) { return { midi: s.midi, name: s.name, cls: 'n-sel' }; }), {});
        if (id.kind === 'triad') {
          game.chordFound(id.name, id.quality);
          readName.textContent = id.name;
          readSub.textContent = id.spelled.map(T.displayName).join(' - ') + ': ' + (id.quality === 'major' ? 'bright' : id.quality === 'minor' ? 'dark' : id.mood) + '.';
          setTimeout(function () { audio.playChord(sel, { arpeggio: true, spread: 0.06, instrument: sb.instrument }); }, 120);
        } else if (id.kind === 'interval') { readName.textContent = id.name; readSub.textContent = T.halfSteps(id.semitones) + ' apart.'; }
        else if (id.kind === 'note') { readName.textContent = T.keyLabel(id.pc) + T.octaveOf(id.midi); readSub.textContent = 'Add notes to build a chord.'; }
        else if (id.kind === 'empty') { readName.textContent = '—'; readSub.textContent = 'Chord mode: tap keys to stack them.'; }
        else { readName.textContent = id.kind === 'octave' ? 'Octave' : 'Cluster'; readSub.textContent = 'Not a major or minor chord. Keep experimenting.'; }
      }
    });
    ctx.onCleanup(function () { kb.destroy(); });
    var instSel = soundSelect('Instrument', P.INSTRUMENTS, sb.instrument, state, function (v) { sb.instrument = v; game.saveSoon(); audio.playChord([60, 64, 67], { instrument: v, arpeggio: true, spread: 0.08 }); });
    var chordMode = TL.labs.chord.toggle('Chord mode', false, function (on) {
      kb.setMode(on ? 'select' : 'play');
      ctx.guide.say(on ? 'Chord mode on: tapped keys stay lit. Stack three and I will name the chord.' : 'Chord mode off: keys play and let go.', 'happy');
    });
    var labels = TL.labs.chord.toggle('Key labels', state.settings.labels, function (on) { kb.setLabels(on); game.setSetting('labels', on); });
    game.onSetting(function (k, v) { if (k === 'labels') { kb.setLabels(v); labels.set(v); } });
    // ---- Chord pads: the six chords of a key, one tap each
    var PAD_KEYS = { C: 0, G: 7, F: 5, D: 2 };
    var padsBox = h('div', { class: 'pads-box' });
    var padTimer = null;
    function padVoice(rootPc, quality) {
      var r = 60 + rootPc; if (r > 66) r -= 12;
      return T.QUALITIES[quality].intervals.map(function (iv) { return r + iv; });
    }
    function renderPads() {
      ui.clear(padsBox);
      var keyPc = PAD_KEYS[sb.padKey];
      var seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Key for chord pads' });
      Object.keys(PAD_KEYS).forEach(function (k) {
        seg.appendChild(h('button', { type: 'button', role: 'radio', class: 'seg' + (k === sb.padKey ? ' on' : ''), 'aria-checked': k === sb.padKey ? 'true' : 'false', 'data-padkey': k,
          onclick: function () {
            var keep = document.activeElement === this;
            sb.padKey = k; game.saveSoon(); renderPads();
            if (keep) padsBox.querySelector('[aria-checked="true"]').focus();
          } }, h('span', { class: 'seg-text' }, k)));
      });
      var row = h('div', { class: 'deg-cards pads' });
      C.DEGREES.forEach(function (dg) {
        var ch = C.diatonic(keyPc, dg.num);
        row.appendChild(h('button', { type: 'button', class: 'deg-card pad q-' + ch.quality, 'data-num': dg.num, onclick: function () {
          var notes = padVoice(ch.rootPc, ch.quality);
          audio.playChord(notes, { instrument: sb.instrument, duration: sb.instrument === 'pad' || sb.instrument === 'organ' ? 1.6 : 1.1 });
          audio.playNote(48 + ch.rootPc, { instrument: sb.instrument, duration: 1.0, velocity: 0.6 });
          game.notePlayed('sandbox');
          if (kb.mode !== 'select') { kb.setSelection(notes.filter(function (m) { return m >= kb.start && m <= kb.end; })); clearTimeout(padTimer); padTimer = setTimeout(function () { if (kb.mode !== 'select') kb.setSelection([]); }, 700); }
          readName.textContent = dg.num + ': ' + ch.name;
          readSub.textContent = ch.spelled.join(' - ') + ' in the key of ' + sb.padKey + ' major.';
          staffBox.innerHTML = TL.art.staff(T.spellNotes(notes).map(function (x) { return { midi: x.midi, name: x.name, cls: 'n-sel' }; }), {});
        } }, h('b', {}, dg.num), h('span', {}, ch.name)));
      });
      padsBox.appendChild(h('div', { class: 'pads-head' }, h('span', { class: 'mini-label' }, 'Chord pads: the six chords of a key. Try I, V, vi, IV over a beat.'), seg));
      padsBox.appendChild(row);
    }
    renderPads();
    var keysPanel = h('section', { class: 'panel chord-panel', 'aria-labelledby': 'sb-keys' },
      h('h3', { id: 'sb-keys', class: 'panel-title' }, 'Keyboard bench'),
      h('div', { class: 'chord-top' }, h('div', { class: 'readout' }, readName, readSub), staffBox),
      h('div', { class: 'kb-wrap' }, kb.el),
      h('div', { class: 'kb-tools' }, instSel, chordMode.el, labels.el,
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: function () { audio.playChord(kb.getSelection(), { arpeggio: true, spread: 0.12, instrument: sb.instrument }); } }, '▶ Strum')),
      padsBox);

    // ---- Measure builder (collapsible)
    var bTempo = 90; var timeline = new TL.Timeline(audio);
    var builder = new W.MeasureBuilder({
      meter: '4/4', measures: 2, allowMeter: true,
      onChange: function (st, info) {
        if (info.added && !T.DURATIONS[info.added].rest) audio.playNote(67, { duration: Math.min(1.4, T.DURATIONS[info.added].beats * 60 / bTempo * 0.9), instrument: 'marimba', velocity: 0.7 });
      },
      onMessage: function (msg, mood) { ctx.guide.say(msg, mood); },
      onOverflow: function () { game.flag('overflow'); ctx.guide.say('Overflow! The new time signature holds fewer beats, so a measure spills over.', 'oops'); }
    });
    var bPlay = h('button', { type: 'button', class: 'btn btn-primary btn-play', onclick: function () {
      if (timeline.playing) { timeline.stop(); builder.highlight(-1, -1); bPlay.textContent = '▶ Play'; return; }
      var seq = TL.labs.rhythm.builderEvents(builder.state(), bTempo, audio, builder, { onBeat: function () { ctx.beat(); } });
      bPlay.textContent = '■ Stop';
      timeline.play(seq.events, seq.total, function () { bPlay.textContent = '▶ Play'; });
    } }, '▶ Play');
    var bt = TL.labs.rhythm.tempoControl(bTempo, 60, 140, function (v) { bTempo = v; });
    var details = h('details', { class: 'panel builder-panel' },
      h('summary', { class: 'panel-title' }, 'Measure builder bench'),
      h('div', { class: 'transport' }, bPlay, bt.el, h('button', { type: 'button', class: 'btn btn-ghost', onclick: function () { timeline.stop(); builder.clear(); } }, 'Clear')),
      builder.el);

    ctx.stage.appendChild(beatPanel);
    ctx.stage.appendChild(keysPanel);
    ctx.stage.appendChild(details);
    // Floating Stop button: shown while the beat loops and the main Play button is scrolled away.
    var floatBtn = h('button', { type: 'button', class: 'float-stop', hidden: true, 'aria-label': 'Stop the beat', onclick: function () { transport.stop(); } }, '\u25A0 Stop beat');
    root.document.body.appendChild(floatBtn);
    var playVisible = true;
    function updateFloat() { floatBtn.hidden = !(transport.playing && !playVisible); }
    var io = null;
    if (root.IntersectionObserver) {
      io = new IntersectionObserver(function (entries) { playVisible = entries[0].isIntersecting; updateFloat(); });
      io.observe(playBtn);
    }
    // The beat stops while the tab is hidden (background timers stutter). On return, say so and offer Resume.
    var pausedAway = false; var alive = true;
    function onVisible() {
      if (root.document.visibilityState === 'hidden' || !pausedAway) return;
      pausedAway = false;
      ui.toast('Your beat paused while you were away.', { icon: '\u23F8', ms: 7000, action: { label: 'Resume', onClick: function (e) {
        var t = e && e.currentTarget && e.currentTarget.closest ? e.currentTarget.closest('.toast') : null;
        if (t && t.parentNode) t.parentNode.removeChild(t);
        if (alive && !transport.playing) togglePlay();
      } } });
    }
    root.document.addEventListener('visibilitychange', onVisible);
    ctx.onCleanup(function () { alive = false; root.document.removeEventListener('visibilitychange', onVisible); transport.stop(); timeline.stop(); save(); if (io) io.disconnect(); if (floatBtn.parentNode) floatBtn.parentNode.removeChild(floatBtn); });
    ctx.guide.say('Free experiment time: no goals, no wrong answers. Loop a beat, then play over it on the keyboard. Every change is instant.', 'cheer');
    ctx.debug = { grid: grid, transport: transport, kb: kb, builder: builder };
  }

  TL.labs = TL.labs || {};
  TL.labs.sandbox = { mount: mount, randomGroove: randomGroove };
})(typeof self !== 'undefined' ? self : this);
