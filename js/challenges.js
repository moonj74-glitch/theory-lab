/* Theory Lab — challenge definitions and pure challenge logic (no DOM). */
(function (root, factory) {
  var T = (typeof module === 'object' && module.exports) ? require('./theory.js') : root.TL.theory;
  var mod = factory(T);
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else { root.TL = root.TL || {}; root.TL.challenges = mod; }
})(typeof self !== 'undefined' ? self : this, function (T) {
  'use strict';

  // ------------------------------------------------------------------ helpers
  function listWords(arr) {
    arr = arr.map(String);
    if (arr.length <= 1) return arr.join('');
    return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1];
  }
  function article(word) { return (/^[aeiou8]/i.test(word) ? 'an ' : 'a ') + word; }
  function lower(s) { return s.charAt(0).toLowerCase() + s.slice(1); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function keysWord(n) { return n === 1 ? '1 key' : n + ' keys'; }
  function count(arr) { return arr.filter(Boolean).length; }

  // -------------------------------------------------------------- definitions
  var LABS = {
    rhythm: { id: 'rhythm', name: 'Rhythm Lab', host: 'Tock', color: 'coral',
      blurb: 'Beats, note lengths, rests and time signatures. Build grooves and fill measures.' },
    chord: { id: 'chord', name: 'Chord Lab', host: 'Octavia', color: 'teal',
      blurb: 'Find notes on the keyboard, measure intervals and mix major and minor chords.' },
    ear: { id: 'ear', name: 'Ear Lab', host: 'Echo', color: 'violet',
      blurb: 'Train your ears: higher or lower, bright or dark, and which note changed.' },
    melody: { id: 'melody', name: 'Melody Lab', host: 'Wren', color: 'rose',
      blurb: 'Read notes on the staff, shape tunes with steps and leaps, and write melodies that land home.' }
  };

  var LIST = [
    {
      id: 'R1', lab: 'rhythm', n: 1, tool: 'grid', meter: '4/4', title: 'Steady Pulse',
      tagline: 'Find the heartbeat of the music.',
      intro: 'Every song has a pulse: the beat your foot taps without asking. In 4/4 time each measure has four beats. Put a kick drum on 1, 2, 3 and 4, then press Play.',
      goal: 'Kick on all four numbered beats and nothing in between, and hear it play.',
      bonus: ['Add hi-hats on all 8 steps (two per beat: eighth notes).', 'Play your pulse at 140 BPM or faster.'],
      notes: 'A beat is a steady pulse. A measure groups beats together; 4/4 has four. The "&" columns split each beat in half, so a sound on every column is a run of eighth notes. Tempo, in BPM (beats per minute), is how fast the pulse goes.'
    },
    {
      id: 'R2', lab: 'rhythm', n: 2, tool: 'grid', meter: '4/4', title: 'Backbeat Boogie',
      tagline: 'The push and pull behind rock, pop and funk.',
      intro: 'A backbeat puts the kick on 1 and 3 and the snare on 2 and 4, so the snare answers the kick like half of a conversation. Build it, add whatever else you like, then play it.',
      goal: 'Kick on beats 1 and 3, snare on beats 2 and 4, but no snare on 1 or 3. Everything else is your call.',
      bonus: ['Syncopate: add a kick on an "&" (between the beats).', 'Leave space: hi-hats on at least 4 steps, with at least 2 hat steps silent.'],
      notes: 'An empty step is a rest: silence on purpose. Rests shape a groove as much as notes do. Syncopation means putting accents in the spots between the beats, which makes a rhythm feel like it leans forward.'
    },
    {
      id: 'R3', lab: 'rhythm', n: 3, tool: 'builder', meter: '4/4', measures: 1, title: 'Fill the Beaker',
      tagline: 'Note lengths have to add up.',
      intro: 'Notes have lengths, counted in beats. A 4/4 measure holds exactly 4 beats, like a beaker with a fill line. Pour in notes and rests until it is exactly full, then play it.',
      goal: 'Fill one 4/4 measure to exactly 4 beats with at least one rest and at least two different lengths. Then play it.',
      bonus: ['Use an eighth note or an eighth rest (½ beat).', 'Use 4 different symbols in the measure.'],
      notes: 'Whole note = 4 beats. Half note = 2. Quarter note = 1. Eighth note = ½. Each rest lasts as long as the matching note, but it makes no sound.'
    },
    {
      id: 'R4', lab: 'rhythm', n: 4, tool: 'builder', meter: '4/4', targetMeter: '3/4', measures: 2, meterChoice: true, title: 'Waltz Machine',
      tagline: 'Count in threes.',
      intro: 'A waltz feels like ONE-two-three, ONE-two-three. That is 3/4 time: three beats per measure. Switch the time signature yourself, then build two measures that are different from each other.',
      goal: 'Set the time signature to 3/4, then fill two different measures with exactly 3 beats each. Then play it.',
      bonus: ['Use a dotted half note: one note that fills a whole 3/4 measure.', 'Include a rest somewhere.'],
      notes: 'The top number of a time signature says how many beats fit in each measure. The bottom 4 means a quarter note gets one beat. A dot adds half the note\'s length again: a dotted half note lasts 2 + 1 = 3 beats.'
    },
    {
      id: 'C1', lab: 'chord', n: 1, tool: 'hunt', title: 'Note Hunt',
      tagline: 'Learn the map of the keyboard.',
      intro: 'The keyboard repeats the same 12-key pattern over and over. Black keys come in groups of two and three, and those groups are your landmarks. Find the notes I call out.',
      goal: 'Find 5 notes on the keyboard.',
      bonus: ['Find all 5 with the key labels turned off.', 'Octave twins: play the same note in two different octaves.'],
      notes: 'White keys are named A to G, then the names repeat. C sits just left of every pair of black keys. Each black key has two names: C♯ (C sharp, one key up from C) is the same key as D♭ (D flat, one key down from D).'
    },
    {
      id: 'C2', lab: 'chord', n: 2, tool: 'interval', title: 'Interval Ladder',
      tagline: 'Measure the distance between notes.',
      intro: 'An interval is the distance between two notes, counted in half steps: from any key to the very next one, black or white. I will light up a starting note. Climb up to the interval I ask for.',
      goal: 'Build 5 intervals above the glowing root note.',
      bonus: ['Find an octave: 12 half steps above a root.', 'Finish the whole ladder with the half-step counter turned off.'],
      notes: 'Half step = 1. Whole step = 2. Minor 3rd = 3. Major 3rd = 4. Perfect 5th = 7. Octave = 12, the same note name again, higher up.'
    },
    {
      id: 'C3', lab: 'chord', n: 3, tool: 'major', title: 'Major Recipe',
      tagline: 'Cook up bright chords.',
      intro: 'A major chord is three notes stacked with a simple recipe: pick a root, go up 4 half steps, then up 3 more. Tap keys to light them up. Any root works, so pick your own.',
      goal: 'Build 3 different major chords.',
      bonus: ['Build a major chord whose root is a black key.', 'Build a chord in an inversion (lowest note is not the root).'],
      notes: 'Root + 4 half steps = the 3rd. Then + 3 more = the 5th. An inversion uses the same notes in a different order: C-E-G, E-G-C and G-C-E are all C major.'
    },
    {
      id: 'C4', lab: 'chord', n: 4, tool: 'orders', title: 'Mood Swing',
      tagline: 'Same root, different feeling.',
      intro: 'Minor chords flip the recipe: root, up 3 half steps, then up 4. Moving one note, the middle one, changes the mood of the whole chord. Fill the four chord orders and you will hear them played back as a progression.',
      goal: 'Build the 4 chords on the order cards.',
      bonus: ['Mood switch: change a chord from major to minor (or back) by moving one note.', 'Fill an order using an inversion.'],
      notes: 'Major = root + 4 + 3. Minor = root + 3 + 4. The middle note is called the third. Lower it by a half step and major turns minor; raise it and minor turns major.'
    },
    {
      id: 'E1', lab: 'ear', n: 1, tool: 'pitch', need: 6, title: 'High or Low?',
      tagline: 'Hear which way the sound moves.',
      intro: 'I will play two notes. Is the second one higher or lower than the first? The gaps get smaller as you improve, and later the two can be the same. Replay them as often as you like.',
      goal: 'Get 6 comparisons right.',
      bonus: ['Get 4 right in a row.', 'Hear a single half step correctly (the smallest gap).'],
      notes: 'Pitch is how high or low a note sounds. A higher pitch vibrates faster. On a keyboard, notes get higher as you move right.'
    },
    {
      id: 'E2', lab: 'ear', n: 2, tool: 'mood', need: 6, title: 'Bright or Dark?',
      tagline: 'Hear the mood of major and minor.',
      intro: 'Major chords tend to sound bright and settled. Minor chords sound darker or more wistful. First you will compare pairs, then judge chords on their own.',
      goal: 'Identify 6 chords as major or minor.',
      bonus: ['Get 4 right in a row.', 'Identify a broken chord (notes played one at a time).'],
      notes: 'Major and minor chords share the root and the fifth. Only the middle note differs: it sits 4 half steps above the root in major and 3 in minor. That one half step changes the color.'
    },
    {
      id: 'E3', lab: 'ear', n: 3, tool: 'intervalEar', need: 6, title: 'Interval Detective',
      tagline: 'Name the distance by ear.',
      intro: 'Every interval has its own color. We start with two very different suspects, the octave and the perfect 5th. More suspects join as you go.',
      goal: 'Identify 6 intervals.',
      bonus: ['Get 3 right in a row.', 'Name an interval played as a chord (both notes at once).'],
      notes: 'Octave: the same note, higher. Perfect 5th: open and hollow. Major 3rd: bright. Minor 3rd: darker. Whole step: two half steps.'
    },
    {
      id: 'E4', lab: 'ear', n: 4, tool: 'diff', need: 5, title: 'Spot the Difference',
      tagline: 'One note changed. Which one?',
      intro: 'I will play a short melody, then play it again with one note changed. Find the note that moved, then decide whether it went up or down.',
      goal: 'Solve 5 melody puzzles.',
      bonus: ['Solve 3 in a row.', 'Catch a change of just one half step.'],
      notes: 'The shape of a melody, its ups and downs, is called its contour. Comparing two versions note by note is how musicians catch wrong notes.'
    }
  ];
  // v1.0 additions: two more challenges per lab.
  LIST.push(
    {
      id: 'R5', lab: 'rhythm', n: 5, tool: 'echo', meter: '4/4', title: 'Echo Beats',
      tagline: 'Hear a beat, then build it from memory.',
      intro: 'I will play a beat. Your job is to rebuild it on the grid. Press Hear the beat as often as you like, build your copy, then press Check.',
      goal: 'Rebuild 3 beats by ear, each one a little trickier.',
      bonus: ['Get a beat right on your first Check.', 'Solve the last beat with the tempo at 120 BPM or faster.'],
      notes: 'Musicians call this dictation: writing down what you hear. Listen for one instrument at a time. The kick is the low thump, the snare is the crack, the hi-hat is the tick that keeps time.'
    },
    {
      id: 'R6', lab: 'rhythm', n: 6, tool: 'tap', meter: '4/4', title: 'Tap Along',
      tagline: 'Read a rhythm and play it in time.',
      intro: 'Now you play. Each card shows a two-measure rhythm. Press Listen to hear it, then press Go: I count you in with four clicks, and you tap the big pad on every note. Rests mean stay still.',
      goal: 'Play 3 rhythms with at least 3 out of 4 notes on time.',
      bonus: ['Play a whole rhythm perfectly: every note on time and no extra taps.', 'Pass a rhythm at 100 BPM or faster.'],
      notes: 'Reading rhythm means turning symbols into timing. Count the beats out loud ("1 and 2 and"), tap on the numbers for quarter notes and on every number and "and" for eighth notes. Slow tempos are not cheating; that is how everyone practices.'
    },
    {
      id: 'C5', lab: 'chord', n: 5, tool: 'scale', title: 'Scale Stairs',
      tagline: 'Climb the major scale.',
      intro: 'A major scale is eight notes climbing with one fixed recipe of steps: whole, whole, half, whole, whole, whole, half. The root is lit for you. Climb to the next note each time, all the way to the octave.',
      goal: 'Build 3 major scales: C, D and E♭.',
      bonus: ['Finish a scale with the key labels turned off.', 'Climb back down: play a finished scale from top to bottom.'],
      notes: 'Whole step = 2 keys. Half step = 1 key. The recipe W W H W W W H works from any starting note, which is why D major needs F♯ and C♯, and E♭ major needs B♭ and A♭. The notes of a scale make up a key.'
    },
    {
      id: 'C6', lab: 'chord', n: 6, tool: 'song', title: 'Song Builder',
      tagline: 'Chord progressions are the skeleton of songs.',
      intro: 'Every major key has six friendly chords, numbered by where they start in the scale: I, ii, iii, IV, V and vi. Pick a key, build the chords on the cards and I will turn them into a song. The last song is yours to write.',
      goal: 'Build 3 progressions: the classic, the pop progression, and one of your own.',
      bonus: ['Use a minor chord (ii, iii or vi) in your own progression.', 'Finish a progression in a key other than C.'],
      notes: 'Uppercase numerals are major chords, lowercase are minor. I-IV-V-I is the backbone of blues, folk and rock. I-V-vi-IV turns up in a huge number of pop songs. Starting and ending on I makes a progression feel like it comes home.'
    },
    {
      id: 'E5', lab: 'ear', n: 5, tool: 'rhythmMatch', need: 5, title: 'Rhythm Match',
      tagline: 'Match the rhythm you hear to the one you read.',
      intro: 'I will play one measure of rhythm. Three cards show it written three ways, and only one is right. Long notes ring, short notes are quick, rests are silence.',
      goal: 'Match 5 rhythms to their written cards.',
      bonus: ['Get 3 right in a row.', 'Match a rhythm played at 110 BPM or faster.'],
      notes: 'Notation shows time from left to right. A half note lasts as long as two quarters, and two eighths fit in one quarter. Matching sound to symbol is the first step to sight-reading.'
    },
    {
      id: 'E6', lab: 'ear', n: 6, tool: 'homeBase', need: 6, title: 'Home Base',
      tagline: 'Does the song sound finished?',
      intro: 'I will play four chords in the key of C. Some progressions land home on I and sound finished. Others stop somewhere else and leave you hanging. First decide home or away, then name the last chord.',
      goal: 'Judge 6 endings correctly.',
      bonus: ['Get 4 right in a row.', 'Spot a deceptive ending on vi.'],
      notes: 'The I chord is home base: the chord built on the key\'s first note. Ending on V sounds like a question. Ending on vi when you expect I is called a deceptive cadence. These pulls toward home are what make music feel like it is going somewhere.'
    }
  );
  // v1.2 additions: the Melody Lab.
  LIST.push(
    {
      id: 'M1', lab: 'melody', n: 1, tool: 'staffRead', title: 'Staff Spotter',
      tagline: 'Read notes the way musicians write them.',
      intro: 'Music is written on a staff: five lines with four spaces between them. Higher on the staff means higher in pitch. I will put a note on the staff. Find it on the keyboard.',
      goal: 'Play 6 notes shown on the staff.',
      bonus: ['Play all 6 with the key labels turned off.', 'Get 4 notes in a row right on the first try.'],
      notes: 'The treble clef curls around the G line, the second line from the bottom. From the bottom, the lines are E G B D F ("Every Good Boy Does Fine") and the spaces spell F A C E. Middle C sits on its own short line below the staff, called a ledger line. Moving from a line to the next space is one letter up.'
    },
    {
      id: 'M2', lab: 'melody', n: 2, tool: 'melodyRead', title: 'Steps and Leaps',
      tagline: 'Every tune is made of steps, leaps and repeats.',
      intro: 'A melody moves in three ways. A step goes to the very next line or space. A leap skips over at least one. A repeat stays put. Play each melody straight off the staff.',
      goal: 'Play 3 melodies from the staff, note by note.',
      bonus: ['Play a whole melody with no wrong notes.', 'Play a melody from memory: hide the staff, listen, then play it.'],
      notes: 'Steps make a melody smooth and singable. Leaps add energy and surprise. Most memorable tunes mix both: lots of steps, with a leap now and then that the melody often fills in afterward by stepping back the other way.'
    },
    {
      id: 'M3', lab: 'melody', n: 3, tool: 'scale', scale: 'minor', title: 'Minor Moods',
      tagline: 'A different recipe gives a darker scale.',
      intro: 'The natural minor scale uses its own step recipe: whole, half, whole, whole, half, whole, whole. The half steps land in new places, and the whole scale turns darker. The root is lit for you. Climb to the octave.',
      goal: 'Build 3 natural minor scales: E, D and C minor.',
      bonus: ['Finish a scale with the key labels turned off.', 'Climb back down: play a finished scale from top to bottom.'],
      notes: 'Natural minor recipe: W H W W H W W. Compared with major, the 3rd, 6th and 7th notes are a half step lower. Every major key has a relative minor that shares its notes: A minor uses only white keys, just like C major, but it treats A as home. Natural minor is the plainest minor scale; later you may meet harmonic and melodic minor: harmonic minor raises the 7th note to lean harder toward home, and melodic minor raises the 6th and 7th on the way up.'
    },
    {
      id: 'M4', lab: 'melody', n: 4, tool: 'keySig', title: 'Key Signatures',
      tagline: 'Sharps and flats, written once at the start.',
      intro: 'Instead of writing a sharp or flat on every note, music puts them at the start of each line. That is the key signature, and it narrows down which key you are in. Play the notes it changes, then find the home note of the major key.',
      goal: 'Decode 4 key signatures.',
      bonus: ['Name a key\'s home note on your first try in every round.', 'Decode the 3-sharp or 3-flat key signature without a glowing hint.'],
      notes: 'Sharps always appear in the order F C G D A E B, and flats in the reverse order, B E A D G C F. Shortcuts for major keys: with sharps, the last sharp is the key\'s 7th note, the leading tone, so home is the next note up, a half step above it. With flats, the home note is the next-to-last flat. One flat (B♭) means F major. A minor key borrows the signature of its relative major, so one flat can also mean D minor.'
    },
    {
      id: 'M5', lab: 'melody', n: 5, tool: 'cadenceNote', title: 'Finish the Tune',
      tagline: 'Where does a melody want to land?',
      intro: 'I will play the key\'s home chord, then a melody that stops just before the last note. Play the note that makes it sound finished. Trust your ears: try a few, and hear which one sounds like home.',
      goal: 'Finish 4 tunes in 4 different keys.',
      bonus: ['Finish every tune on your first try.', 'Land by step: end on the home note right next to the last note you heard.'],
      notes: 'The home note of a key is called the tonic. Melodies that end on it sound complete. The 3rd and 5th notes of the scale belong to the home chord, so ending on them sounds calm but open, more like a comma than a full stop. The note just below the tonic is called the leading tone because it leans so strongly toward home.'
    },
    {
      id: 'M6', lab: 'melody', n: 6, tool: 'compose', title: 'Melody Maker',
      tagline: 'Write a tune that fits its chords.',
      intro: 'Time to write your own melody over a chord progression. Each chord gets two notes. The first note lands on the beat, so it should belong to the chord. The second note is free. The last note brings the tune home.',
      goal: 'Write 2 melodies that fit their chords.',
      bonus: ['Use at least one step and one leap in the same melody.', 'Use a passing note: step from a chord note, through a note outside the chord, on to the next chord note in the same direction.'],
      notes: 'Notes that belong to the chord, the chord tones, sound stable on strong beats. Notes outside the chord add motion on weak beats. The smoothest kind is the passing note, which steps between two chord notes, like C D E over a C chord moving to A minor. Ending on the tonic over the I chord makes a phrase sound finished; melodies in the middle of a song often end elsewhere on purpose. This is the songwriter\'s basic toolkit.'
    }
  );
  var LAB_ORDER = { rhythm: 0, chord: 1, ear: 2, melody: 3 };
  LIST.sort(function (a, b) { return (LAB_ORDER[a.lab] - LAB_ORDER[b.lab]) || (a.n - b.n); });
  var BY_ID = {};
  LIST.forEach(function (c) { BY_ID[c.id] = c; });
  function byLab(lab) { return LIST.filter(function (c) { return c.lab === lab; }); }
  function get(id) { return BY_ID[id] || null; }
  function nextInLab(id) {
    var c = get(id); if (!c) return null;
    var list = byLab(c.lab);
    return list[c.n] || null;
  }

  // -------------------------------------------------------------- rhythm grid
  var GRID_ROWS = [
    { id: 'kick', name: 'Kick' },
    { id: 'snare', name: 'Snare' },
    { id: 'hat', name: 'Hi-hat' },
    { id: 'clap', name: 'Clap' }
  ];
  function emptyPattern(steps) {
    var p = {};
    GRID_ROWS.forEach(function (r) { p[r.id] = []; for (var i = 0; i < steps; i++) p[r.id].push(false); });
    return p;
  }

  function checkR1(p) {
    var n = p.kick.length; var missing = []; var extra = [];
    for (var s = 0; s < n; s++) {
      if (s % 2 === 0 && !p.kick[s]) missing.push(s / 2 + 1);
      if (s % 2 === 1 && p.kick[s]) extra.push(s);
    }
    var ok = !missing.length && !extra.length;
    var msg;
    if (ok) msg = 'That is a steady pulse: four kicks, evenly spaced.';
    else if (extra.length) msg = 'The kick on ' + T.stepPhrase(extra[0]) + ' lands between beats. A pulse stays on the numbers, so tap it again to clear it.';
    else if (missing.length === n / 2) msg = 'Tap the kick row in the columns marked 1, 2, 3 and 4.';
    else msg = 'Good. The kick still needs beat' + (missing.length > 1 ? 's ' : ' ') + listWords(missing) + '.';
    return { ok: ok, message: msg, bonus: [ok && p.hat.every(Boolean), false] };
  }

  function checkR2(p) {
    var problems = [];
    if (p.snare[0] || p.snare[4]) {
      var at = p.snare[0] ? 0 : 4, beat = at ? 3 : 1;
      problems.push((p.kick[at] ? 'The snare on beat ' + beat + ' bumps into the kick.' : 'The snare does not go on beat ' + beat + ' here.') + ' In a backbeat the snare waits for 2 and 4.');
    }
    var mk = []; if (!p.kick[0]) mk.push(1); if (!p.kick[4]) mk.push(3);
    var ms = []; if (!p.snare[2]) ms.push(2); if (!p.snare[6]) ms.push(4);
    if (mk.length) problems.push('Kick needed on beat' + (mk.length > 1 ? 's ' : ' ') + listWords(mk) + '.');
    if (ms.length) problems.push('Snare needed on beat' + (ms.length > 1 ? 's ' : ' ') + listWords(ms) + '.');
    var ok = problems.length === 0;
    var syncop = false; for (var s = 1; s < p.kick.length; s += 2) if (p.kick[s]) syncop = true;
    var hats = count(p.hat);
    return {
      ok: ok,
      message: ok ? 'That is a backbeat: kick, snare, kick, snare. You have heard it in a thousand songs.' : problems[0],
      bonus: [ok && syncop, ok && hats >= 4 && (p.hat.length - hats) >= 2]
    };
  }

  function checkGrid(id, pattern) { return id === 'R1' ? checkR1(pattern) : checkR2(pattern); }

  // ----------------------------------------------------------- rhythm builder
  function isRest(id) { return !!(T.DURATIONS[id] && T.DURATIONS[id].rest); }
  function suggestionText(remaining) {
    var s = T.suggestFill(remaining);
    if (!s.length) return '';
    return ' ' + listWords(s.map(function (id) { return article(lower(T.DURATIONS[id].name)); })) + ' would fit.';
  }
  function sameSeq(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }

  function checkR3(state) {
    var m = state.measures[0] || [];
    var st = T.measureStatus(m, state.meter);
    var hasRest = m.some(isRest);
    var lengths = {}; var ids = {};
    m.forEach(function (id) { lengths[T.DURATIONS[id].beats] = true; ids[id] = true; });
    var distinctLengths = Object.keys(lengths).length;
    var distinctIds = Object.keys(ids).length;
    var ok = false; var msg;
    if (st.state === 'over') msg = 'Overflow! That is ' + T.beatsWord(st.total) + ' in a ' + st.capacity + '-beat measure. Tap a block to take it out.';
    else if (st.state === 'under') msg = st.total === 0
      ? 'Tap a note or rest to pour it into the beaker.'
      : T.formatBeats(st.total) + ' of ' + st.capacity + ' beats so far, ' + T.formatBeats(st.remaining) + ' to go.' + suggestionText(st.remaining);
    else if (!hasRest) msg = 'Exactly ' + st.capacity + ' beats! Now swap a note for a rest. Silence takes up time too.';
    else if (distinctLengths < 2) msg = 'Full, with a rest. Now mix it up: use at least two different lengths.';
    else { ok = true; msg = 'Exactly ' + st.capacity + ' beats, with a rest and a mix of lengths. Press Play to hear it.'; }
    var hasEighth = m.indexOf('eighth') >= 0 || m.indexOf('eighthRest') >= 0;
    return { ok: ok, message: msg, bonus: [ok && hasEighth, ok && distinctIds >= 4] };
  }

  function checkR4(state) {
    var ok = false; var msg = null;
    if (state.meter !== '3/4') {
      msg = 'A waltz counts in threes. Switch the time signature to 3/4.';
    } else {
      for (var i = 0; i < 2 && !msg; i++) {
        var m = state.measures[i] || [];
        var st = T.measureStatus(m, state.meter);
        if (st.state === 'over') msg = 'Measure ' + (i + 1) + ' is overflowing: ' + T.beatsWord(st.total) + ' in a 3-beat measure. Tap a block to take it out.';
        else if (st.state === 'under') msg = 'Measure ' + (i + 1) + ': ' + T.formatBeats(st.total) + ' of 3 beats, ' + T.formatBeats(st.remaining) + ' to go.' + suggestionText(st.remaining);
      }
      if (!msg && sameSeq(state.measures[0], state.measures[1])) msg = 'Both measures are identical. Change one so the dance has some variety.';
      if (!msg) { ok = true; msg = 'Two waltz measures, exactly 3 beats each. Press Play and count ONE-two-three.'; }
    }
    var all = (state.measures[0] || []).concat(state.measures[1] || []);
    return { ok: ok, message: msg, bonus: [ok && all.indexOf('dottedHalf') >= 0, ok && all.some(isRest)] };
  }
  function checkBuilder(id, state) { return id === 'R3' ? checkR3(state) : checkR4(state); }

  // ----------------------------------------------------------------- chord lab
  var WHITE = [0, 2, 4, 5, 7, 9, 11];
  var BLACKS = [1, 3, 6, 8, 10];

  function noteHuntTargets(rng) {
    var used = [];
    function take(pool) {
      var options = pool.filter(function (pc) { return used.indexOf(pc) < 0; });
      var pc = T.pick(rng, options); used.push(pc); return pc;
    }
    var pcs = [take([0, 4, 7]), take([2, 5, 9, 11]), take(WHITE), take(WHITE), take(BLACKS)];
    return pcs.map(function (pc) {
      var name = T.isBlack(pc) ? (rng() < 0.5 ? T.SHARP_NAMES[pc] : T.FLAT_NAMES[pc]) : T.SHARP_NAMES[pc];
      return { pc: pc, name: name };
    });
  }

  function checkNoteHunt(target, midi, range) {
    var pc = T.mod12(midi);
    if (pc === target.pc) {
      var other = T.isBlack(pc) ? (target.name === T.SHARP_NAMES[pc] ? T.FLAT_NAMES[pc] : T.SHARP_NAMES[pc]) : null;
      return { correct: true, message: 'Yes! That is ' + target.name + (other ? ', also called ' + other + '. Same key, two names.' : '.') };
    }
    var lo = range ? range[0] : 0; var hi = range ? range[1] : 127;
    var best = null;
    for (var m = lo; m <= hi; m++) {
      if (T.mod12(m) === target.pc && (best === null || Math.abs(m - midi) < Math.abs(best - midi))) best = m;
    }
    var d = best === null ? 0 : best - midi;
    var dir = d > 0 ? 'to the right' : 'to the left';
    return {
      correct: false,
      message: 'That is ' + T.keyLabel(pc) + '. ' + target.name + ' is ' + keysWord(Math.abs(d)) + ' ' + dir + ': ' + T.LANDMARKS[target.pc] + '.'
    };
  }

  var LADDER = [1, 2, 4, 3, 7];
  /** roots: candidate root notes (callers pass ones whose octave fits on the visible keyboard). */
  function intervalRounds(rng, roots) {
    roots = roots && roots.length ? roots : [60, 62, 64, 65, 67];
    return LADDER.map(function (s) { return { root: T.pick(rng, roots), semitones: s }; });
  }
  function checkInterval(round, midi) {
    var d = midi - round.root;
    var target = T.intervalName(round.semitones);
    var rootN = T.noteName(round.root);
    if (d === round.semitones) {
      return { correct: true, message: 'Yes! ' + rootN + ' up to ' + T.noteName(midi, d === 3 ? 'flat' : undefined) + ' is ' + T.halfSteps(d) + ': ' + article(lower(target)) + '.' };
    }
    if (d === 0) return { correct: false, message: 'That is the root itself. Climb to the right: ' + article(lower(target)) + ' is ' + T.halfSteps(round.semitones) + ' up.' };
    if (d < 0) return { correct: false, message: 'That note is below the root. These intervals climb upward, so head to the right of ' + rootN + '.' };
    var diff = round.semitones - d;
    return {
      correct: false,
      message: 'You made ' + article(lower(T.intervalName(d))) + ' (' + T.halfSteps(d) + '). ' + cap(article(lower(target))) + ' needs ' + T.halfSteps(round.semitones) + ', so go ' + keysWord(Math.abs(diff)) + (diff > 0 ? ' higher.' : ' lower.')
    };
  }

  /** Major Recipe: evaluate the current selection. collected = list of root pcs already built. */
  function checkMajorRecipe(selection, collected) {
    var id = T.identify(selection);
    var res = { status: 'partial', chord: id, message: '' };
    if (id.kind === 'empty') { res.status = 'empty'; res.message = 'Tap a key to choose a root. Any key works.'; return res; }
    if (id.kind === 'note') { res.message = 'Root: ' + T.pcName(id.pc) + '. Now count up 4 half steps (4 keys to the right) for the next note.'; return res; }
    if (id.kind === 'octave') { res.message = 'That is the same note in different octaves. Pick a different second note.'; return res; }
    if (id.kind === 'interval') {
      res.message = id.semitones === 4
        ? 'Major 3rd. Now add one more note 3 half steps above ' + T.pcName(id.high) + '.'
        : 'That is ' + article(lower(id.name)) + '. The major recipe starts with a major 3rd: 4 half steps above the root.';
      return res;
    }
    if (id.kind === 'triad') {
      if (id.quality === 'major') {
        if (collected.indexOf(id.rootPc) >= 0) { res.status = 'repeat'; res.message = 'You already made ' + id.name + '. Try a different root.'; }
        else { res.status = 'new'; res.message = id.name + '! ' + id.spelled.join('-') + ': root, +4, +3.'; }
        return res;
      }
      res.status = 'wrong';
      if (id.quality === 'minor') {
        res.message = 'That is ' + id.name + ', which sounds darker. Raise the third (' + id.spelled[1] + ') one half step to ' + T.spellTriad(id.rootPc, 'major')[1] + ' and it turns major.';
      } else {
        res.message = 'That is ' + id.name + ', an unusual chord. Nice discovery! For major, use root, +4, then +3.';
      }
      return res;
    }
    res.status = 'wrong';
    res.message = 'Those notes do not stack into a major chord yet. Recipe: root, +4 half steps, +3 half steps.';
    return res;
  }

  function makeOrders(rng) {
    var a = T.pick(rng, [0, 5, 7]);
    var b = T.pick(rng, [9, 2, 4]);
    return [
      { root: a, quality: 'major' },
      { root: b, quality: 'minor' },
      { root: b, quality: 'major' },
      { root: a, quality: 'minor' }
    ];
  }
  function checkOrder(order, selection) {
    var id = T.identify(selection);
    var targetName = T.chordName(order.root, order.quality);
    var spelled = T.spellTriad(order.root, order.quality);
    if (id.kind === 'triad' && id.rootPc === order.root && id.quality === order.quality) {
      return { correct: true, chord: id, message: 'Order up: ' + targetName + ' (' + spelled.join('-') + ').' };
    }
    if (id.kind === 'triad' && id.rootPc === order.root && (id.quality === 'major' || id.quality === 'minor')) {
      var fix = order.quality === 'minor' ? 'lower' : 'raise';
      return { correct: false, chord: id, message: 'That is ' + id.name + '. To make it ' + order.quality + ', ' + fix + ' the third, ' + id.spelled[1] + ', to ' + spelled[1] + '.' };
    }
    if (id.kind === 'triad') {
      return { correct: false, chord: id, message: 'That is ' + id.name + ' (' + id.spelled.join('-') + '). The order is ' + targetName + ': ' + spelled.join('-') + '.' };
    }
    if (id.kind === 'empty') return { correct: false, chord: id, message: 'Start with the root, ' + spelled[0] + '.' };
    var pcs = T.uniqueSorted(selection.map(T.mod12));
    if (pcs.length > 3) return { correct: false, chord: id, message: 'Too many different notes. A triad has three: ' + spelled.join('-') + '.' };
    var target = T.triadPcs(order.root, order.quality);
    var hits = pcs.filter(function (pc) { return target.indexOf(pc) >= 0; }).length;
    var step = order.quality === 'minor' ? 3 : 4;
    var msg = hits === pcs.length
      ? (hits === 1 ? 'Good start. ' : hits + ' of 3 notes in place. ') + targetName + ' is ' + spelled.join('-') + ': root, +' + step + ', +' + (7 - step) + '.'
      : 'Not all of those notes belong. ' + targetName + ' is ' + spelled.join('-') + '.';
    return { correct: false, chord: id, message: msg };
  }

  // ------------------------------------------------------------------- ear lab
  var PITCH_GAPS = [12, 7, 5, 3, 2, 1];
  function makePitchRound(rng, level) {
    level = Math.max(0, Math.min(PITCH_GAPS.length - 1, level));
    var gap = PITCH_GAPS[level];
    var same = level >= 3 && rng() < 0.2;
    var first = T.randInt(rng, 57, 72);
    var dir = rng() < 0.5 ? 1 : -1;
    var second = same ? first : first + dir * gap;
    return {
      first: first, second: second, gap: same ? 0 : gap,
      answer: same ? 'same' : (dir > 0 ? 'higher' : 'lower'),
      options: level >= 3 ? ['higher', 'lower', 'same'] : ['higher', 'lower']
    };
  }
  function checkPitch(round, answer) {
    var d = round.second - round.first;
    var desc = d === 0 ? 'both notes were the same' : 'the second note was ' + T.halfSteps(Math.abs(d)) + ' ' + (d > 0 ? 'higher' : 'lower');
    var correct = answer === round.answer;
    return {
      correct: correct, done: true,
      message: correct ? 'Yes! ' + cap(desc) + '.' : 'Not quite: ' + desc + '. Check the pitch ladder, then replay both notes to hear the move.'
    };
  }

  function makeMoodRound(rng, n) {
    var root = T.randInt(rng, 55, 66);
    if (n < 2) {
      var order = rng() < 0.5 ? ['major', 'minor'] : ['minor', 'major'];
      return { type: 'compare', root: root, order: order, style: 'block', answer: order[0] === 'minor' ? 'A' : 'B', options: ['A', 'B'] };
    }
    var quality = rng() < 0.5 ? 'major' : 'minor';
    var style = n === 4 ? 'arpeggio' : (n > 4 && rng() < 0.5 ? 'arpeggio' : 'block');
    return { type: 'single', root: root, quality: quality, style: style, answer: quality, options: ['major', 'minor'] };
  }
  function checkMood(round, answer) {
    var correct = answer === round.answer;
    if (round.type === 'compare') {
      var minorLabel = round.answer;
      return {
        correct: correct, done: true,
        message: (correct ? 'Yes: ' : 'Listen again: ') + 'sound ' + minorLabel + ' was minor. Its middle note sits 3 half steps above the root instead of 4, which darkens the color.'
      };
    }
    var q = round.quality;
    var why = q === 'major' ? 'root, +4, +3, so the middle note sits high and bright' : 'root, +3, +4, so the middle note sits a half step lower and darker';
    return { correct: correct, done: true, message: (correct ? 'Yes: ' : 'That one was ') + (correct ? 'that was ' + q : q) + ' (' + why + ').' };
  }

  var EAR_INTERVALS = [12, 7, 4, 3, 2];
  var INTERVAL_CUES = {
    12: 'the same note name, higher up. It sounds like home, only higher',
    7: 'open and hollow, the sound of a power chord',
    4: 'bright and sweet, the bottom of a major chord',
    3: 'softer and darker, the bottom of a minor chord',
    2: 'one step, like walking up a scale'
  };
  function intervalOptionsFor(n) { return EAR_INTERVALS.slice(0, n < 2 ? 2 : n < 4 ? 3 : n < 5 ? 4 : 5); }
  /** Picks the next interval; ones the player has missed come up more often (missed: {semitones: count}). */
  function weightedInterval(rng, options, missed) {
    var weights = options.map(function (s) { return 1 + 2 * Math.min(3, (missed && missed[s]) || 0); });
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var r = rng() * total;
    for (var i = 0; i < options.length; i++) { r -= weights[i]; if (r < 0) return options[i]; }
    return options[options.length - 1];
  }
  function makeIntervalEarRound(rng, n, missed) {
    var options = intervalOptionsFor(n);
    var semis = weightedInterval(rng, options, missed);
    return {
      root: T.randInt(rng, 55, 67), semitones: semis, options: options,
      style: n >= 5 ? 'harmonic' : n >= 3 ? 'both' : 'melodic', answer: semis
    };
  }
  function checkIntervalEar(round, answer) {
    var correct = Number(answer) === round.semitones;
    var name = T.intervalName(round.semitones);
    var cue = INTERVAL_CUES[round.semitones];
    return {
      correct: correct, done: true,
      message: correct
        ? 'Yes: ' + article(lower(name)) + ' (' + T.halfSteps(round.semitones) + '), ' + cue + '.'
        : 'That was ' + article(lower(name)) + ' (' + T.halfSteps(round.semitones) + '), not ' + article(lower(T.intervalName(Number(answer)))) + '. Listen for it: ' + cue + '.'
    };
  }

  var DIFF_SIZES = [[5, 7], [3, 4], [2, 2], [1, 1]];
  var SCALE = [60, 62, 64, 65, 67, 69, 71, 72];
  function makeDiffRound(rng, level) {
    level = Math.max(0, Math.min(DIFF_SIZES.length - 1, level));
    var idx = T.randInt(rng, 1, 5); var a = [];
    for (var i = 0; i < 4; i++) {
      a.push(SCALE[idx]);
      var step = T.randInt(rng, 1, 2) * (rng() < 0.5 ? 1 : -1);
      idx = Math.max(0, Math.min(SCALE.length - 1, idx + step));
    }
    var changed = T.randInt(rng, 0, 3);
    var size = T.randInt(rng, DIFF_SIZES[level][0], DIFF_SIZES[level][1]);
    var dir = rng() < 0.5 ? 1 : -1;
    if (a[changed] + dir * size > 79 || a[changed] + dir * size < 55) dir = -dir;
    var b = a.slice(); b[changed] = a[changed] + dir * size;
    return { a: a, b: b, changed: changed, delta: dir * size, step: 'index', options: ['1', '2', '3', '4'] };
  }
  function checkDiff(round, answer) {
    var dirWord = round.delta > 0 ? 'higher' : 'lower';
    if (round.step === 'index') {
      if (Number(answer) === round.changed + 1) {
        return { correct: true, done: false, next: 'direction', message: 'Right: note ' + (round.changed + 1) + ' changed. Did it go higher or lower?' };
      }
      return { correct: false, done: true, message: 'It was note ' + (round.changed + 1) + ' that changed: it moved ' + T.halfSteps(Math.abs(round.delta)) + ' ' + dirWord + '. Compare the two shapes below.' };
    }
    var correct = answer === dirWord;
    return {
      correct: correct, done: true,
      message: correct ? 'Solved! Note ' + (round.changed + 1) + ' moved ' + T.halfSteps(Math.abs(round.delta)) + ' ' + dirWord + '.'
        : 'Good catch on the note, but it moved ' + dirWord + ' (' + T.halfSteps(Math.abs(round.delta)) + ').'
    };
  }

  // ------------------------------------------------------------ R5 Echo Beats
  var ECHO_POOL = [
    [{ kick: [0, 4], snare: [2, 6] }, { kick: [0, 2, 4, 6], snare: [2, 6] }, { kick: [0, 4, 6], snare: [2, 6] }],
    [{ kick: [0, 4], snare: [2, 6], hat: [0, 2, 4, 6] }, { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }, { kick: [0, 3, 4], snare: [2, 6], hat: [0, 2, 4, 6] }],
    [{ kick: [0, 3, 6], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7] }, { kick: [0, 5], snare: [2, 6], hat: [0, 2, 4, 6], clap: [7] }, { kick: [0, 3, 5], snare: [4], hat: [0, 2, 4, 6] }]
  ];
  function patternFrom(spec, steps) {
    var p = emptyPattern(steps || 8);
    Object.keys(spec).forEach(function (row) { spec[row].forEach(function (s) { p[row][s] = true; }); });
    return p;
  }
  function echoRounds(rng) { return ECHO_POOL.map(function (pool) { return patternFrom(T.pick(rng, pool)); }); }
  function compareEcho(target, mine) {
    var rows = GRID_ROWS.map(function (r) {
      var missing = []; var extra = [];
      for (var s = 0; s < target[r.id].length; s++) {
        if (target[r.id][s] && !mine[r.id][s]) missing.push(s);
        if (!target[r.id][s] && mine[r.id][s]) extra.push(s);
      }
      return { id: r.id, name: r.name, missing: missing, extra: extra, used: target[r.id].some(Boolean) };
    });
    var wrong = rows.filter(function (r) { return r.missing.length || r.extra.length; });
    if (!wrong.length) return { ok: true, message: 'Perfect echo: every hit lines up with the original.', hint: null };
    var good = rows.filter(function (r) { return r.used && !r.missing.length && !r.extra.length; }).map(function (r) { return r.name; });
    var w = wrong[0]; var detail; var hint;
    if (w.missing.length) {
      hint = { row: w.id, step: w.missing[0], on: true };
      detail = 'The ' + w.name.toLowerCase() + ' is missing ' + (w.missing.length === 1 ? 'a hit' : w.missing.length + ' hits') + '. Listen for it around ' + T.stepPhrase(w.missing[0]) + '.';
    } else {
      hint = { row: w.id, step: w.extra[0], on: false };
      detail = 'The ' + w.name.toLowerCase() + ' has ' + (w.extra.length === 1 ? 'an extra hit' : w.extra.length + ' extra hits') + ', for example on ' + T.stepPhrase(w.extra[0]) + '.';
    }
    return { ok: false, message: (good.length ? listWords(good) + (good.length === 1 ? ' matches. ' : ' match. ') : '') + detail, hint: hint };
  }

  // ------------------------------------------------------------ R6 Tap Along
  var TAP_POOL = [
    [['quarter', 'quarter', 'quarter', 'quarter', 'half', 'half'], ['half', 'quarter', 'quarter', 'quarter', 'quarter', 'half']],
    [['quarter', 'eighth', 'eighth', 'quarter', 'quarter', 'half', 'quarter', 'quarter'], ['eighth', 'eighth', 'quarter', 'eighth', 'eighth', 'quarter', 'quarter', 'quarter', 'half']],
    [['eighth', 'eighth', 'quarterRest', 'quarter', 'eighth', 'eighth', 'quarter', 'quarterRest', 'half'], ['quarter', 'eighthRest', 'eighth', 'quarter', 'quarter', 'eighth', 'eighth', 'eighth', 'eighth', 'half']]
  ];
  function tapRounds(rng) { return TAP_POOL.map(function (pool) { return T.pick(rng, pool).slice(); }); }
  /** Note start times in beats (rests skipped). */
  function onsets(items) {
    var out = []; var at = 0;
    items.forEach(function (id, i) { if (!T.DURATIONS[id].rest) out.push({ beat: at, index: i }); at += T.DURATIONS[id].beats; });
    return out;
  }
  var TAP_PERFECT = 0.09; var TAP_GOOD = 0.17;
  /** onsetTimes and taps in seconds from the start of the rhythm. */
  function judgeTaps(onsetTimes, taps) {
    var used = taps.map(function () { return false; });
    var grades = onsetTimes.map(function (t) {
      var best = -1; var bestD = Infinity;
      taps.forEach(function (tp, i) { var d = Math.abs(tp - t); if (!used[i] && d < bestD) { bestD = d; best = i; } });
      if (best >= 0 && bestD <= TAP_GOOD) { used[best] = true; return { grade: bestD <= TAP_PERFECT ? 'perfect' : 'good', offset: taps[best] - t }; }
      return { grade: 'miss', offset: null };
    });
    var hits = grades.filter(function (g) { return g.grade !== 'miss'; });
    var extra = used.filter(function (u) { return !u; }).length;
    var avg = hits.length ? hits.reduce(function (s, g) { return s + g.offset; }, 0) / hits.length : 0;
    var tendency = avg > 0.035 ? 'late' : avg < -0.035 ? 'early' : 'centered';
    var pass = onsetTimes.length > 0 && hits.length / onsetTimes.length >= 0.75;
    var flawless = hits.length === onsetTimes.length && extra === 0;
    var msg = hits.length + ' of ' + onsetTimes.length + ' notes on time' + (extra ? ', ' + extra + ' extra tap' + (extra > 1 ? 's' : '') : '') + '. ';
    if (flawless) msg += 'Flawless!';
    else if (pass) msg += 'Passed. ' + (tendency === 'centered' ? 'Your timing is nicely centered.' : 'You tend to tap a little ' + tendency + '.');
    else msg += (hits.length === 0 ? 'Try the Listen button first, then tap with the clicks.' : 'You tend to tap ' + (tendency === 'centered' ? 'unevenly' : 'a little ' + tendency) + '. Try a slower tempo; it counts just the same.');
    return { grades: grades, hits: hits.length, extra: extra, pass: pass, flawless: flawless, tendency: tendency, avgOffset: avg, message: msg };
  }

  // ------------------------------------------------------------ C5 Scale Stairs (and M3 Minor Moods)
  var MAJOR_STEPS = [2, 2, 1, 2, 2, 2, 1];
  var SCALE_ROOTS = [60, 62, 63];
  var SCALE_TYPES = {
    major: { id: 'major', label: 'major', steps: MAJOR_STEPS, roots: SCALE_ROOTS },
    minor: { id: 'minor', label: 'minor', steps: [2, 1, 2, 2, 1, 2, 2], roots: [64, 62, 60] }
  };
  function scaleNotes(root, type) {
    var out = [root];
    SCALE_TYPES[type || 'major'].steps.forEach(function (s) { out.push(out[out.length - 1] + s); });
    return out;
  }
  function majorScale(root) { return scaleNotes(root, 'major'); }
  function spellScale(root, type) {
    var pc = T.mod12(root); var rn = T.rootName(pc, type || 'major'); var li = T.LETTERS.indexOf(rn[0]);
    return scaleNotes(root, type).map(function (m, k) { return k === 0 || k === 7 ? rn : T.spellWithLetter(li + k, m); });
  }
  /** index = position of the note being asked for (1..7). */
  function checkScaleStep(root, index, played, type) {
    var scale = scaleNotes(root, type); var names = spellScale(root, type);
    var prev = scale[index - 1]; var want = scale[index]; var step = SCALE_TYPES[type || 'major'].steps[index - 1];
    var stepWord = step === 2 ? 'a whole step (2 keys)' : 'a half step (1 key)';
    if (played === want) return { correct: true, message: (step === 2 ? 'Whole' : 'Half') + ' step up to ' + names[index] + '.' };
    if (played === prev) return { correct: false, message: 'That is ' + names[index - 1] + ', the note you are standing on. Climb ' + stepWord + ' up.' };
    var d = played - prev;
    return { correct: false, message: 'From ' + names[index - 1] + ' the recipe says ' + stepWord + ' up, to ' + names[index] + '. You moved ' + (d > 0 ? T.halfSteps(d) + ' up' : T.halfSteps(-d) + ' down') + '.' };
  }

  // ------------------------------------------------------------ C6 Song Builder
  var DEGREES = [
    { num: 'I', semis: 0, quality: 'major' }, { num: 'ii', semis: 2, quality: 'minor' }, { num: 'iii', semis: 4, quality: 'minor' },
    { num: 'IV', semis: 5, quality: 'major' }, { num: 'V', semis: 7, quality: 'major' }, { num: 'vi', semis: 9, quality: 'minor' }
  ];
  var SONG_KEYS = [{ pc: 0, name: 'C' }, { pc: 7, name: 'G' }, { pc: 5, name: 'F' }];
  var SONG_ROUNDS = [
    { name: 'The classic', numerals: ['I', 'IV', 'V', 'I'] },
    { name: 'The pop progression', numerals: ['I', 'V', 'vi', 'IV'] },
    { name: 'Your own song', numerals: null }
  ];
  function diatonic(keyPc, num) {
    var d = DEGREES.filter(function (x) { return x.num === num; })[0];
    var root = T.mod12(keyPc + d.semis);
    return { num: num, rootPc: root, quality: d.quality, name: T.chordName(root, d.quality), spelled: T.spellTriad(root, d.quality) };
  }
  function numeralOf(keyPc, id) {
    if (!id || id.kind !== 'triad') return null;
    var hit = DEGREES.filter(function (d) { return T.mod12(keyPc + d.semis) === id.rootPc && d.quality === id.quality; })[0];
    return hit ? hit.num : null;
  }
  function checkSongChord(keyPc, num, selection) {
    var t = diatonic(keyPc, num);
    var res = checkOrder({ root: t.rootPc, quality: t.quality }, selection);
    if (res.correct) res.message = num + ' in this key is ' + t.name + ' (' + t.spelled.join('-') + ').';
    return res;
  }
  /** Compose round: slot = index 0..3 being filled. */
  function checkCompose(keyPc, slot, selection) {
    var id = T.identify(selection);
    var keyName = T.rootName(keyPc, 'major');
    if (id.kind !== 'triad') return { accepted: false, chord: id, message: 'Build a three-note chord from one of the chord cards.' };
    var num = numeralOf(keyPc, id);
    if (!num) return { accepted: false, chord: id, message: id.name + ' is not one of the six chords in ' + keyName + ' major. Try one of the cards.' };
    if (slot === 0 && num !== 'I') return { accepted: false, chord: id, message: 'Songs usually start at home. Begin with I: ' + diatonic(keyPc, 'I').name + '.' };
    if (slot === 3 && num !== 'I') return { accepted: false, chord: id, message: 'Nice chord, but bring it home: end on I, ' + diatonic(keyPc, 'I').name + '.' };
    return { accepted: true, num: num, chord: id, message: num + ': ' + id.name + '.' };
  }

  // ------------------------------------------------------------ E5 Rhythm Match
  var RM_BASE = [
    ['quarter', 'quarter', 'half'], ['half', 'quarter', 'quarter'], ['quarter', 'eighth', 'eighth', 'quarter', 'quarter'],
    ['eighth', 'eighth', 'quarter', 'half'], ['quarter', 'quarterRest', 'quarter', 'quarter'], ['dottedHalf', 'quarter'],
    ['quarter', 'eighth', 'eighth', 'eighth', 'eighth', 'quarter'], ['half', 'quarterRest', 'eighth', 'eighth']
  ];
  function mutateRhythm(rng, items) {
    var ops = [];
    items.forEach(function (id, i) {
      if (id === 'quarter') { ops.push(function (a) { a.splice(i, 1, 'eighth', 'eighth'); }); ops.push(function (a) { a[i] = 'quarterRest'; }); }
      if (id === 'quarterRest') ops.push(function (a) { a[i] = 'quarter'; });
      if (id === 'half') ops.push(function (a) { a.splice(i, 1, 'quarter', 'quarter'); });
      if (id === 'eighth' && items[i + 1] === 'eighth') ops.push(function (a) { a.splice(i, 2, 'quarter'); });
      if (id === 'quarter' && items[i + 1] === 'quarter') ops.push(function (a) { a.splice(i, 2, 'half'); });
    });
    var a = items.slice();
    if (ops.length) T.pick(rng, ops)(a);
    return a;
  }
  function makeRhythmMatchRound(rng, n) {
    var right = T.pick(rng, RM_BASE).slice();
    var cards = [right];
    for (var tries = 0; cards.length < 3 && tries < 60; tries++) {
      var m = mutateRhythm(rng, T.pick(rng, cards));
      if (T.measureTotal(m) === 4 && !cards.some(function (c) { return sameSeq(c, m); })) cards.push(m);
    }
    cards = T.shuffle(rng, cards);
    var letters = ['A', 'B', 'C'];
    var idx = cards.indexOf(right);
    return { cards: cards, answer: letters[idx], options: letters.slice(0, cards.length), tempo: 80 + Math.min(n, 4) * 10 };
  }
  function rhythmWords(items) { return items.map(function (id) { return lower(T.DURATIONS[id].short); }).join(', '); }
  function checkRhythmMatch(round, answer) {
    var correct = answer === round.answer;
    var right = round.cards[round.options.indexOf(round.answer)];
    return {
      correct: correct, done: true,
      message: (correct ? 'Yes: card ' : 'It was card ') + round.answer + ' (' + rhythmWords(right) + ').' + (correct ? '' : ' Listen for where the long notes ring and where the quick ones bunch up.')
    };
  }

  // ------------------------------------------------------------ E6 Home Base
  var HOME_VOICING = { I: [60, 64, 67], IV: [60, 65, 69], V: [59, 62, 67], vi: [60, 64, 69] };
  var HOME_NAMES = { I: 'C major', IV: 'F major', V: 'G major', vi: 'A minor' };
  function makeHomeRound(rng, n) {
    if (n < 3) {
      var ending = rng() < 0.5 ? 'I' : T.pick(rng, ['V', 'vi', 'IV']);
      return { type: 'finished', chords: ['I', 'IV', 'V', ending], ending: ending, answer: ending === 'I' ? 'home' : 'away', options: ['home', 'away'] };
    }
    var e = T.pick(rng, ['I', 'IV', 'V', 'vi']);
    var mid = T.pick(rng, [['I', 'IV', 'V'], ['I', 'vi', 'V'], ['I', 'ii', 'V']]);
    return { type: 'which', chords: mid.concat([e]), ending: e, answer: e, options: ['I', 'IV', 'V', 'vi'] };
  }
  var HOME_WHY = {
    I: 'It ended on I (C major), the home chord. That settled feeling is called resolution.',
    V: 'It ended on V (G major). V leans back toward home, so it sounds unfinished, like a question.',
    vi: 'It ended on vi (A minor). Expecting home and landing on vi is a deceptive cadence: close to home, but a surprise.',
    IV: 'It ended on IV (F major). It floats, as if the song wants to keep going.'
  };
  function checkHome(round, answer) {
    var correct = answer === round.answer;
    return { correct: correct, done: true, message: (correct ? 'Yes! ' : 'Not quite. ') + HOME_WHY[round.ending] };
  }

  // ================================================================ Melody Lab
  // Every target stays inside C4–E5 (60–76) so it fits the smallest (phone) keyboard.
  var MELODY_HI = 76;
  var WHITE_KEYS = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
  var ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth'];
  function nth(n) { return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'); }
  function whitesUpTo(hi) { return WHITE_KEYS.filter(function (m) { return m <= Math.min(hi || MELODY_HI, MELODY_HI); }); }
  /** Letter position on the staff for any key (black keys spelled as sharps). */
  function stepOf(midi) { return T.staffStep(midi, T.pcName(midi)); }
  /** Where a note sits on the treble staff, in words. */
  function staffPlace(midi) {
    var s = stepOf(midi);
    if (s === -2) return 'on the short ledger line below the staff';
    if (s === -1) return 'just below the staff';
    if (s >= 0 && s <= 8) return s % 2 === 0 ? 'on the ' + ORDINAL[s / 2] + ' line from the bottom' : 'in the ' + ORDINAL[(s - 1) / 2] + ' space from the bottom';
    if (s === 9) return 'just above the staff';
    return s > 9 ? 'above the staff' : 'below the staff';
  }

  // ---- M1 Staff Spotter
  function staffTargets(rng, hi) { return T.shuffle(rng, whitesUpTo(hi)).slice(0, 6); }
  function checkStaffRead(target, midi) {
    var name = T.noteName(target);
    if (midi === target) return { correct: true, message: 'Yes! ' + name + ' sits ' + staffPlace(target) + '.' };
    if (T.mod12(midi) === T.mod12(target)) return { correct: false, message: 'Right letter, wrong octave. The staff shows ' + name + ', ' + (midi < target ? 'higher' : 'lower') + ' than the one you played.' };
    if (T.isBlack(midi)) return { correct: false, message: 'That is a black key. A note with no sharp or flat sign in front of it is a white key.' };
    var d = stepOf(target) - stepOf(midi);
    return { correct: false, message: 'That is ' + T.noteName(midi) + '. The staff note sits ' + staffPlace(target) + ', ' + Math.abs(d) + (Math.abs(d) === 1 ? ' letter ' : ' letters ') + (d > 0 ? 'higher.' : 'lower.') };
  }

  // ---- M2 Steps and Leaps
  /** Three 5-note melodies on white keys: steps only, then one leap, then two leaps. */
  function melodyRounds(rng, hi) {
    var keys = whitesUpTo(hi);
    return [0, 1, 2].map(function (leaps) {
      for (var tries = 0; tries < 200; tries++) {
        var moves = [0, 1, 2, 3].map(function () { return rng() < 0.5 ? 1 : -1; });
        if (leaps === 0 && rng() < 0.5) moves[T.randInt(rng, 1, 3)] = 0;
        var spots = T.shuffle(rng, [0, 1, 2, 3]).slice(0, leaps);
        spots.forEach(function (i) { moves[i] = (rng() < 0.5 ? 1 : -1) * T.randInt(rng, 2, leaps === 2 ? 4 : 3); });
        var idx = T.randInt(rng, 0, keys.length - 1); var path = [idx]; var ok = true;
        moves.forEach(function (mv) { idx += mv; if (idx < 0 || idx >= keys.length) ok = false; path.push(idx); });
        if (ok) return path.map(function (i) { return keys[i]; });
      }
      return [64, 65, 67, 65, 64];
    });
  }
  /** "step up", "leap down (a 4th)", "repeat" between two notes. */
  function moveName(a, b) {
    var d = stepOf(b) - stepOf(a);
    if (d === 0) return a === b ? 'repeat' : 'move';
    var dir = d > 0 ? ' up' : ' down';
    return Math.abs(d) === 1 ? 'step' + dir : 'leap' + dir + ' (a ' + nth(Math.abs(d) + 1) + ')';
  }
  function checkMelodyNote(mel, i, midi) {
    var want = mel[i]; var name = T.noteName(want);
    if (midi === want) return { correct: true, message: i === 0 ? 'Yes, ' + name + '.' : cap(moveName(mel[i - 1], want)) + ' to ' + name + '.' };
    return { correct: false, message: 'That is ' + T.noteName(midi) + '. Note ' + (i + 1) + ' is ' + name + (i > 0 ? ', a ' + moveName(mel[i - 1], want) + ' from ' + T.noteName(mel[i - 1]) : ', ' + staffPlace(want)) + '.' };
  }
  /** Counts the steps and leaps in a melody (white keys). */
  function melodyShape(midis) {
    var out = { steps: 0, leaps: 0, repeats: 0 };
    for (var i = 1; i < midis.length; i++) {
      var d = Math.abs(stepOf(midis[i]) - stepOf(midis[i - 1]));
      if (d === 0) out.repeats++; else if (d === 1) out.steps++; else out.leaps++;
    }
    return out;
  }

  // ---- M4 Key Signatures
  var SHARP_ORDER = [6, 1, 8, 3, 10, 5, 0];   // F♯ C♯ G♯ D♯ A♯ E♯ B♯
  var FLAT_ORDER = [10, 3, 8, 1, 6, 11, 4];   // B♭ E♭ A♭ D♭ G♭ C♭ F♭
  var KEY_SIGS = {
    G: { key: 'G', pc: 7, type: 'sharp', count: 1 }, F: { key: 'F', pc: 5, type: 'flat', count: 1 },
    D: { key: 'D', pc: 2, type: 'sharp', count: 2 }, Bb: { key: 'B' + T.FLAT, pc: 10, type: 'flat', count: 2 },
    A: { key: 'A', pc: 9, type: 'sharp', count: 3 }, Eb: { key: 'E' + T.FLAT, pc: 3, type: 'flat', count: 3 }
  };
  function sigAccidentals(sig) {
    return (sig.type === 'sharp' ? SHARP_ORDER : FLAT_ORDER).slice(0, sig.count).map(function (pc) {
      return { pc: pc, name: sig.type === 'sharp' ? T.SHARP_NAMES[pc] : T.FLAT_NAMES[pc] };
    });
  }
  function sigWords(sig) { return sig.count + ' ' + sig.type + (sig.count === 1 ? '' : 's'); }
  /** Four rounds: a one-accidental key, a two, the other one, then a three. */
  function keySigRounds(rng) {
    var ones = T.shuffle(rng, ['G', 'F']);
    return [ones[0], T.pick(rng, ['D', 'Bb']), ones[1], T.pick(rng, ['A', 'Eb'])].map(function (k) { return KEY_SIGS[k]; });
  }
  /** Phase 1: find each altered note. found = pcs already found. */
  function checkSigNote(sig, found, midi) {
    var acc = sigAccidentals(sig); var pc = T.mod12(midi);
    var hit = acc.filter(function (a) { return a.pc === pc; })[0];
    if (hit) {
      if (found.indexOf(pc) >= 0) return { status: 'repeat', message: 'You already found ' + hit.name + '.' };
      return { status: 'found', message: hit.name + ' is in the key signature: every ' + hit.name[0] + ' in this key is played as ' + hit.name + '.' };
    }
    var letterHit = acc.filter(function (a) { return a.name[0] === T.pcName(midi)[0] && !T.isBlack(midi); })[0];
    if (letterHit) return { status: 'wrong', message: 'That is plain ' + T.pcName(midi) + '. The key signature turns it into ' + letterHit.name + ', the black key just ' + (sig.type === 'sharp' ? 'to its right.' : 'to its left.') };
    return { status: 'wrong', message: T.keyLabel(pc) + ' is not changed by this key signature. Look at the ' + sig.type + 's on the staff: ' + listWords(acc.map(function (a) { return a.name; })) + '.' };
  }
  /** Phase 2: play the home note of the key. */
  function checkKeyHome(sig, midi) {
    var acc = sigAccidentals(sig); var last = acc[acc.length - 1];
    var rule = sig.type === 'sharp'
      ? 'In a major key the last sharp (' + last.name + ') is the leading tone, the 7th note, so home is the next note up, a half step above it.'
      : sig.count === 1 ? 'For major keys, one flat means F major.' : 'For major keys with flats, home is the next-to-last flat (' + acc[acc.length - 2].name + ').';
    if (T.mod12(midi) === sig.pc) return { correct: true, message: 'Yes! The major key with ' + sigWords(sig) + ' is ' + sig.key + ' major. ' + rule };
    return { correct: false, message: T.keyLabel(T.mod12(midi)) + ' is not the home note of the major key here. ' + rule };
  }

  // ---- M5 Finish the Tune
  var MAJOR_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
  function degreeMidi(tonic, d) { return tonic + 12 * Math.floor(d / 7) + MAJOR_OFFSETS[((d % 7) + 7) % 7]; }
  /** Seven notes in scale degrees (0 = tonic). The tune stops one note before home. */
  var TUNES = {
    C: { key: 'C', tonic: 60, home: [60, 72], melodies: [[0, 2, 4, 5, 4, 2, 1], [4, 3, 2, 3, 4, 4, 6]] },
    G: { key: 'G', tonic: 67, home: [67], melodies: [[0, 1, 2, 0, 4, 3, 1], [4, 2, 0, 1, 2, 1, -1]] },
    F: { key: 'F', tonic: 65, home: [65], melodies: [[4, 3, 2, 1, 2, 3, -1], [0, 2, 4, 2, 3, 2, 1]] },
    D: { key: 'D', tonic: 62, home: [62, 74], melodies: [[0, 2, 4, 6, 4, 5, 6], [4, 3, 2, 1, 2, 3, 1]] }
  };
  function tuneRounds(rng) {
    return T.shuffle(rng, ['C', 'G', 'F', 'D']).map(function (k) {
      var t = TUNES[k]; var degs = T.pick(rng, t.melodies);
      var notes = degs.map(function (d) { return degreeMidi(t.tonic, d); });
      var last = notes[notes.length - 1];
      var home = t.home.slice().sort(function (a, b) { return Math.abs(a - last) - Math.abs(b - last); })[0];
      return { key: t.key, tonicPc: T.mod12(t.tonic), notes: notes, home: home };
    });
  }
  /** What M5 plays, in seconds from now: the home (I) chord sets the key by ear, then the unfinished tune. */
  function tunePlan(tune) {
    var r = 48 + tune.tonicPc; if (r > 54) r -= 12;
    var plan = [{ type: 'chord', time: 0, midis: [r, r + 4, r + 7] }];
    tune.notes.forEach(function (m, i) { plan.push({ type: 'note', time: 1.1 + i * 0.42, midi: m }); });
    return plan;
  }
  function checkFinish(tune, midi) {
    var pc = T.mod12(midi); var deg = MAJOR_OFFSETS.indexOf(T.mod12(pc - tune.tonicPc));
    var name = T.pcName(midi, tune.key === 'F' ? 'flat' : null);
    var last = tune.notes[tune.notes.length - 1];
    if (deg === 0) return { correct: true, byStep: Math.abs(midi - last) <= 2, message: 'Home! ' + tune.key + ' is the tonic of ' + tune.key + ' major, so the tune sounds finished.' };
    if (deg < 0) return { correct: false, message: name + ' is outside ' + tune.key + ' major, so it sounds sour here. Try another note.' };
    if (deg === 2 || deg === 4) return { correct: false, message: name + ' is the ' + nth(deg + 1) + ' of the scale. It belongs to the home chord, so it sounds calm, but open, like a comma rather than a full stop. Keep looking for home.' };
    if (deg === 6) return { correct: false, message: name + ' is the leading tone: it leans hard toward home, just a half step away.' };
    return { correct: false, message: name + ' belongs to the key but does not sound finished. The home note shares its name with the key.' };
  }

  // ---- M6 Melody Maker
  var COMPOSE_ROUNDS = [
    { name: 'Melody 1', numerals: ['I', 'IV', 'V', 'I'] },
    { name: 'Melody 2', numerals: ['I', 'vi', 'V', 'I'] }
  ];
  /** slot = 0..7: two notes per chord; even slots land on the beat. */
  function checkComposeNote(keyPc, numerals, slot, midi) {
    var ch = diatonic(keyPc, numerals[Math.floor(slot / 2)]);
    var pc = T.mod12(midi); var keyName = T.rootName(keyPc, 'major');
    var inChord = T.triadPcs(ch.rootPc, ch.quality).indexOf(pc) >= 0;
    var inKey = MAJOR_OFFSETS.indexOf(T.mod12(pc - keyPc)) >= 0;
    var name = T.pcName(pc);
    if (!inKey) return { accepted: false, message: name + ' is outside ' + keyName + ' major. Stay on the notes of the ' + keyName + ' major scale' + (keyName === 'C' ? ': the white keys.' : '.') };
    if (slot === 7 && pc !== T.mod12(keyPc)) return { accepted: false, message: 'Bring it home: the last note should be ' + keyName + ', the tonic.' };
    if (slot % 2 === 0 && !inChord) return { accepted: false, message: name + ' clashes with ' + ch.name + ' on the beat. Use one of its notes: ' + listWords(ch.spelled) + '.' };
    return {
      accepted: true, chordTone: inChord,
      message: slot === 7 ? 'Home on ' + keyName + '. Ending on the tonic makes this phrase sound finished!' : inChord ? name + ' fits ' + ch.name + '.' : name + ' is outside ' + ch.name + ', which is fine between beats. If you stepped to it, step on to a chord note in the same direction and it becomes a passing note.'
    };
  }
  /** Indexes of true passing notes: an off-beat note outside its chord, reached and left by step in one direction. */
  function passingNotes(keyPc, numerals, midis) {
    var out = [];
    for (var i = 1; i + 1 < midis.length; i += 2) {
      var ch = diatonic(keyPc, numerals[Math.floor(i / 2)]);
      if (T.triadPcs(ch.rootPc, ch.quality).indexOf(T.mod12(midis[i])) >= 0) continue;
      var a = stepOf(midis[i]) - stepOf(midis[i - 1]); var b = stepOf(midis[i + 1]) - stepOf(midis[i]);
      if (Math.abs(a) === 1 && a === b) out.push(i);
    }
    return out;
  }

  // ---- Daily Experiment staff puzzle
  function makeStaffRound(rng) {
    var target = T.pick(rng, WHITE_KEYS.concat([77, 79]));
    var letter = T.pcName(target);
    var others = T.shuffle(rng, T.LETTERS.filter(function (l) { return l !== letter; })).slice(0, 3);
    return { midi: target, answer: letter, options: T.shuffle(rng, others.concat([letter])) };
  }
  function checkStaffName(round, answer) {
    var correct = answer === round.answer;
    return { correct: correct, done: true, message: (correct ? 'Yes! ' : 'It was ' + round.answer + '. ') + T.noteName(round.midi) + ' sits ' + staffPlace(round.midi) + '.' };
  }

  return {
    LABS: LABS, LIST: LIST, get: get, byLab: byLab, nextInLab: nextInLab,
    GRID_ROWS: GRID_ROWS, emptyPattern: emptyPattern, checkGrid: checkGrid, checkR1: checkR1, checkR2: checkR2,
    checkBuilder: checkBuilder, checkR3: checkR3, checkR4: checkR4, isRest: isRest,
    noteHuntTargets: noteHuntTargets, checkNoteHunt: checkNoteHunt,
    LADDER: LADDER, intervalRounds: intervalRounds, checkInterval: checkInterval,
    checkMajorRecipe: checkMajorRecipe, makeOrders: makeOrders, checkOrder: checkOrder,
    PITCH_GAPS: PITCH_GAPS, makePitchRound: makePitchRound, checkPitch: checkPitch,
    makeMoodRound: makeMoodRound, checkMood: checkMood,
    EAR_INTERVALS: EAR_INTERVALS, intervalOptionsFor: intervalOptionsFor, weightedInterval: weightedInterval, makeIntervalEarRound: makeIntervalEarRound, checkIntervalEar: checkIntervalEar,
    DIFF_SIZES: DIFF_SIZES, makeDiffRound: makeDiffRound, checkDiff: checkDiff,
    ECHO_POOL: ECHO_POOL, patternFrom: patternFrom, echoRounds: echoRounds, compareEcho: compareEcho,
    TAP_POOL: TAP_POOL, tapRounds: tapRounds, onsets: onsets, judgeTaps: judgeTaps, TAP_PERFECT: TAP_PERFECT, TAP_GOOD: TAP_GOOD,
    MAJOR_STEPS: MAJOR_STEPS, SCALE_ROOTS: SCALE_ROOTS, SCALE_TYPES: SCALE_TYPES, scaleNotes: scaleNotes, majorScale: majorScale, spellScale: spellScale, checkScaleStep: checkScaleStep,
    MELODY_HI: MELODY_HI, staffPlace: staffPlace, staffTargets: staffTargets, checkStaffRead: checkStaffRead,
    melodyRounds: melodyRounds, moveName: moveName, checkMelodyNote: checkMelodyNote, melodyShape: melodyShape,
    KEY_SIGS: KEY_SIGS, sigAccidentals: sigAccidentals, sigWords: sigWords, keySigRounds: keySigRounds, checkSigNote: checkSigNote, checkKeyHome: checkKeyHome,
    TUNES: TUNES, degreeMidi: degreeMidi, tuneRounds: tuneRounds, tunePlan: tunePlan, checkFinish: checkFinish,
    COMPOSE_ROUNDS: COMPOSE_ROUNDS, checkComposeNote: checkComposeNote, passingNotes: passingNotes, makeStaffRound: makeStaffRound, checkStaffName: checkStaffName,
    DEGREES: DEGREES, SONG_KEYS: SONG_KEYS, SONG_ROUNDS: SONG_ROUNDS, diatonic: diatonic, numeralOf: numeralOf, checkSongChord: checkSongChord, checkCompose: checkCompose,
    RM_BASE: RM_BASE, mutateRhythm: mutateRhythm, makeRhythmMatchRound: makeRhythmMatchRound, checkRhythmMatch: checkRhythmMatch, rhythmWords: rhythmWords,
    HOME_VOICING: HOME_VOICING, HOME_NAMES: HOME_NAMES, makeHomeRound: makeHomeRound, checkHome: checkHome,
    util: { listWords: listWords, article: article }
  };
});
