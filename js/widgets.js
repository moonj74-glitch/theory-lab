/* Theory Lab — DOM helpers and reusable interactive widgets. */
(function (root) {
  'use strict';
  var T = root.TL.theory;
  var C = root.TL.challenges;
  var art = root.TL.art;
  var doc = root.document;

  // ---------------------------------------------------------------- helpers
  function h(tag, attrs) {
    var el = doc.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { el.style[s] = v[s]; });
      else el.setAttribute(k, v === true ? '' : String(v));
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    if (attrs.role === 'radio') {
      el.tabIndex = attrs['aria-checked'] === 'true' ? 0 : -1;
      if (attrs['data-meter']) el.setAttribute('aria-label', attrs['data-meter'] + ' time');
    }
    if (attrs.role === 'radiogroup') {
      el.addEventListener('click', function () {
        Array.prototype.forEach.call(el.children, function (b) { b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1; });
      });
      el.addEventListener('keydown', function (e) {
        var dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
        var choices = el.querySelectorAll('[role=radio]:not(:disabled)');
        var i = Array.prototype.indexOf.call(choices, e.target);
        if (i < 0) return;
        e.preventDefault();
        var next = choices[(i + dir + choices.length) % choices.length];
        next.focus(); next.click();
      });
    }
    return el;
  }
  function append(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(c.nodeType ? c : doc.createTextNode(String(c)));
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function reducedMotion() {
    if (doc.documentElement.classList.contains('calm')) return true;
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // Screen-reader announcements. Messages sent close together are read as one, so none is lost.
  var pendingAnnounce = []; var announceTimer = null;
  function announce(text) {
    // Inside an open window, use that window's own live region: screen readers may skip
    // page content outside a modal dialog.
    var top = openModals.length ? openModals[openModals.length - 1].el.querySelector('.modal-live') : null;
    var live = top || doc.getElementById('live'); if (!live || !text) return;
    pendingAnnounce.push(String(text));
    if (announceTimer) return;
    live.textContent = '';
    announceTimer = setTimeout(function () { announceTimer = null; live.textContent = pendingAnnounce.join(' '); pendingAnnounce = []; }, 60);
  }

  function toast(text, opts) {
    opts = opts || {};
    var box = doc.getElementById('toasts'); if (!box) return;
    while (box.children.length >= 3) box.removeChild(box.firstChild); // keep at most three on screen
    var t = h('div', { class: 'toast ' + (opts.kind || ''), role: 'status' },
      opts.icon ? h('span', { class: 'toast-icon', 'aria-hidden': 'true' }, opts.icon) : null,
      h('span', { class: 'toast-text' }, text),
      opts.action ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm toast-action', onclick: opts.action.onClick }, opts.action.label) : null);
    box.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, opts.ms || 3600);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, (opts.ms || 3600) + 500);
  }

  var openModals = [];
  function modal(o) {
    var rootEl = doc.getElementById('modal-root');
    var prevFocus = doc.activeElement;
    var titleId = 'm-title-' + Math.random().toString(36).slice(2, 8);
    var close = function (reason) {
      if (!wrap.parentNode) return;
      wrap.parentNode.removeChild(wrap);
      doc.removeEventListener('keydown', onKey, true);
      openModals = openModals.filter(function (m) { return m !== api; });
      if (prevFocus && prevFocus.focus && doc.body.contains(prevFocus)) { try { prevFocus.focus(); } catch (e) { /* ignore */ } }
      if (o.onClose) o.onClose(reason);
      if (!openModals.length) doc.dispatchEvent(new Event('tl-modal-closed'));
    };
    var actions = (o.actions || []).map(function (a) {
      return h('button', {
        class: 'btn ' + (a.primary ? 'btn-primary' : a.danger ? 'btn-danger' : 'btn-ghost'), id: a.id || null, type: 'button',
        onclick: function () { if (a.onClick) a.onClick(api); if (a.close !== false) close('action'); }
      }, a.label);
    });
    var dialog = h('div', { class: 'modal ' + (o.cls || ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      o.art ? h('div', { class: 'modal-art', html: o.art }) : null,
      h('h2', { id: titleId, class: 'modal-title' }, o.title),
      h('div', { class: 'modal-body' }, typeof o.body === 'string' ? h('p', {}, o.body) : o.body),
      actions.length ? h('div', { class: 'modal-actions' }, actions) : null,
      h('div', { class: 'sr-only modal-live', 'aria-live': 'polite' }));
    var wrap = h('div', { class: 'modal-wrap' }, h('div', { class: 'modal-scrim', onclick: function () { if (o.dismissible !== false) close('scrim'); } }), dialog);
    function onKey(e) {
      if (openModals[openModals.length - 1] !== api) return;
      if (e.key === 'Escape' && o.dismissible !== false) { e.preventDefault(); close('escape'); }
      if (e.key === 'Tab') {
        var f = stops();
        if (!f.length) return;
        var first = f[0]; var last = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    doc.addEventListener('keydown', onKey, true);
    rootEl.appendChild(wrap);
    var api = { close: close, el: dialog };
    openModals.push(api);
    function stops() {
      return Array.prototype.filter.call(dialog.querySelectorAll('button, [href], input, select, textarea, [tabindex]'),
        function (e) { return !e.disabled && e.tabIndex >= 0 && e.getClientRects().length && !e.closest('[inert]'); });
    }
    setTimeout(function () {
      if (openModals[openModals.length - 1] !== api) return;
      var list = stops(), focusTarget = list.filter(function (e) { return e.classList.contains('btn-primary'); })[0] || list[0];
      if (focusTarget) focusTarget.focus();
    }, 20);
    return api;
  }
  function modalOpen() { return openModals.length > 0; }
  function closeAllModals() { openModals.slice().reverse().forEach(function (m) { m.close('route'); }); }

  function confetti() {
    if (reducedMotion()) return;
    var colors = ['#ff7a59', '#2ec4b6', '#ffd166', '#8a5cf6', '#ff8fab', '#4cc9f0'];
    var box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    for (var i = 0; i < 40; i++) {
      box.appendChild(h('i', { style: {
        left: (Math.random() * 100) + '%', background: colors[i % colors.length],
        animationDelay: (Math.random() * 0.4) + 's', animationDuration: (1.6 + Math.random() * 1.2) + 's',
        transform: 'rotate(' + Math.round(Math.random() * 360) + 'deg)'
      } }));
    }
    doc.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 3200);
  }

  /** A character with a speech bubble. */
  function Guide(name, mood, text) {
    this.name = name;
    this.face = h('div', { class: 'guide-face' });
    this.text = h('p', { class: 'guide-text', role: 'status', 'aria-live': 'polite' });
    this.el = h('div', { class: 'guide guide-' + name }, this.face, h('div', { class: 'bubble' }, this.text));
    this.say(text || '', mood || 'happy', true);
  }
  Guide.prototype.say = function (text, mood, quiet) {
    if (mood !== this.mood) { this.face.innerHTML = art.character(this.name, mood); this.mood = mood; }
    if (text === this.current) return;
    this.current = text;
    this.text.textContent = text;
    if (!quiet && !reducedMotion()) {
      this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
    }
  };

  // ---------------------------------------------------------------- BeatGrid
  function BeatGrid(opts) {
    this.opts = opts;
    this.meter = opts.meter || '4/4';
    this.pattern = opts.pattern || C.emptyPattern(T.gridSteps(this.meter));
    this.el = h('div', { class: 'beatgrid', role: 'group', 'aria-label': 'Beat grid' });
    // Drag to paint: press a square, then slide across others to set them the same way.
    var self = this;
    this.paint = null; this.pending = null;
    function cellAt(e) {
      var under = doc.elementFromPoint(e.clientX, e.clientY);
      var cell = under && under.closest ? under.closest('.bg-cell') : null;
      return cell && self.el.contains(cell) ? { row: cell.getAttribute('data-row'), step: Number(cell.getAttribute('data-step')) } : null;
    }
    this.el.addEventListener('pointermove', function (e) {
      var at;
      if (self.pending && self.pending.id === e.pointerId) {
        at = cellAt(e);
        if (!at || (at.row === self.pending.row && at.step === self.pending.step)) return;
        // Touch strokes paint along a row; a mostly vertical move is a page scroll, not a stroke.
        var dx = Math.abs(e.clientX - self.pending.x); var dy = Math.abs(e.clientY - self.pending.y);
        if (at.row !== self.pending.row || dy > dx) { self.pending = null; return; }
        var p = self.pending; self.pending = null;
        self.toggle(p.row, p.step);
        self.paint = { id: e.pointerId, value: self.pattern[p.row][p.step], row: p.row };
      }
      if (!self.paint || self.paint.id !== e.pointerId) return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { self.paint = null; return; }
      at = cellAt(e);
      if (at && e.pointerType !== 'mouse' && at.row !== self.paint.row) return;
      if (at && self.pattern[at.row][at.step] !== self.paint.value) self.toggle(at.row, at.step, self.paint.value);
    });
    this.el.addEventListener('pointerup', function (e) {
      if (self.pending && self.pending.id === e.pointerId) {
        var p = self.pending; self.pending = null;
        // Only a real tap toggles: the finger stayed put and the page did not scroll underneath it.
        var moved = Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
        if (moved < 12 && Math.abs((root.scrollY || 0) - p.scroll) < 4) self.toggle(p.row, p.step);
      }
      self.paint = null;
    });
    this.el.addEventListener('pointercancel', function () { self.pending = null; self.paint = null; }); // the page scrolled instead
    this._docUp = function () { self.paint = null; self.pending = null; };
    doc.addEventListener('pointerup', this._docUp);
    this.render();
  }
  /** Removes the page-level listener so old grids do not linger after leaving a screen. */
  BeatGrid.prototype.destroy = function () {
    if (this._docUp) { doc.removeEventListener('pointerup', this._docUp); this._docUp = null; }
  };
  BeatGrid.prototype.render = function () {
    var self = this; clear(this.el);
    var steps = T.gridSteps(this.meter);
    this.el.style.setProperty('--steps', steps);
    var head = h('div', { class: 'bg-row bg-head', 'aria-hidden': 'true' }, h('span', { class: 'bg-label' }, ''));
    for (var s = 0; s < steps; s++) head.appendChild(h('span', { class: 'bg-num ' + (s % 2 ? 'off' : 'on') }, T.stepLabel(s)));
    this.el.appendChild(head);
    this.cells = {};
    C.GRID_ROWS.forEach(function (row) {
      var r = h('div', { class: 'bg-row row-' + row.id });
      r.appendChild(h('button', {
        class: 'bg-label', type: 'button', title: 'Hear the ' + row.name.toLowerCase(),
        'aria-label': 'Hear the ' + row.name, onclick: function () { if (self.opts.onAudition) self.opts.onAudition(row.id); }
      }, row.name));
      self.cells[row.id] = [];
      for (var st = 0; st < steps; st++) {
        (function (step) {
          var on = !!self.pattern[row.id][step];
          var b = h('button', {
            class: 'bg-cell ' + (step % 2 ? 'off' : 'on') + (on ? ' active' : ''), type: 'button',
            'aria-pressed': on ? 'true' : 'false', 'aria-label': row.name + ', ' + T.stepPhrase(step),
            'data-row': row.id, 'data-step': step,
            onclick: function (e) { if (e.detail === 0) self.toggle(row.id, step); }, // keyboard (Enter/Space)
            onpointerdown: function (e) {
              if (e.button !== undefined && e.button > 0) return;
              if (e.pointerType === 'mouse') {
                self.toggle(row.id, step);
                self.paint = { id: e.pointerId, value: self.pattern[row.id][step] };
              } else {
                // Touch: wait to see whether this is a tap, a sideways paint stroke, or a page scroll.
                self.pending = { id: e.pointerId, row: row.id, step: step, x: e.clientX, y: e.clientY, scroll: root.scrollY || 0 };
              }
            }
          });
          self.cells[row.id].push(b); r.appendChild(b);
        })(st);
      }
      self.el.appendChild(r);
    });
  };
  BeatGrid.prototype.toggle = function (row, step, value) {
    var v = value === undefined ? !this.pattern[row][step] : !!value;
    this.pattern[row][step] = v;
    var b = this.cells[row][step];
    b.classList.toggle('active', v); b.setAttribute('aria-pressed', v ? 'true' : 'false');
    if (v && !reducedMotion()) { b.classList.remove('boing'); void b.offsetWidth; b.classList.add('boing'); }
    if (this.opts.onToggle) this.opts.onToggle(row, step, v);
  };
  BeatGrid.prototype.setPattern = function (p) { this.pattern = p; this.render(); };
  /** Shows a faint outline of another pattern (used to reveal an Echo Beats target). */
  BeatGrid.prototype.setGhost = function (p) {
    var self = this;
    C.GRID_ROWS.forEach(function (r) { self.cells[r.id].forEach(function (b, i) {
      var target = !!(p && p[r.id][i]);
      b.classList.toggle('ghost', target);
      if (p) b.setAttribute('aria-current', target ? 'true' : 'false');
      else b.removeAttribute('aria-current');
    }); });
  };
  BeatGrid.prototype.setMeter = function (meter) {
    var steps = T.gridSteps(meter); var old = this.pattern; var p = C.emptyPattern(steps);
    C.GRID_ROWS.forEach(function (r) { for (var i = 0; i < steps; i++) p[r.id][i] = !!(old[r.id] && old[r.id][i]); });
    this.meter = meter; this.pattern = p; this.render();
  };
  BeatGrid.prototype.setPlayhead = function (step) {
    var self = this;
    C.GRID_ROWS.forEach(function (r) {
      self.cells[r.id].forEach(function (b, i) {
        var now = i === step;
        b.classList.toggle('now', now);
        if (now && self.pattern[r.id][i]) { b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }
      });
    });
    var nums = this.el.querySelectorAll('.bg-num');
    for (var i = 0; i < nums.length; i++) nums[i].classList.toggle('now', i === step);
  };

  // ---------------------------------------------------------------- Keyboard
  var KEYMAP = { a: 60, w: 61, s: 62, e: 63, d: 64, f: 65, t: 66, g: 67, y: 68, h: 69, u: 70, j: 71, k: 72, o: 73, l: 74, p: 75, ';': 76, "'": 77 };
  var keyboards = [];
  doc.addEventListener('keydown', function (e) {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || modalOpen()) return;
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag)) return;
    var midi = KEYMAP[e.key && e.key.toLowerCase()];
    if (midi === undefined) return;
    var kb = keyboards.filter(function (k) { return doc.body.contains(k.el); }).pop();
    if (!kb) return;
    if (midi < kb.start || midi > kb.end) return;
    e.preventDefault();
    kb.press(midi, 'computer');
  });

  /** opts: start, end, mode ('play'|'select'), maxSelect, labels, onPress(midi), onSelect(list), play(midi) */
  function Keyboard(opts) {
    this.opts = opts;
    this.mode = opts.mode || 'play';
    this.maxSelect = opts.maxSelect || 4;
    this.selection = [];
    this.marks = {};
    this.el = h('div', { class: 'keyboard', role: 'group', 'aria-label': 'Piano keyboard' });
    this.sliding = {}; // pointerId -> midi under that finger (glissando)
    if (opts.glide) this._bindGlide();
    this.setRange(opts.start || 60, opts.end || 83);
    this.setLabels(opts.labels !== false);
    keyboards.push(this);
  }
  Keyboard.prototype.setRange = function (start, end) {
    var self = this;
    this.start = start; this.end = end; clear(this.el); this.keys = {};
    var whites = []; for (var m = start; m <= end; m++) if (!T.isBlack(m)) whites.push(m);
    var ww = 100 / whites.length;
    // Phone-sized keyboards (10 white keys or fewer) get wider black keys for easier tapping.
    var bw = whites.length <= 10 ? 0.70 : 0.62;
    this.el.style.setProperty('--white-count', whites.length);
    for (var midi = start; midi <= end; midi++) {
      (function (m) {
        var black = T.isBlack(m);
        var pc = T.mod12(m);
        var label = black
          ? h('span', { class: 'key-label' }, h('span', { class: 'kl-sharp' }, T.SHARP_NAMES[pc]), h('span', { class: 'kl-flat' }, T.FLAT_NAMES[pc]))
          : h('span', { class: 'key-label' }, T.SHARP_NAMES[pc] + (pc === 0 ? String(T.octaveOf(m)) : ''));
        var idx = whites.filter(function (x) { return x < m; }).length;
        var style = black ? { left: (idx * ww - ww * bw / 2) + '%', width: (ww * bw) + '%' } : { left: (idx * ww) + '%', width: ww + '%' };
        var b = h('button', {
          class: 'key ' + (black ? 'black' : 'white'), type: 'button', style: style,
          'data-midi': m, 'aria-label': T.keyLabel(pc) + ' ' + T.octaveOf(m)
        }, label);
        b.addEventListener('pointerdown', function (e) {
          if (e.button !== undefined && e.button > 0) return;
          e.preventDefault();
          self.press(m, 'pointer');
          b.classList.add('down');
          self.sliding[e.pointerId] = m;
        });
        var up = function () { b.classList.remove('down'); };
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
        b.addEventListener('click', function (e) { if (e.detail === 0) self.press(m, 'keyboard'); }); // Enter/Space
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
        self.keys[m] = b; self.el.appendChild(b);
      })(midi);
    }
    this.applyMarks();
  };
  /** Sliding a finger or a held mouse across the keys plays each key it reaches. */
  Keyboard.prototype._bindGlide = function () {
    var self = this;
    var end = function (e) { delete self.sliding[e.pointerId]; };
    this.el.addEventListener('pointermove', function (e) {
      if (!(e.pointerId in self.sliding) || self.mode === 'select') return;
      if (e.pointerType === 'mouse' && !(e.buttons & 1)) { delete self.sliding[e.pointerId]; return; }
      var under = doc.elementFromPoint(e.clientX, e.clientY);
      var key = under && under.closest ? under.closest('.key') : null;
      if (!key || !self.el.contains(key)) return;
      var m = Number(key.getAttribute('data-midi'));
      if (m === self.sliding[e.pointerId]) return;
      var prev = self.keys[self.sliding[e.pointerId]];
      if (prev) prev.classList.remove('down');
      self.sliding[e.pointerId] = m;
      key.classList.add('down');
      self.press(m, 'slide');
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) { self.el.addEventListener(ev, function (e) {
      var k = self.keys[self.sliding[e.pointerId]]; if (k) k.classList.remove('down'); end(e);
    }); });
    this._glideUp = end;
    doc.addEventListener('pointerup', end);
  };
  Keyboard.prototype.setLabels = function (on) { this.labels = on; this.el.classList.toggle('no-labels', !on); };
  Keyboard.prototype.setMode = function (mode) { this.mode = mode; if (mode !== 'select') this.setSelection([]); };
  Keyboard.prototype.press = function (m, source) {
    var b = this.keys[m];
    if (b && source !== 'pointer') { b.classList.add('down'); setTimeout(function () { b.classList.remove('down'); }, 180); }
    if (this.opts.play) this.opts.play(m);
    if (this.mode === 'select') {
      var i = this.selection.indexOf(m);
      if (i >= 0) this.selection.splice(i, 1);
      else {
        if (this.selection.length >= this.maxSelect) {
          if (this.opts.onFull) this.opts.onFull(m);
          this.selection.shift();
        }
        this.selection.push(m);
      }
      this.applyMarks();
      if (this.opts.onSelect) this.opts.onSelect(this.selection.slice().sort(function (a, c) { return a - c; }), m);
    }
    if (this.opts.onPress) this.opts.onPress(m, source);
  };
  Keyboard.prototype.setSelection = function (list) { this.selection = list.slice(); this.applyMarks(); };
  Keyboard.prototype.getSelection = function () { return this.selection.slice().sort(function (a, b) { return a - b; }); };
  /** marks: {midi: 'root' | 'good' | 'oops' | 'hint'} */
  Keyboard.prototype.setMarks = function (marks) { this.marks = marks || {}; this.applyMarks(); };
  Keyboard.prototype.applyMarks = function () {
    var self = this;
    Object.keys(this.keys).forEach(function (k) {
      var m = Number(k); var b = self.keys[k];
      var sel = self.selection.indexOf(m) >= 0;
      b.classList.toggle('sel', sel);
      if (self.mode === 'select') b.setAttribute('aria-pressed', sel ? 'true' : 'false'); else b.removeAttribute('aria-pressed');
      ['root', 'good', 'oops', 'hint'].forEach(function (c) { b.classList.toggle('mark-' + c, self.marks[m] === c); });
      if (self.marks[m] === 'hint') b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
  };
  /** badges: {midi: text} — small counters drawn on keys (used for half-step counting). */
  Keyboard.prototype.setBadges = function (badges) {
    var self = this; this.badges = badges || {};
    Object.keys(this.keys).forEach(function (k) {
      var b = self.keys[k]; var old = b.querySelector('.key-badge');
      if (old) b.removeChild(old);
      var v = self.badges[k];
      if (v !== undefined && v !== null) b.appendChild(h('span', { class: 'key-badge', 'aria-hidden': 'true' }, String(v)));
    });
  };
  Keyboard.prototype.flash = function (m, cls) {
    var b = this.keys[m]; if (!b) return;
    b.classList.remove('flash-' + cls); void b.offsetWidth; b.classList.add('flash-' + cls);
    setTimeout(function () { b.classList.remove('flash-' + cls); }, 700);
  };
  Keyboard.prototype.destroy = function () {
    var self = this; keyboards = keyboards.filter(function (k) { return k !== self; });
    if (this._glideUp) { doc.removeEventListener('pointerup', this._glideUp); this._glideUp = null; }
  };

  /** Responsive keyboard range: narrower on phones in portrait. */
  function keyboardRange() {
    var w = root.innerWidth || 1024;
    if (w < 520) return [60, 76];   // C4–E5, 10 white keys (phone portrait)
    if (w < 900) return [60, 83];   // C4–B5, 14 white keys
    return [60, 84];                // C4–C6, 15 white keys
  }

  // ---------------------------------------------------------------- MeasureBuilder
  /** opts: meter, measures, allowMeter, onChange(state), onMessage(text, mood), onOverflow() */
  function MeasureBuilder(opts) {
    this.opts = opts;
    this.meter = opts.meter || '4/4';
    this.measures = []; for (var i = 0; i < (opts.measures || 1); i++) this.measures.push([]);
    this.active = 0;
    this.el = h('div', { class: 'builder' });
    this.render();
  }
  MeasureBuilder.prototype.state = function () { return { meter: this.meter, measures: this.measures.map(function (m) { return m.slice(); }) }; };
  MeasureBuilder.prototype.render = function () {
    var self = this, back = null, at = root.document.activeElement;
    // The controls are rebuilt: the keyboard goes back to the one it was on (a removed note's measure).
    if (at && this.el.contains(at)) back = at.getAttribute('data-dur') ? '[data-dur="' + at.getAttribute('data-dur') + '"]' : at.getAttribute('data-meter') ? '[data-meter="' + at.getAttribute('data-meter') + '"]' : at.classList.contains('block') ? '.beaker.active .beaker-head' : null;
    clear(this.el);
    var top = h('div', { class: 'builder-top' });
    if (this.opts.allowMeter) {
      var seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Time signature' });
      Object.keys(T.METERS).forEach(function (m) {
        seg.appendChild(h('button', {
          type: 'button', role: 'radio', class: 'seg' + (m === self.meter ? ' on' : ''), 'aria-checked': m === self.meter ? 'true' : 'false',
          'data-meter': m, onclick: function () { self.setMeter(m); }
        }, h('span', { class: 'ts' }, h('b', {}, m.split('/')[0]), h('b', {}, m.split('/')[1]))));
      });
      top.appendChild(h('div', { class: 'ts-pick' }, h('span', { class: 'mini-label' }, 'Time signature'), seg));
    } else {
      top.appendChild(h('div', { class: 'ts-pick' }, h('span', { class: 'mini-label' }, 'Time signature'),
        h('span', { class: 'ts ts-static', 'aria-label': this.meter + ' time' }, h('b', {}, this.meter.split('/')[0]), h('b', {}, this.meter.split('/')[1]))));
    }
    top.appendChild(h('p', { class: 'ts-feel' }, this.meter + ' feels like ' + T.METERS[this.meter].feel + '.'));
    this.el.appendChild(top);

    var pal = h('div', { class: 'palette', role: 'group', 'aria-label': 'Notes and rests' });
    T.DURATION_ORDER.forEach(function (id) {
      var d = T.DURATIONS[id];
      pal.appendChild(h('button', {
        type: 'button', class: 'pal-btn' + (d.rest ? ' rest' : ''), 'data-dur': id,
        'aria-label': 'Add ' + d.name + ', ' + T.beatsWord(d.beats), onclick: function () { self.add(id); }
      }, h('span', { class: 'pal-icon', html: art.noteIcon(id) }), h('span', { class: 'pal-name' }, d.short), h('span', { class: 'pal-beats' }, T.formatBeats(d.beats))));
    });
    this.el.appendChild(pal);

    var row = h('div', { class: 'measures' });
    this.blockEls = [];
    this.measures.forEach(function (items, mi) {
      var st = T.measureStatus(items, self.meter);
      var track = h('div', { class: 'track' });
      var span = Math.max(st.capacity, st.total);
      track.style.setProperty('--span', span);
      var blocks = [];
      items.forEach(function (id, ii) {
        var d = T.DURATIONS[id];
        var b = h('button', {
          type: 'button', class: 'block' + (d.rest ? ' rest' : '') + ' dur-' + id, style: { flexGrow: d.beats },
          'aria-label': d.name + ', ' + T.beatsWord(d.beats) + '. Tap to remove.',
          onclick: function (e) { e.stopPropagation(); self.remove(mi, ii); }
        }, h('span', { class: 'blk-icon', html: art.noteIcon(id) }), h('span', { class: 'blk-beats' }, T.formatBeats(d.beats)));
        blocks.push(b); track.appendChild(b);
      });
      if (st.remaining > 0) track.appendChild(h('span', { class: 'gap', style: { flexGrow: st.remaining }, 'aria-hidden': 'true' }));
      for (var bt = 1; bt < span; bt++) track.appendChild(h('span', { class: 'beat-tick', style: { left: (bt / span * 100) + '%' }, 'aria-hidden': 'true' }));
      if (st.total > st.capacity) track.appendChild(h('span', { class: 'fill-line', style: { left: (st.capacity / span * 100) + '%' }, 'aria-hidden': 'true' }));
      self.blockEls.push(blocks);
      var pct = Math.min(100, st.total / st.capacity * 100);
      var beaker = h('div', {
        class: 'beaker state-' + st.state + (mi === self.active ? ' active' : ''), 'data-measure': mi,
        onclick: function (e) {
          var fromHead = !!(e && e.target && e.target.closest && e.target.closest('.beaker-head'));
          self.active = mi; self.render();
          if (fromHead) { var hb = self.el.querySelectorAll('.beaker-head')[mi]; if (hb) hb.focus(); } // keep keyboard focus
        }
      },
        // A real button, so keyboard and screen-reader users can pick the measure to fill.
        // Its click bubbles to the beaker, which makes this measure the active one.
        h('button', { type: 'button', class: 'beaker-head', 'aria-pressed': mi === self.active ? 'true' : 'false',
          'aria-label': 'Measure ' + (mi + 1) + (mi === self.active ? ' (active)' : '') + ', ' + T.formatBeats(st.total) + ' of ' + st.capacity + ' beats' },
          h('span', { class: 'beaker-title' }, 'Measure ' + (mi + 1)),
          h('span', { class: 'beaker-count' }, T.formatBeats(st.total) + ' / ' + st.capacity + ' beats')),
        track,
        h('div', { class: 'gauge', 'aria-hidden': 'true' }, h('div', { class: 'gauge-fill', style: { width: pct + '%' } })),
        h('span', { class: 'sr-only' }, st.state === 'full' ? 'Full.' : st.state === 'over' ? 'Overflowing.' : T.beatsWord(st.remaining) + ' left.'));
      row.appendChild(beaker);
    });
    this.el.appendChild(row);
    if (back) { var to = this.el.querySelector(back); if (to) to.focus({ preventScroll: true }); }
  };
  MeasureBuilder.prototype.add = function (id) {
    var d = T.DURATIONS[id];
    var m = this.measures[this.active];
    var st = T.measureStatus(m, this.meter);
    if (st.total + d.beats > st.capacity + 1e-9) {
      // Try the next measure with room before refusing.
      for (var i = 0; i < this.measures.length; i++) {
        var s2 = T.measureStatus(this.measures[i], this.meter);
        if (s2.total + d.beats <= s2.capacity + 1e-9) { this.active = i; return this.add(id); }
      }
      var left = Math.max(0, st.remaining);
      var msg = left > 0
        ? 'That will not fit: ' + d.name.toLowerCase() + ' needs ' + T.beatsWord(d.beats) + ', and measure ' + (this.active + 1) + ' has only ' + T.beatsWord(left) + ' left.'
        : 'Measure ' + (this.active + 1) + ' is already full. Tap a block to take it out, or tap another measure.';
      if (this.opts.onMessage) this.opts.onMessage(msg, 'think');
      var beakers = this.el.querySelectorAll('.beaker');
      var bk = beakers[this.active];
      if (bk && !reducedMotion()) { bk.classList.remove('shake'); void bk.offsetWidth; bk.classList.add('shake'); }
      return false;
    }
    m.push(id);
    var after = T.measureStatus(m, this.meter);
    if (after.state === 'full') {
      for (var j = this.active + 1; j < this.measures.length; j++) {
        if (T.measureStatus(this.measures[j], this.meter).state === 'under') { this.active = j; break; }
      }
    }
    this.render();
    if (this.opts.onChange) this.opts.onChange(this.state(), { added: id });
    return true;
  };
  MeasureBuilder.prototype.remove = function (mi, ii) {
    this.measures[mi].splice(ii, 1);
    this.active = mi;
    this.render();
    if (this.opts.onChange) this.opts.onChange(this.state(), { removed: true });
  };
  MeasureBuilder.prototype.clear = function () {
    this.measures = this.measures.map(function () { return []; }); this.active = 0; this.render();
    if (this.opts.onChange) this.opts.onChange(this.state(), { cleared: true });
  };
  MeasureBuilder.prototype.setMeter = function (meter) {
    if (meter === this.meter) return;
    this.meter = meter; this.render();
    var self = this;
    var over = this.measures.some(function (m) { return T.measureStatus(m, self.meter).state === 'over'; });
    if (over && this.opts.onOverflow) this.opts.onOverflow();
    if (this.opts.onChange) this.opts.onChange(this.state(), { meter: meter });
  };
  MeasureBuilder.prototype.highlight = function (mi, ii) {
    this.blockEls.forEach(function (blocks, m) { blocks.forEach(function (b, i) { b.classList.toggle('playing', m === mi && i === ii); }); });
  };

  root.TL = root.TL || {};
  root.TL.ui = { h: h, clear: clear, announce: announce, toast: toast, modal: modal, modalOpen: modalOpen, closeAllModals: closeAllModals, confetti: confetti, reducedMotion: reducedMotion, Guide: Guide };
  root.TL.widgets = { BeatGrid: BeatGrid, Keyboard: Keyboard, MeasureBuilder: MeasureBuilder, keyboardRange: keyboardRange, KEYMAP: KEYMAP };
})(typeof self !== 'undefined' ? self : this);
