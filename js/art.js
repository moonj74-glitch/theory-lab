/* Theory Lab — original SVG artwork: characters, station scenes, note symbols,
 * staff notation and the visual-learning diagrams used by the Ear Lab. */
(function (root) {
  'use strict';
  var T = root.TL.theory;
  var INK = '#2b2559';
  var uid = 0;
  function nextId(p) { uid += 1; return p + uid; }
  function svg(viewBox, inner, cls, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + viewBox + '" class="' + (cls || '') + '"' +
      (label ? ' role="img" aria-label="' + label + '"' : ' aria-hidden="true" focusable="false"') + '>' + inner + '</svg>';
  }

  // ------------------------------------------------------------- soft cartoon lighting
  /** Radial gradient lit from the upper left: highlight, base colour, shaded edge. */
  function soft(id, light, base, dark) {
    return '<radialGradient id="' + id + '" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="' + light + '"/><stop offset=".55" stop-color="' + base + '"/><stop offset="1" stop-color="' + dark + '"/></radialGradient>';
  }
  function vgrad(id, top, bottom) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + bottom + '"/></linearGradient>';
  }
  function gloss(cx, cy, rx, ry, rot) {
    return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + (rot || -30) + ' ' + cx + ' ' + cy + ')" fill="#fff" opacity=".38"/>';
  }
  /** Wraps a character so the idle bob and mood reactions can animate it; the shadow stays put. */
  function rig(name, shadow, defs, body) {
    return '<g class="char-' + name + '"><defs>' + defs + '</defs>' + '<g class="shadow">' + shadow + '</g><g class="react"><g class="bob">' + body + '</g></g></g>';
  }

  // ------------------------------------------------------------- faces
  function eyes(lx, rx, y, mood, r) {
    r = r || 8;
    if (mood === 'cheer') {
      return '<path d="M' + (lx - r) + ' ' + (y + 2) + ' Q' + lx + ' ' + (y - r) + ' ' + (lx + r) + ' ' + (y + 2) + '" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        '<path d="M' + (rx - r) + ' ' + (y + 2) + ' Q' + rx + ' ' + (y - r) + ' ' + (rx + r) + ' ' + (y + 2) + '" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
    }
    var py = mood === 'think' ? y - 3 : y + 1; var px = mood === 'think' ? 2 : 0;
    var out = '<g class="eyes">';
    [lx, rx].forEach(function (x) {
      out += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + r + '" ry="' + (r + 1) + '" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/>' +
        '<circle class="pupil" cx="' + (x + px) + '" cy="' + py + '" r="' + (r * 0.5) + '" fill="' + INK + '"/>' +
        '<circle cx="' + (x + px + r * 0.2) + '" cy="' + (py - r * 0.25) + '" r="' + (r * 0.17) + '" fill="#fff"/>';
    });
    return out + '</g>';
  }
  function mouth(cx, y, mood, w) {
    w = w || 10;
    if (mood === 'excited' || mood === 'cheer') {
      return '<path d="M' + (cx - w - 2) + ' ' + (y - 2) + ' Q' + cx + ' ' + (y + w + 6) + ' ' + (cx + w + 2) + ' ' + (y - 2) + ' Z" fill="' + INK + '"/>' +
        '<path d="M' + (cx - 5) + ' ' + (y + w - 1) + ' Q' + cx + ' ' + (y + w - 6) + ' ' + (cx + 5) + ' ' + (y + w - 1) + '" fill="#ff8fab"/>';
    }
    if (mood === 'think') return '<path d="M' + (cx - 6) + ' ' + (y + 2) + ' L' + (cx + 7) + ' ' + y + '" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>';
    if (mood === 'oops') return '<ellipse cx="' + cx + '" cy="' + (y + 2) + '" rx="4.5" ry="5.5" fill="' + INK + '"/>';
    return '<path d="M' + (cx - w) + ' ' + y + ' Q' + cx + ' ' + (y + w) + ' ' + (cx + w) + ' ' + y + '" stroke="' + INK + '" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
  }
  function cheeks(lx, rx, y) {
    return '<circle cx="' + lx + '" cy="' + y + '" r="5" fill="#ff8fab" opacity=".75"/><circle cx="' + rx + '" cy="' + y + '" r="5" fill="#ff8fab" opacity=".75"/>';
  }

  // ------------------------------------------------------------- characters (120 x 140)
  function fizz(mood) {
    var clip = nextId('fizzclip'); var g1 = nextId('fzg'); var g2 = nextId('fzl');
    return rig('fizz', '<ellipse cx="60" cy="134" rx="34" ry="5" fill="rgba(20,10,60,.22)"/>',
      soft(g1, '#ffffff', '#e3f4ff', '#b9d9f2') + vgrad(g2, '#5fe0d3', '#169e92'),
      '<g class="arm-l"><path d="M24 96 Q12 90 9 76" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="9" cy="73" r="6" fill="#ffd166" stroke="' + INK + '" stroke-width="3"/></g>' +
      '<g class="arm-r wave"><path d="M96 96 Q108 88 111 74" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="111" cy="71" r="6" fill="#ffd166" stroke="' + INK + '" stroke-width="3"/></g>' +
      '<path d="M47 16 h26 v34 h-26 z" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<circle cx="60" cy="90" r="42" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5"/>' +
      '<clipPath id="' + clip + '"><circle cx="60" cy="90" r="40"/></clipPath>' +
      '<g clip-path="url(#' + clip + ')"><path class="liquid" d="M8 102 Q 34 94 60 102 T 112 102 V 140 H 8 Z" fill="url(#' + g2 + ')"/>' +
      '<circle class="bub b1" cx="46" cy="118" r="4" fill="#c4f5ee"/><circle class="bub b2" cx="70" cy="122" r="3" fill="#c4f5ee"/><circle class="bub b3" cx="58" cy="126" r="2.5" fill="#c4f5ee"/></g>' +
      '<rect x="41" y="8" width="38" height="11" rx="5.5" fill="#e8f7ff" stroke="' + INK + '" stroke-width="3.5"/>' +
      '<path d="M30 74 Q33 62 44 56" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".9"/>' +
      eyes(47, 73, 76, mood, 8) + cheeks(36, 84, 90) + mouth(60, 89, mood, 9));
  }
  function tock(mood) {
    var g1 = nextId('tkg'); var g2 = nextId('tkf');
    return rig('tock', '<ellipse cx="60" cy="136" rx="38" ry="4.5" fill="rgba(20,10,60,.22)"/>',
      soft(g1, '#ffc0a8', '#ff7a59', '#d9583b') + soft(g2, '#ffffff', '#fff3e6', '#f2dcc6'),
      '<g class="arm-l"><path d="M36 100 Q22 98 16 86" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M16 86 L4 66" stroke="#c98b4a" stroke-width="4" stroke-linecap="round"/></g>' +
      '<g class="arm-r"><path d="M84 100 Q98 98 104 86" stroke="' + INK + '" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M104 86 L116 66" stroke="#c98b4a" stroke-width="4" stroke-linecap="round"/></g>' +
      '<path d="M28 126 L46 24 Q48 16 56 16 H64 Q72 16 74 24 L92 126 Z" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5" stroke-linejoin="round"/>' + gloss(45, 46, 4, 14, 12) +
      '<g class="pendulum"><path d="M60 112 L60 30" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/><rect x="52" y="42" width="16" height="10" rx="3" fill="#ffd166" stroke="' + INK + '" stroke-width="3"/></g>' +
      '<rect x="38" y="66" width="44" height="36" rx="12" fill="url(#' + g2 + ')" stroke="' + INK + '" stroke-width="3"/>' +
      eyes(51, 69, 80, mood, 5.5) + mouth(60, 91, mood, 6) +
      '<rect x="20" y="122" width="80" height="12" rx="5" fill="#d9583b" stroke="' + INK + '" stroke-width="3.5"/>' +
      '<circle class="beat-light" cx="60" cy="10" r="5" fill="#ffd166" stroke="' + INK + '" stroke-width="2.5"/>');
  }
  function octavia(mood) {
    var t = '';
    var legs = [
      'M34 86 Q20 104 28 120 Q32 128 22 132', 'M46 94 Q40 112 46 126 Q50 134 42 136',
      'M58 96 Q58 116 62 128 Q64 136 56 138', 'M70 96 Q74 114 70 126 Q68 134 76 136',
      'M82 92 Q92 108 88 122 Q86 130 96 132', 'M90 84 Q106 96 104 112 Q104 122 114 122'
    ];
    var g1 = nextId('ocg'); var g2 = nextId('ocl');
    legs.forEach(function (d, i) { t += '<path class="leg l' + i + '" d="' + d + '" stroke="url(#' + g2 + ')" stroke-width="10" fill="none" stroke-linecap="round"/>'; });
    return rig('octavia', '<ellipse cx="62" cy="136" rx="40" ry="4.5" fill="rgba(20,10,60,.22)"/>',
      soft(g1, '#d2b8ff', '#9b6dff', '#7246e0') + '<linearGradient id="' + g2 + '" gradientUnits="userSpaceOnUse" x1="0" y1="84" x2="0" y2="138"><stop offset="0" stop-color="#9b6dff"/><stop offset="1" stop-color="#6d3fdc"/></linearGradient>',
      t +
      '<ellipse cx="60" cy="56" rx="40" ry="42" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5"/>' + gloss(40, 30, 10, 6, -35) +
      '<circle cx="38" cy="34" r="4" fill="#b996ff"/><circle cx="80" cy="30" r="5" fill="#b996ff"/><circle cx="70" cy="22" r="3" fill="#b996ff"/>' +
      '<path d="M20 56 Q22 6 60 8 Q98 6 100 56" stroke="' + INK + '" stroke-width="5" fill="none"/>' +
      '<rect x="12" y="48" width="14" height="24" rx="6" fill="#2ec4b6" stroke="' + INK + '" stroke-width="3"/>' +
      '<rect x="94" y="48" width="14" height="24" rx="6" fill="#2ec4b6" stroke="' + INK + '" stroke-width="3"/>' +
      eyes(47, 73, 60, mood, 9) + cheeks(36, 84, 76) + mouth(60, 76, mood, 8));
  }
  function echo(mood) {
    var g1 = nextId('ecg'); var g2 = nextId('ecw');
    return rig('echo', '<ellipse cx="60" cy="134" rx="30" ry="4.5" fill="rgba(20,10,60,.22)"/>',
      soft(g1, '#a99ef7', '#6c5ce7', '#4b3cbf') + soft(g2, '#7d6fe0', '#5b4bb7', '#3f3192'),
      '<g class="waves"><path d="M18 26 Q10 36 18 46" stroke="#ffd166" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M10 20 Q-2 36 10 52" stroke="#ffd166" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>' +
      '<path d="M102 26 Q110 36 102 46" stroke="#ffd166" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M110 20 Q122 36 110 52" stroke="#ffd166" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/></g>' +
      '<g class="wing-l"><path d="M40 78 Q14 58 2 86 Q12 84 16 96 Q22 88 28 100 Q32 92 42 98 Z" fill="url(#' + g2 + ')" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>' +
      '<g class="wing-r"><path d="M80 78 Q106 58 118 86 Q108 84 104 96 Q98 88 92 100 Q88 92 78 98 Z" fill="url(#' + g2 + ')" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>' +
      '<path d="M40 64 L32 18 L58 50 Z" fill="#6c5ce7" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M40 56 L36 30 L51 49 Z" fill="#ff9ec4"/>' +
      '<path d="M80 64 L88 18 L62 50 Z" fill="#6c5ce7" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/><path d="M80 56 L84 30 L69 49 Z" fill="#ff9ec4"/>' +
      '<ellipse cx="60" cy="84" rx="27" ry="32" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5"/>' + gloss(47, 66, 6, 4, -30) +
      '<ellipse cx="60" cy="100" rx="14" ry="12" fill="#8f83f0"/>' +
      eyes(50, 70, 76, mood, 7.5) + mouth(60, 90, mood, 7) +
      '<path d="M54 92 l2 4 l2 -4 z M62 92 l2 4 l2 -4 z" fill="#fff"/>' +
      '<path d="M52 115 v8 M68 115 v8" stroke="' + INK + '" stroke-width="3.5" stroke-linecap="round"/>');
  }
  function wren(mood) {
    var g1 = nextId('wrg'); var g2 = nextId('wrw');
    var open = mood === 'excited' || mood === 'cheer';
    var beak = open
      ? '<path d="M52 85 L68 85 L60 91 Z" fill="#ff9a5c" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/><path d="M54 92 L66 92 L60 100 Z" fill="#e8673f" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'
      : mood === 'think' ? '<path d="M54 86 L68 84 L61 94 Z" fill="#ff9a5c" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>'
        : '<path d="M53 85 L67 85 L60 95 Z" fill="#ff9a5c" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"/>';
    return rig('wren', '<ellipse cx="60" cy="136" rx="32" ry="4.5" fill="rgba(20,10,60,.22)"/>',
      soft(g1, '#fff0c2', '#ffc94d', '#e39a1c') + soft(g2, '#ffbf5e', '#f29a2e', '#d1781a'),
      '<path d="M22 96 Q4 88 6 66 Q16 80 28 84 Z" fill="url(#' + g2 + ')" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M50 128 v8 M46 136 h8 M70 128 v8 M66 136 h8" stroke="#e8673f" stroke-width="3.5" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="86" rx="40" ry="42" fill="url(#' + g1 + ')" stroke="' + INK + '" stroke-width="3.5"/>' + gloss(42, 60, 9, 6, -35) +
      '<ellipse cx="60" cy="106" rx="24" ry="18" fill="#fff4d6" opacity=".9"/>' +
      '<g class="wing-r"><path d="M92 82 Q112 92 104 116 Q92 112 86 98 Z" fill="url(#' + g2 + ')" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>' +
      '<g class="crest"><ellipse cx="56" cy="44" rx="6" ry="4.6" transform="rotate(-20 56 44)" fill="' + INK + '"/><path d="M61 43 V24 q8 4 10 12 q-4 -5 -10 -5" stroke="' + INK + '" stroke-width="3" fill="' + INK + '" stroke-linejoin="round"/></g>' +
      eyes(47, 73, 72, mood, 8) + cheeks(35, 85, 90) + beak);
  }
  var CHARS = { fizz: fizz, tock: tock, octavia: octavia, echo: echo, wren: wren };
  function character(name, mood, label) {
    var fn = CHARS[name] || fizz;
    return svg('0 0 120 140', fn(mood || 'happy'), 'char char-' + name + ' mood-' + (mood || 'happy'), label);
  }

  // ------------------------------------------------------------- station scenes (240 x 150)
  function place(name, mood, x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' + CHARS[name](mood) + '</g>';
  }
  function notesFloat() {
    return '<g class="float-notes" fill="#fff" opacity=".85">' +
      '<g class="fn1"><ellipse cx="30" cy="40" rx="6" ry="4.5" transform="rotate(-20 30 40)"/><rect x="35" y="16" width="2.6" height="24"/></g>' +
      '<g class="fn2"><ellipse cx="206" cy="30" rx="5" ry="4" transform="rotate(-20 206 30)"/><rect x="210" y="10" width="2.4" height="20"/><path d="M210 10 q8 6 10 14 q-4-6-10-7z"/></g>' +
      '</g>';
  }
  function station(kind) {
    var inner = '';
    if (kind === 'rhythm') {
      inner = '<rect x="0" y="118" width="240" height="32" fill="rgba(255,255,255,.18)"/>' +
        '<defs><linearGradient id="drumG" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#e07a2c"/><stop offset=".35" stop-color="#ffb36b"/><stop offset="1" stop-color="#e2832f"/></linearGradient></defs>' +
        '<g transform="translate(34 58)"><ellipse cx="44" cy="62" rx="44" ry="12" fill="#d9583b" stroke="' + INK + '" stroke-width="3"/>' +
        '<rect x="0" y="12" width="88" height="50" fill="url(#drumG)" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M0 22 L22 52 L44 22 L66 52 L88 22" stroke="#fff3e6" stroke-width="4" fill="none"/>' +
        '<ellipse cx="44" cy="12" rx="44" ry="12" fill="#fff3e6" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M30 6 L64 -30 M58 8 L96 -20" stroke="#c98b4a" stroke-width="5" stroke-linecap="round"/></g>' +
        place('tock', 'excited', 140, 8, 0.95) + notesFloat();
    } else if (kind === 'chord') {
      var keys = '';
      for (var i = 0; i < 10; i++) keys += '<rect x="' + (20 + i * 20) + '" y="112" width="20" height="34" rx="3" fill="#fff" stroke="' + INK + '" stroke-width="2.5"/>';
      [0, 1, 3, 4, 5, 7, 8].forEach(function (i) { keys += '<rect x="' + (33 + i * 20) + '" y="112" width="13" height="21" rx="2" fill="' + INK + '"/>'; });
      inner = keys + place('octavia', 'happy', 64, -6, 0.9) + notesFloat();
    } else if (kind === 'ear') {
      inner = '<defs><radialGradient id="spkG" cx="30%" cy="25%" r="90%"><stop offset="0" stop-color="#ffe9a8"/><stop offset=".6" stop-color="#ffd166"/><stop offset="1" stop-color="#e9a92a"/></radialGradient></defs>' +
        '<g transform="translate(152 26)"><rect x="0" y="0" width="68" height="104" rx="12" fill="url(#spkG)" stroke="' + INK + '" stroke-width="3"/>' +
        '<circle cx="34" cy="28" r="13" fill="' + INK + '"/><circle cx="34" cy="28" r="5.5" fill="#8f83f0"/>' +
        '<circle cx="34" cy="70" r="22" fill="' + INK + '"/><circle cx="34" cy="70" r="9" fill="#8f83f0"/>' +
        '<g class="spk-waves" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"><path d="M-8 56 Q-16 70 -8 84"/><path d="M-18 48 Q-30 70 -18 92" opacity=".7"/></g></g>' +
        place('echo', 'excited', 24, 6, 0.92) + notesFloat();
    } else if (kind === 'melody') {
      var lines = '';
      for (var l = 0; l < 5; l++) lines += '<path d="M8 ' + (66 + l * 11) + ' Q120 ' + (54 + l * 11) + ' 232 ' + (66 + l * 11) + '" stroke="#fff" stroke-width="2.5" fill="none" opacity=".85"/>';
      var heads = [[34, 104], [58, 93], [82, 82], [106, 88]].map(function (p) {
        return '<ellipse cx="' + p[0] + '" cy="' + p[1] + '" rx="8" ry="6" transform="rotate(-20 ' + p[0] + ' ' + p[1] + ')" fill="' + INK + '"/><rect x="' + (p[0] + 6) + '" y="' + (p[1] - 30) + '" width="3" height="30" fill="' + INK + '"/>';
      }).join('');
      inner = lines + heads + place('wren', 'excited', 128, 0, 0.92) + notesFloat();
    } else {
      inner = '<g transform="translate(120 60)"><path d="M-18 -40 h36 v26 l30 48 q6 14 -10 14 h-76 q-16 0 -10 -14 l30 -48 z" fill="#e8f7ff" stroke="' + INK + '" stroke-width="3"/>' +
        '<path d="M-37 22 q37 -12 74 0 l8 12 q6 14 -10 14 h-70 q-16 0 -10 -14 z" fill="#ffd166"/>' +
        '<circle class="bub b1" cx="-6" cy="30" r="4" fill="#fff"/><circle class="bub b2" cx="10" cy="36" r="3" fill="#fff"/></g>' +
        place('fizz', 'cheer', 6, 22, 0.8) + notesFloat() +
        '<g fill="#fff"><ellipse cx="170" cy="46" rx="6" ry="4.5" transform="rotate(-20 170 46)"/><rect x="175" y="22" width="2.6" height="24"/></g>';
    }
    return svg('0 0 240 150', inner, 'station-art station-' + kind);
  }

  // ------------------------------------------------------------- note symbols (28 x 44)
  function noteIcon(id) {
    var head = function (filled) {
      return filled
        ? '<ellipse cx="12" cy="34" rx="6.6" ry="4.8" transform="rotate(-22 12 34)" fill="currentColor"/>'
        : '<ellipse cx="12" cy="34" rx="6.4" ry="4.6" transform="rotate(-22 12 34)" fill="none" stroke="currentColor" stroke-width="2.4"/>';
    };
    var stem = '<path d="M18.1 32.5 V6" stroke="currentColor" stroke-width="2.3"/>';
    var inner = '';
    switch (id) {
      case 'whole': inner = '<ellipse cx="14" cy="30" rx="8" ry="5.4" fill="none" stroke="currentColor" stroke-width="3"/>'; break;
      case 'dottedHalf': inner = head(false) + stem + '<circle cx="24" cy="34" r="2.3" fill="currentColor"/>'; break;
      case 'half': inner = head(false) + stem; break;
      case 'quarter': inner = head(true) + stem; break;
      case 'eighth': inner = head(true) + stem + '<path d="M18.1 6 Q19.5 14 26 18 Q24 22 25 27 Q23 19 18.1 16 Z" fill="currentColor"/>'; break;
      case 'halfRest': inner = '<path d="M4 25 H24" stroke="currentColor" stroke-width="1.6"/><rect x="8" y="19" width="12" height="6" fill="currentColor"/>'; break;
      case 'quarterRest': inner = '<path d="M11 6 L18 14 Q14 18 14.5 21 L19.5 28 Q13.5 26 13 30.5 Q13 34 16.5 37.5 Q9 35.5 9.5 29.5 Q10 25 14.5 24.5 L8.5 17 Q12.5 13.5 12.5 10 Z" fill="currentColor"/>'; break;
      case 'eighthRest': inner = '<circle cx="11" cy="16" r="3.4" fill="currentColor"/><path d="M9.5 18 Q15 21 20.5 13 L13.5 37" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/>'; break;
      default: inner = '';
    }
    return svg('0 0 28 44', inner, 'note-icon');
  }

  // ------------------------------------------------------------- staff notation
  var CLEF = '<path d="M27 62 C19 62 18 51 26 50 C35 49 37 63 27 66 C16 69 12 56 19 47 C25 39 32 31 31 21 C30 12 22 14 23 25 L27 88 C27 95 18 95 19 88" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
  // Treble-clef staff steps (E4 = 0) for key-signature sharps (F C G D A E B) and flats (B E A D G C F).
  var SIG_STEPS = { sharp: [8, 5, 9, 6, 3, 7, 4], flat: [4, 7, 3, 6, 2, 5, 1] };
  var SIG_LETTERS = { sharp: 'FCGDAEB', flat: 'BEADGCF' };
  /** notes: [{midi, name (spelled, e.g. "F♯"), cls}] ; opts.sequence = spread horizontally in the given order;
   *  opts.keySig = {type: 'sharp'|'flat', count} draws a key signature and hides the accidentals it covers;
   *  opts.slots = total sequence positions (unfilled ones stay empty). */
  function staff(notes, opts) {
    opts = opts || {};
    var W = opts.width || 240; var H = 120;
    var yOf = function (step) { return 82 - step * 5; };
    var out = '';
    for (var s = 0; s <= 8; s += 2) out += '<line x1="6" x2="' + (W - 6) + '" y1="' + yOf(s) + '" y2="' + yOf(s) + '" stroke="' + INK + '" stroke-width="1.4" opacity=".75"/>';
    out += CLEF;
    var sig = opts.keySig; var covered = '';
    var x0 = 70;
    if (sig && sig.count) {
      for (var k = 0; k < sig.count; k++) {
        out += '<text x="' + (40 + k * 9) + '" y="' + (yOf(SIG_STEPS[sig.type][k]) + (sig.type === 'sharp' ? 5 : 3)) + '" font-size="17" font-weight="700" fill="' + INK + '" class="sig-acc">' + (sig.type === 'sharp' ? T.SHARP : T.FLAT) + '</text>';
      }
      covered = SIG_LETTERS[sig.type].slice(0, sig.count);
      x0 = 52 + sig.count * 9;
    }
    var placed = (notes || []).map(function (n) { return { n: n, step: T.staffStep(n.midi, n.name) }; });
    if (!opts.sequence) placed.sort(function (a, b) { return a.step - b.step; });
    var lastStep = null; var flip = false;
    placed.forEach(function (p, i) {
      var x;
      if (opts.sequence) x = x0 + 10 + i * ((W - x0 - 20) / Math.max(1, opts.slots || placed.length));
      else {
        flip = (lastStep !== null && p.step - lastStep === 1) ? !flip : false;
        x = (opts.x || 130) + (flip ? 13 : 0);
        lastStep = p.step;
      }
      var y = yOf(p.step);
      // ledger lines below (C4 and lower) and above (A5 and higher)
      for (var ls = -2; ls >= p.step; ls -= 2) out += '<line x1="' + (x - 11) + '" x2="' + (x + 11) + '" y1="' + yOf(ls) + '" y2="' + yOf(ls) + '" stroke="' + INK + '" stroke-width="1.6"/>';
      for (var us = 10; us <= p.step; us += 2) out += '<line x1="' + (x - 11) + '" x2="' + (x + 11) + '" y1="' + yOf(us) + '" y2="' + yOf(us) + '" stroke="' + INK + '" stroke-width="1.6"/>';
      var acc = p.n.name.slice(1);
      if (acc && covered.indexOf(p.n.name[0]) >= 0) acc = '';
      if (acc) out +='<text x="' + (x - 21) + '" y="' + (y + 5) + '" font-size="15" font-weight="700" fill="' + INK + '">' + acc + '</text>';
      out += '<ellipse class="staff-note ' + (p.n.cls || '') + '" cx="' + x + '" cy="' + y + '" rx="6.6" ry="4.9" transform="rotate(-20 ' + x + ' ' + y + ')"/>';
    });
    var label = 'Staff showing ' + (placed.length ? placed.map(function (p) {
      // B♯ and C♭ belong to the octave of their letter, not of the key that sounds.
      var shift = (p.n.name.match(/[♯#]/g) || []).length - (p.n.name.slice(1).match(/[♭b]/g) || []).length;
      return p.n.name + T.octaveOf(p.n.midi - shift);
    }).join(', ') : 'no notes');
    if (sig && sig.count) label += ', key signature ' + sig.count + ' ' + sig.type + (sig.count > 1 ? 's' : '');
    return svg('0 0 ' + W + ' ' + H, out, 'staff', label);
  }

  // ------------------------------------------------------------- mini keyboard (non-interactive)
  /** marks: {midi: {cls, label}} */
  function miniKeys(start, end, marks, label) {
    marks = marks || {};
    var whites = []; var blacks = [];
    for (var m = start; m <= end; m++) (T.isBlack(m) ? blacks : whites).push(m);
    var w = 22; var W = whites.length * w; var out = '';
    whites.forEach(function (m, i) {
      var mk = marks[m];
      out += '<rect x="' + (i * w + 1) + '" y="2" width="' + (w - 2) + '" height="64" rx="3" class="mk-white ' + (mk ? mk.cls : '') + '"/>';
      if (mk && mk.label) out += '<text x="' + (i * w + w / 2) + '" y="58" text-anchor="middle" class="mk-label">' + mk.label + '</text>';
    });
    blacks.forEach(function (m) {
      var idx = whites.filter(function (x) { return x < m; }).length;
      var mk = marks[m];
      var x = idx * w - 7;
      out += '<rect x="' + x + '" y="2" width="14" height="40" rx="2" class="mk-black ' + (mk ? mk.cls : '') + '"/>';
      if (mk && mk.label) out += '<text x="' + (x + 7) + '" y="36" text-anchor="middle" class="mk-label mk-label-b">' + mk.label + '</text>';
    });
    return svg('0 0 ' + W + ' 70', out, 'mini-keys', label);
  }

  // ------------------------------------------------------------- pitch ladder (Ear Lab, E1)
  function pitchLadder(first, second, revealed) {
    var lo = Math.min(first, second) - 3; var hi = Math.max(first, second) + 3;
    var H = 170; var W = 200; var top = 14; var bottom = H - 16;
    var y = function (m) { return bottom - (m - lo) / (hi - lo) * (bottom - top); };
    var out = '';
    for (var m = lo; m <= hi; m++) {
      out += '<line x1="40" x2="160" y1="' + y(m) + '" y2="' + y(m) + '" stroke="#c9c2f2" stroke-width="' + (T.isBlack(m) ? 1 : 2) + '"/>';
    }
    out += '<text x="8" y="22" class="lad-text">high</text><text x="8" y="' + (H - 8) + '" class="lad-text">low</text>';
    var y1 = y(first); var y2 = y(second);
    out += '<path d="M78 ' + y1 + ' L122 ' + y2 + '" stroke="#8a5cf6" stroke-width="3" stroke-dasharray="5 4"/>';
    out += '<circle cx="70" cy="' + y1 + '" r="13" class="lad-dot d1"/><text x="70" y="' + (y1 + 5) + '" text-anchor="middle" class="lad-num">1</text>';
    out += '<circle cx="130" cy="' + y2 + '" r="13" class="lad-dot d2"/><text x="130" y="' + (y2 + 5) + '" text-anchor="middle" class="lad-num">2</text>';
    if (revealed) {
      out += '<text x="100" y="' + (H - 2) + '" text-anchor="middle" class="lad-text">' + T.noteName(first) + ' → ' + T.noteName(second) + '</text>';
    }
    var desc = second === first ? 'same height' : (second > first ? 'second note is higher' : 'second note is lower');
    return svg('0 0 ' + W + ' ' + H, out, 'pitch-ladder', 'Pitch ladder: ' + desc + ' by ' + Math.abs(second - first) + ' half steps');
  }

  // ------------------------------------------------------------- melody contour (Ear Lab, E4)
  function contour(a, b, revealIndex) {
    var all = a.concat(b); var lo = Math.min.apply(null, all) - 2; var hi = Math.max.apply(null, all) + 2;
    var W = 300; var H = 150; var rowH = 62;
    var out = '';
    [a, b].forEach(function (mel, r) {
      var oy = 10 + r * (rowH + 12);
      out += '<rect x="2" y="' + oy + '" width="' + (W - 4) + '" height="' + rowH + '" rx="10" class="ct-bg"/>';
      out += '<text x="12" y="' + (oy + 18) + '" class="ct-label">' + (r === 0 ? 'First' : 'Second') + '</text>';
      var pts = mel.map(function (m, i) { return [80 + i * 56, oy + rowH - 8 - (m - lo) / (hi - lo) * (rowH - 16)]; });
      out += '<polyline points="' + pts.map(function (p) { return p.join(','); }).join(' ') + '" class="ct-line"/>';
      pts.forEach(function (p, i) {
        var hit = revealIndex === i && r === 1;
        out += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (hit ? 11 : 8) + '" class="ct-dot' + (hit ? ' hit' : '') + '"/>' +
          '<text x="' + p[0] + '" y="' + (p[1] + 4) + '" text-anchor="middle" class="ct-num">' + (i + 1) + '</text>';
      });
    });
    return svg('0 0 ' + W + ' ' + H, out, 'contour', 'Melody shapes: first and second versions');
  }

  // ------------------------------------------------------------- hub backdrop (560 x 260)
  function flask(x, y, w, h, color, light, id) {
    return '<g transform="translate(' + x + ' ' + y + ')">' +
      '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + light + '"/><stop offset="1" stop-color="' + color + '"/></linearGradient></defs>' +
      '<path d="M' + (w * 0.38) + ' 0 h' + (w * 0.24) + ' v' + (h * 0.32) + ' l' + (w * 0.38) + ' ' + (h * 0.56) + ' q4 ' + (h * 0.12) + ' -10 ' + (h * 0.12) + ' h-' + (w - 20) + ' q-14 0 -10 -' + (h * 0.12) + ' l' + (w * 0.38) + ' -' + (h * 0.56) + ' z" fill="rgba(232,247,255,.9)" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M' + (w * 0.13) + ' ' + (h * 0.62) + ' h' + (w * 0.74) + ' l' + (w * 0.13) + ' ' + (h * 0.24) + ' q4 ' + (h * 0.14) + ' -10 ' + (h * 0.14) + ' h-' + (w - 20) + ' q-14 0 -10 -' + (h * 0.14) + ' z" fill="url(#' + id + ')"/>' +
      '<ellipse cx="' + (w * 0.36) + '" cy="' + (h * 0.55) + '" rx="3" ry="9" fill="#fff" opacity=".55"/></g>';
  }
  function hubScene() {
    var out = '<defs>' +
      '<radialGradient id="lampGlow" cx="50%" cy="20%" r="65%"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".55"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="shelfG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98252"/><stop offset="1" stop-color="#8a5a33"/></linearGradient>' +
      '<linearGradient id="winG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2f6e"/><stop offset="1" stop-color="#3f2c8f"/></linearGradient></defs>';
    out += '<ellipse cx="300" cy="150" rx="240" ry="124" fill="url(#lampGlow)"/>';
    // window with stars
    out += '<g transform="translate(408 34)"><rect width="118" height="96" rx="14" fill="url(#winG)" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M59 0 V96 M0 48 H118" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="24" cy="20" r="2" fill="#fff"/><circle cx="92" cy="30" r="2.5" fill="#fff"/><circle cx="40" cy="70" r="1.6" fill="#fff"/><circle cx="84" cy="74" r="2" fill="#fff"/>' +
      '<circle class="twinkle" cx="100" cy="14" r="2.2" fill="#ffd166"/><path d="M28 64 a10 10 0 1 0 10 -12 a8 8 0 1 1 -10 12z" fill="#ffe7a3"/></g>';
    // sheet-music poster
    out += '<g transform="translate(40 30) rotate(-3)"><rect width="104" height="80" rx="8" fill="#fffaf0" stroke="' + INK + '" stroke-width="3"/>' +
      '<g stroke="#b7aee6" stroke-width="1.6">' + [26, 34, 42, 50, 58].map(function (y) { return '<path d="M10 ' + y + ' H94"/>'; }).join('') + '</g>' +
      '<g fill="' + INK + '"><ellipse cx="34" cy="50" rx="5" ry="3.6" transform="rotate(-20 34 50)"/><rect x="38" y="28" width="2" height="22"/>' +
      '<ellipse cx="56" cy="42" rx="5" ry="3.6" transform="rotate(-20 56 42)"/><rect x="60" y="20" width="2" height="22"/>' +
      '<ellipse cx="78" cy="34" rx="5" ry="3.6" transform="rotate(-20 78 34)"/><rect x="82" y="14" width="2" height="20"/></g>' +
      '<rect x="38" y="0" width="28" height="8" rx="2" fill="#ffd166" stroke="' + INK + '" stroke-width="2" transform="translate(0 -4)"/></g>';
    // hanging lamp
    out += '<g class="lamp"><path d="M300 0 V44" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M270 70 Q272 44 300 44 Q328 44 330 70 Z" fill="#ff7a59" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<ellipse cx="300" cy="72" rx="12" ry="5" fill="#ffe7a3"/></g>';
    // shelf with flasks
    out += '<rect x="20" y="214" width="520" height="14" rx="5" fill="url(#shelfG)" stroke="' + INK + '" stroke-width="3"/>' +
      '<path d="M60 228 v18 M500 228 v18" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>';
    out += flask(56, 152, 54, 62, '#2ec4b6', '#9df0e6', 'hfA') + flask(132, 128, 70, 86, '#ff7a59', '#ffc0a8', 'hfB') +
      flask(222, 160, 46, 54, '#ffd166', '#fff0b8', 'hfC') + flask(370, 136, 64, 78, '#8a5cf6', '#d2b8ff', 'hfD') + flask(456, 158, 50, 56, '#ff8fab', '#ffd3df', 'hfE');
    // little floating notes rising from a flask
    out += '<g class="rise-notes" fill="#fffaf0" opacity=".9">' +
      '<g class="rn1"><ellipse cx="166" cy="110" rx="5" ry="3.8" transform="rotate(-20 166 110)"/><rect x="170" y="92" width="2" height="18"/></g>' +
      '<g class="rn2"><ellipse cx="402" cy="118" rx="4.5" ry="3.4" transform="rotate(-20 402 118)"/><rect x="405.5" y="101" width="2" height="17"/><path d="M407.5 101 q6 4 8 10 q-3 -4 -8 -5z"/></g></g>';
    return svg('0 0 560 260', out, 'hub-scene-art');
  }

  function logo() {
    return svg('0 0 64 64',
      '<path d="M24 6 h16 v18 l14 22 q5 10 -6 12 h-32 q-11 -2 -6 -12 l14 -22 z" fill="#e8f7ff" stroke="' + INK + '" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M14 44 q18 -6 36 0 l2 4 q3 8 -6 8 h-28 q-9 0 -6 -8 z" fill="#2ec4b6"/>' +
      '<g fill="' + INK + '"><ellipse cx="29" cy="47" rx="4" ry="3" transform="rotate(-20 29 47)"/><rect x="32" y="33" width="2.4" height="14"/><path d="M34.4 33 q5 3 6 8 q-2 -4 -6 -4z"/></g>',
      'logo');
  }

  root.TL = root.TL || {};
  root.TL.art = {
    character: character, station: station, noteIcon: noteIcon, staff: staff, miniKeys: miniKeys,
    pitchLadder: pitchLadder, contour: contour, logo: logo, hubScene: hubScene
  };
})(typeof self !== 'undefined' ? self : this);
