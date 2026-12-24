/* Theory Lab — Web Audio engine: synthesized instruments and drums, iOS unlock,
 * a lookahead step sequencer (Transport) and a one-shot Timeline player.
 * Every sound is generated locally; no samples or network requests. */
(function (root) {
  'use strict';
  var T = root.TL.theory;

  function nowPerf() { return (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000; }

  function AudioEngine() {
    this.Ctor = root.AudioContext || root.webkitAudioContext || null;
    this.supported = !!this.Ctor;
    this.ctx = null;
    this.master = null;
    this.send = null;
    this.noiseBuf = null;
    this.volume = 0.8;
    this.enabled = false;      // true once the context is running
    this.voices = [];
    this.stats = { notes: 0, drums: 0, clicks: 0, skipped: 0 };
    this.log = [];
    this.listeners = [];
    this._perf0 = nowPerf();
    this.lastError = null;
  }
  var P = AudioEngine.prototype;

  P.onChange = function (fn) { this.listeners.push(fn); };
  P._emit = function () { var self = this; this.listeners.forEach(function (fn) { try { fn(self); } catch (e) { /* ignore */ } }); };
  P.state = function () { return this.ctx ? this.ctx.state : (this.supported ? 'off' : 'unsupported'); };

  /** Must be called from inside a user gesture (click / touchend / keydown) for iOS Safari. */
  P.unlock = function () {
    var self = this;
    if (!this.supported) return Promise.resolve(false);
    try {
      if (!this.ctx) {
        try { this.ctx = new this.Ctor({ latencyHint: 'interactive' }); } catch (e) { this.ctx = new this.Ctor(); }
        this._build(this.ctx);
        this.ctx.onstatechange = function () { self.enabled = self.ctx.state === 'running'; self._emit(); };
      }
      // Let iOS 17+ play through the ringer switch like a media app.
      try { if (root.navigator && root.navigator.audioSession) root.navigator.audioSession.type = 'playback'; } catch (e) { /* optional API */ }
      // Older iOS needs a sound started inside the gesture.
      var b = this.ctx.createBuffer(1, 1, 22050);
      var s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      var p = this.ctx.resume ? this.ctx.resume() : null;
      return Promise.resolve(p).then(function () {
        self.enabled = self.ctx.state === 'running';
        self._emit();
        return self.enabled;
      }, function (err) { self.lastError = err; return false; });
    } catch (err) {
      this.lastError = err;
      return Promise.resolve(false);
    }
  };
  /** Call on any gesture: revives a context that iOS interrupted or the tab suspended. */
  P.ensureRunning = function () {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      try { this.unlock(); } catch (e) { /* ignore */ }
    }
  };

  P._build = function (ctx) {
    var master = ctx.createGain();
    master.gain.value = this.volume;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    // Small generated reverb for bells and pads.
    var send = ctx.createGain(); send.gain.value = 1;
    try {
      var conv = ctx.createConvolver();
      var len = Math.floor(ctx.sampleRate * 1.6);
      var imp = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = imp.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      }
      conv.buffer = imp;
      var wet = ctx.createGain(); wet.gain.value = 0.35;
      send.connect(conv); conv.connect(wet); wet.connect(master);
    } catch (e) { send.connect(master); }
    var nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var nd = nb.getChannelData(0);
    for (var k = 0; k < nd.length; k++) nd[k] = Math.random() * 2 - 1;
    this.master = master; this.send = send; this.noiseBuf = nb;
  };

  P.setVolume = function (v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx) {
      try { this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02); } catch (e) { this.master.gain.value = this.volume; }
    }
  };

  /** Converts a DOM event timestamp (performance.now() clock) into audio time as heard by
   *  the listener, using the context's output timestamp so speaker latency is included.
   *  Returns null when the browser cannot provide the mapping. */
  P.heardTimeFromPerf = function (perfMs) {
    var ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || typeof ctx.getOutputTimestamp !== 'function') return null;
    try {
      var o = ctx.getOutputTimestamp();
      if (!o || !(o.contextTime > 0) || !(o.performanceTime > 0)) return null;
      var t = o.contextTime + (perfMs - o.performanceTime) / 1000;
      return Math.abs(t - ctx.currentTime) < 1 ? t : null;
    } catch (e) { return null; }
  };
  P.clockId = function () { return this.ctx && this.ctx.state === 'running' ? 'audio' : 'perf'; };
  P.now = function () {
    if (this.ctx && this.ctx.state === 'running') return this.ctx.currentTime;
    return nowPerf() - this._perf0;
  };
  P.canPlay = function () { return !!(this.ctx && this.ctx.state === 'running') || this._offline; };

  P._record = function (ev) {
    this.log.push(ev);
    if (this.log.length > 120) this.log.shift();
  };
  // Voice cap: only voices that have already started may be stolen, so sounds scheduled for
  // later (a reward playback, a song) are never cut before they begin. A much higher hard cap
  // still protects slow devices from runaway scheduling.
  var VOICE_CAP = 48; var HARD_CAP = 160;
  P._track = function (voice) {
    var now = this.ctx.currentTime;
    this.voices = this.voices.filter(function (v) { return v.end > now; });
    this.voices.push(voice);
    if (this.voices.length > VOICE_CAP) {
      var idx = -1;
      for (var i = 0; i < this.voices.length - 1; i++) { if (this.voices[i].start <= now) { idx = i; break; } }
      if (idx < 0 && this.voices.length > HARD_CAP) idx = 0;
      if (idx >= 0) { var old = this.voices.splice(idx, 1)[0]; old.stop(); }
    }
    return voice;
  };
  P._makeVoice = function (sources, gain, end, start) {
    var ctx = this.ctx;
    return {
      start: start === undefined ? ctx.currentTime : start,
      end: end,
      stop: function () {
        var t = ctx.currentTime;
        try { gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + 0.03); } catch (e) { /* ignore */ }
        sources.forEach(function (s) { try { s.stop(t + 0.05); } catch (e) { /* already stopped */ } });
        this.end = t;
      }
    };
  };

  var INSTRUMENTS = {
    keys: { partials: [['triangle', 1, 0.75, -4], ['triangle', 1, 0.45, 5], ['sine', 2, 0.26], ['sine', 3, 0.07]], a: 0.004, d: 0.9, s: 0.12, r: 0.35, filter: 7, send: 0.14, level: 0.4, hammer: true },
    bell: { partials: [['sine', 1, 1], ['sine', 2.76, 0.35], ['sine', 5.4, 0.16], ['sine', 8.93, 0.07]], a: 0.002, d: 1.6, s: 0.04, r: 1.0, filter: 0, send: 0.35, level: 0.36 },
    synth: { partials: [['sawtooth', 1, 0.6], ['square', 0.5, 0.25]], a: 0.01, d: 0.25, s: 0.55, r: 0.2, filter: 4, q: 5, send: 0.1, level: 0.26 },
    pad: { partials: [['sawtooth', 1, 0.5, -9], ['sawtooth', 1, 0.5, 9], ['triangle', 0.5, 0.4]], a: 0.22, d: 0.5, s: 0.7, r: 0.9, filter: 3, send: 0.4, level: 0.22 },
    organ: { partials: [['sine', 1, 1], ['sine', 2, 0.55], ['sine', 3, 0.3], ['sine', 4, 0.18], ['sine', 6, 0.08]], a: 0.02, d: 0.1, s: 0.85, r: 0.12, filter: 0, send: 0.25, level: 0.2 },
    marimba: { partials: [['sine', 1, 1], ['sine', 4, 0.12], ['triangle', 2, 0.1]], a: 0.003, d: 0.35, s: 0.32, r: 0.12, filter: 0, send: 0.08, level: 0.5 }
  };

  /** Play a pitched note. opts: time (audio seconds), duration (seconds), instrument, velocity. */
  P.playNote = function (midi, opts) {
    opts = opts || {};
    this.stats.notes++;
    this._record({ type: 'note', midi: midi, instrument: opts.instrument || 'keys' });
    if (!this.canPlay()) { this.stats.skipped++; return null; }
    var ctx = this.ctx;
    var inst = INSTRUMENTS[opts.instrument] || INSTRUMENTS.keys;
    var t = Math.max(ctx.currentTime, opts.time || ctx.currentTime);
    var dur = opts.duration || 0.6;
    var vel = (opts.velocity == null ? 0.9 : opts.velocity) * inst.level;
    var f = T.midiToFreq(midi);
    var g = ctx.createGain();
    var peak = Math.max(0.0002, vel);
    var sus = Math.max(0.0001, peak * inst.s);
    var holdEnd = Math.max(t + inst.a + 0.01, t + dur);
    // Attack ramp, exponential decay toward sustain, then an exponential release.
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + inst.a);
    g.gain.setTargetAtTime(sus, t + inst.a, inst.d / 3);
    g.gain.setTargetAtTime(0.0001, holdEnd, inst.r / 5);
    var out = g;
    if (inst.filter) {
      var flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.Q.value = inst.q || 0.7;
      flt.frequency.setValueAtTime(Math.min(16000, f * inst.filter * 2), t);
      flt.frequency.exponentialRampToValueAtTime(Math.min(12000, Math.max(200, f * inst.filter)), t + 0.3);
      g.connect(flt); out = flt;
    }
    out.connect(this.master);
    if (inst.send) { var sg = ctx.createGain(); sg.gain.value = inst.send; out.connect(sg); sg.connect(this.send); }
    var end = holdEnd + inst.r + 0.05;
    var sources = inst.partials.map(function (p) {
      var o = ctx.createOscillator();
      o.type = p[0];
      o.frequency.setValueAtTime(f * p[1], t);
      if (p[3]) o.detune.value = p[3];
      var pg = ctx.createGain(); pg.gain.value = p[2];
      o.connect(pg); pg.connect(g);
      o.start(t); o.stop(end);
      return o;
    });
    if (inst.hammer && this.noiseBuf) {
      // A soft felt-hammer tick at the start of each piano note; brighter for higher notes.
      var hn = ctx.createBufferSource(); hn.buffer = this.noiseBuf;
      var hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = Math.min(6000, 900 + f * 2); hf.Q.value = 1.2;
      var hg = ctx.createGain();
      hg.gain.setValueAtTime(peak * 0.22, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      hn.connect(hf); hf.connect(hg); hg.connect(this.master);
      hn.start(t, Math.random() * 0.5); hn.stop(t + 0.05);
      sources.push(hn);
    }
    sources[0].onended = function () { try { out.disconnect(); } catch (e) { /* ignore */ } };
    return this._track(this._makeVoice(sources, g, end, t));
  };

  P.playChord = function (midis, opts) {
    opts = opts || {};
    var self = this;
    var t = (opts.time != null ? opts.time : this.now());
    var spread = opts.arpeggio ? (opts.spread || 0.32) : 0;
    return midis.map(function (m, i) {
      return self.playNote(m, { time: t + i * spread, duration: opts.duration || 1.1, instrument: opts.instrument, velocity: (opts.velocity || 0.8) * (opts.arpeggio ? 1 : 0.8) });
    });
  };

  P._noise = function (t, dur, filterType, freq, q, level, decay) {
    var ctx = this.ctx;
    var src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    var flt = ctx.createBiquadFilter(); flt.type = filterType; flt.frequency.value = freq; flt.Q.value = q || 0.7;
    var g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur);
    return { src: src, gain: g };
  };
  P._tone = function (t, type, f0, f1, sweep, level, decay, filterFreq) {
    var ctx = this.ctx;
    var o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
    var g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    if (filterFreq) {
      var flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = filterFreq;
      o.connect(flt); flt.connect(g);
    } else o.connect(g);
    g.connect(this.master);
    o.start(t); o.stop(t + decay + 0.05);
    return { src: o, gain: g };
  };

  var KITS = {
    lab: {
      kick: function (e, t) { return [e._tone(t, 'sine', 150, 45, 0.12, 1.0, 0.45)]; },
      snare: function (e, t) { return [e._noise(t, 0.25, 'highpass', 1200, 0.7, 0.55, 0.18), e._tone(t, 'triangle', 190, 160, 0.1, 0.35, 0.12)]; },
      hat: function (e, t) { return [e._noise(t, 0.08, 'highpass', 7500, 0.7, 0.32, 0.05)]; },
      clap: function (e, t) {
        return [e._noise(t, 0.04, 'bandpass', 1400, 0.8, 0.6, 0.03), e._noise(t + 0.012, 0.04, 'bandpass', 1400, 0.8, 0.6, 0.03), e._noise(t + 0.024, 0.25, 'bandpass', 1400, 0.8, 0.55, 0.16)];
      }
    },
    junk: {
      kick: function (e, t) { return [e._tone(t, 'square', 90, 50, 0.08, 0.6, 0.25, 320)]; },
      snare: function (e, t) { return [e._noise(t, 0.2, 'bandpass', 3000, 2, 0.5, 0.15), e._tone(t, 'square', 540, 520, 0.1, 0.12, 0.18), e._tone(t, 'square', 805, 790, 0.1, 0.09, 0.2)]; },
      hat: function (e, t) { return [e._tone(t, 'triangle', 3200, 3150, 0.05, 0.16, 0.06), e._tone(t, 'triangle', 4870, 4800, 0.05, 0.1, 0.05)]; },
      clap: function (e, t) { return [e._tone(t, 'sine', 900, 850, 0.04, 0.6, 0.07), e._noise(t, 0.03, 'highpass', 2000, 0.7, 0.2, 0.02)]; }
    },
    boom: {
      kick: function (e, t) { return [e._tone(t, 'sine', 110, 48, 0.09, 1.0, 1.1)]; },
      snare: function (e, t) { return [e._noise(t, 0.3, 'lowpass', 5000, 0.7, 0.5, 0.25), e._tone(t, 'sine', 220, 180, 0.1, 0.4, 0.2)]; },
      hat: function (e, t) { return [e._noise(t, 0.05, 'highpass', 9000, 0.7, 0.3, 0.03)]; },
      clap: function (e, t) {
        return [e._noise(t, 0.05, 'bandpass', 1000, 0.6, 0.6, 0.04), e._noise(t + 0.018, 0.05, 'bandpass', 1000, 0.6, 0.6, 0.04), e._noise(t + 0.036, 0.4, 'bandpass', 1000, 0.6, 0.55, 0.3)];
      }
    },
    hand: {
      kick: function (e, t) { return [e._tone(t, 'sine', 130, 92, 0.08, 0.9, 0.35)]; },
      snare: function (e, t) { return [e._tone(t, 'sine', 330, 290, 0.05, 0.7, 0.18), e._noise(t, 0.04, 'bandpass', 2500, 1.2, 0.15, 0.03)]; },
      hat: function (e, t) { return [e._noise(t, 0.12, 'bandpass', 6500, 1.5, 0.28, 0.09)]; },
      clap: function (e, t) { return [e._tone(t, 'sine', 2500, 2450, 0.02, 0.45, 0.05)]; }
    }
  };

  P.drum = function (type, opts) {
    opts = opts || {};
    this.stats.drums++;
    this._record({ type: 'drum', drum: type, kit: opts.kit || 'lab' });
    if (!this.canPlay()) { this.stats.skipped++; return null; }
    var kit = KITS[opts.kit] || KITS.lab;
    var fn = kit[type]; if (!fn) return null;
    var t = Math.max(this.ctx.currentTime, opts.time || this.ctx.currentTime);
    var parts = fn(this, t);
    var srcs = parts.map(function (p) { return p.src; });
    return this._track(this._makeVoice(srcs, parts[0].gain, t + 1.2, t));
  };

  P.click = function (opts) {
    opts = opts || {};
    this.stats.clicks++;
    if (!this.canPlay()) { this.stats.skipped++; return null; }
    var t = Math.max(this.ctx.currentTime, opts.time || this.ctx.currentTime);
    var p = this._tone(t, 'sine', opts.accent ? 1760 : 1180, null, 0, opts.accent ? 0.28 : 0.16, 0.04);
    return this._track(this._makeVoice([p.src], p.gain, t + 0.1, t));
  };

  /** Little musical signals. */
  P.sfx = function (name) {
    if (!this.canPlay()) return;
    var t = this.ctx.currentTime + 0.01; var self = this;
    var seqs = {
      good: [[76, 0], [83, 0.09]],
      soft: [[67, 0], [64, 0.12]],
      power: [[60, 0], [64, 0.08], [67, 0.16], [72, 0.24]],
      fanfare: [[72, 0], [76, 0.12], [79, 0.24], [84, 0.38], [88, 0.52]],
      unlock: [[79, 0], [84, 0.1], [91, 0.2]],
      tap: [[84, 0]]
    };
    (seqs[name] || []).forEach(function (n) {
      self.playNote(n[0], { time: t + n[1], duration: name === 'fanfare' ? 0.5 : 0.18, instrument: 'bell', velocity: name === 'soft' ? 0.35 : 0.6 });
    });
    this.stats.notes -= (seqs[name] || []).length; // sfx are not "notes played" for stats
  };

  P.cancelAll = function () {
    this.voices.forEach(function (v) { v.stop(); });
    this.voices = [];
  };

  /** Test helper: render whatever `fn` schedules into an OfflineAudioContext and measure it. */
  P.renderOffline = function (seconds, fn) {
    var Off = root.OfflineAudioContext || root.webkitOfflineAudioContext;
    if (!Off) return Promise.reject(new Error('OfflineAudioContext unsupported'));
    var saved = { ctx: this.ctx, master: this.master, send: this.send, noiseBuf: this.noiseBuf, voices: this.voices };
    var off = new Off(2, Math.floor(44100 * seconds), 44100);
    this.ctx = off; this.voices = []; this._offline = true;
    this._build(off);
    try { fn(this, 0.02); } finally {
      this.ctx = saved.ctx; this.master = saved.master; this.send = saved.send; this.noiseBuf = saved.noiseBuf; this.voices = saved.voices; this._offline = false;
    }
    return off.startRendering().then(function (buf) {
      var d = buf.getChannelData(0); var peak = 0; var sum = 0;
      for (var i = 0; i < d.length; i++) { var a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; }
      return { peak: peak, rms: Math.sqrt(sum / d.length), length: d.length };
    });
  };

  // --------------------------------------------------------------- Transport
  /** Loops a step sequence with sample-accurate audio scheduling and rAF visuals. */
  var running = []; // transports currently looping, so a hidden tab can stop them all
  function Transport(engine) {
    this.engine = engine; this.tempo = 100; this.playing = false;
    this.timer = null; this.raf = null; this.queue = []; this.loops = 0;
  }
  /** Stops every looping transport (used when the tab is hidden: background timers are
   *  throttled, so a loop would stutter and reset instead of keeping time). */
  Transport.stopAll = function (reason) { running.slice().forEach(function (t) { t.stop(reason); }); };
  Transport.prototype.start = function (opts) {
    this.stop();
    this.opts = opts; this.playing = true; this.step = 0; this.loops = 0;
    if (running.indexOf(this) < 0) running.push(this);
    this.clock = this.engine.clockId();
    this.nextTime = this.engine.now() + 0.08;
    var self = this;
    this.timer = setInterval(function () { self._schedule(); }, 25);
    this._schedule();
    var tick = function () { if (!self.playing) return; self._visual(); self.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  };
  Transport.prototype._stepDur = function () { return 60 / this.tempo * (this.opts.stepBeats || 0.5); };
  Transport.prototype._schedule = function () {
    if (!this.playing) return;
    var e = this.engine;
    if (e.clockId() !== this.clock) { this.clock = e.clockId(); this.nextTime = e.now() + 0.05; this.queue = []; }
    var ahead = e.now() + 0.12;
    var guard = 0;
    if (this.nextTime < e.now() - 0.5) this.nextTime = e.now() + 0.02; // fell far behind (background tab)
    while (this.nextTime < ahead && guard++ < 32) {
      var steps = this.opts.steps();
      if (this.step >= steps) this.step = 0;
      try { this.opts.onStep(this.step, this.nextTime); } catch (err) { if (root.console) console.error(err); }
      this.queue.push({ t: this.nextTime, step: this.step });
      this.nextTime += this._stepDur();
      this.step++;
      if (this.step >= steps) { this.step = 0; this.queue.push({ t: this.nextTime - 0.001, loop: true }); }
    }
    if (this.queue.length > 64) this.queue.splice(0, this.queue.length - 64);
  };
  Transport.prototype._visual = function () {
    var now = this.engine.now();
    while (this.queue.length && this.queue[0].t <= now) {
      var item = this.queue.shift();
      try {
        if (item.loop) { this.loops++; if (this.opts.onLoop) this.opts.onLoop(this.loops); }
        else if (this.opts.onVisual) this.opts.onVisual(item.step);
      } catch (err) { if (root.console) console.error(err); }
      if (!this.playing) return;
    }
  };
  /** `reason` (for example 'hidden') is passed on to the loop's onStop handler. */
  Transport.prototype.stop = function (reason) {
    var was = this.playing;
    this.playing = false;
    var ri = running.indexOf(this); if (ri >= 0) running.splice(ri, 1);
    if (this.timer) clearInterval(this.timer);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.timer = null; this.raf = null; this.queue = [];
    if (was && this.opts && this.opts.onStop) { try { this.opts.onStop(reason); } catch (e) { /* ignore */ } }
  };

  // ---------------------------------------------------------------- Timeline
  /** Plays a fixed list of events once. events: [{at: seconds, sound: fn(time) -> voice(s), visual: fn()}] */
  function Timeline(engine) { this.engine = engine; this.playing = false; this.voices = []; this.raf = null; }
  Timeline.prototype.play = function (events, total, onDone) {
    this.stop();
    var e = this.engine; var self = this;
    this.playing = true;
    var t0 = e.now() + 0.08;
    var clock = e.clockId();
    this.voices = [];
    events.forEach(function (ev) {
      if (ev.sound) {
        var v = ev.sound(t0 + ev.at);
        if (v) self.voices = self.voices.concat(v);
      }
    });
    var queue = events.filter(function (ev) { return ev.visual; }).map(function (ev) { return { t: t0 + ev.at, fn: ev.visual }; });
    queue.push({ t: t0 + total, fn: function () { self.playing = false; if (onDone) onDone(); } });
    queue.sort(function (a, b) { return a.t - b.t; });
    var tick = function () {
      if (!self.playing) return;
      if (e.clockId() !== clock) { // clock source changed mid-play (audio suspended): finish quietly
        var shift = e.now() - (queue.length ? queue[0].t : 0); clock = e.clockId();
        queue.forEach(function (q) { q.t += shift; });
      }
      var now = e.now();
      while (queue.length && queue[0].t <= now) {
        var q = queue.shift();
        try { q.fn(); } catch (err) { if (root.console) console.error(err); }
      }
      if (self.playing) self.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
    return t0;
  };
  Timeline.prototype.stop = function () {
    this.playing = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.voices.forEach(function (v) { if (v && v.stop) v.stop(); });
    this.voices = [];
  };

  root.TL = root.TL || {};
  root.TL.AudioEngine = AudioEngine;
  root.TL.Transport = Transport;
  root.TL.Timeline = Timeline;
})(typeof self !== 'undefined' ? self : this);
