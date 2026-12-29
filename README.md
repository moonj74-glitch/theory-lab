# Theory Lab — v1.2

A standalone browser game for learning music theory by experimenting with sound.
Teens and adults, no musical training needed. No accounts, no network services, no paid APIs.
Every sound is synthesized live with the Web Audio API; all artwork is original inline SVG.

## Play

- **Easiest:** open `dist/theory-lab.html` (one self-contained file) in a browser.
- **From source:** serve the folder and open `index.html`, for example `python3 -m http.server 8000`, then visit http://localhost:8000.
- Tap **Power up the lab** to start sound (browsers, especially iPhone Safari, only allow audio after a tap).
  **Start without sound** runs the lab in visual mode.

## 1.2.10 (test version)

December 28, 2026. Claude, Opus 5.6 (claude-opus-5-6).

- Twenty-one of Perplexity's repairs (job 15), read and taken in: achievements and the last answer of a challenge are kept when the page closes at once, a first failed read is tried again, a full storage is tried again by itself, two tabs cannot both score the Daily, and many for the keyboard and screen readers. Not taken: its new offline update, because players would stay on the old version until every tab is closed.
- Music words corrected after its review: an interval played with doubled notes names the two notes that are counted (it could say "C4 to C5: 4 half steps"); C to E♭ is written as the minor third it is; the picture text for B♯ and C♭ has the right octave; "third" in place of "middle note" where a chord may be turned; a whole step is two half steps; six friendly chords in every major key; "or the same" when that is one of the answers.

## 1.2.9 (test version)

Two wordings that were left, found by Perplexity's independent review of 1.2.8 on December 27, 2026 (repaired by Claude, Opus 5.6, claude-opus-5-6). Only words change; what counts as right has not changed.

- Backbeat: a snare on beat 1 or 3 "bumps into the kick" only when a kick really is there. Without one, the guide says that the snare does not go on that beat here.
- Key Signatures: the right answer and the last cheer now say "major key" too, because a signature alone also fits the relative minor.

## 1.2.8 (test version, not published)

Six wordings that were not quite true, found by the fact check of December 26, 2026 (Claude, Opus 5.6, claude-opus-5-6). Only words change; what counts as right has not changed.

- Key Signatures: a signature alone does not say whether the key is major or its relative minor, so the task, the shortcuts and the answers now say "major key". Source: Open Music Theory, minor scales.
- Backbeat: the goal says that there is no snare on beats 1 and 3, as the check always wanted.
- Passing notes: the tip says that the note must also be reached by step. Source: Open Music Theory, embellishing tones.

## 1.2.7 (test version, not published)

The 16 findings of the paid code check of December 26, 2026 (Claude, Opus 5.6, claude-opus-5-6). The save format has not changed.

- **Nothing lost:** Mood Swing and Song Builder count as finished as soon as the last chord is right, so leaving during the closing song keeps the star. Settings and the Sandbox beat changed while the device was full are stored once there is room. Two tabs can no longer store a meter with another meter's beat.
- **Rewards:** a new rank and a new Sandbox sound are announced again.
- **Sound:** a restore or reset leaves a muted game muted, and the tap that wakes the sound after a phone call no longer mutes it.
- **Challenges:** the stairs show the scale just climbed until Next scale; Staff Spotter counts four in a row from the first clean note; a new key in Song Builder clears the old hint; the hidden melody stays open its full time; Tap Along takes Space and capital J and F, and judges a run at the speed it was played; Clear puts Play back; the measure builder keeps the keyboard's place; a backup file that can't be read says so.
- Tests: `tests/unit/paid-check.test.js` (2), `tests/browser/paid-check.js` (12). No test of its own: the hidden melody's time.

## 1.2.6 (published December 2026)

Four small remarks from a learner's look at 1.2.5 (Vibe, VCC-GAME-03). The save has not changed.

- "Next up" on the hub stays the same after a reload: the lab you finished in last is remembered in this browser, apart from the save, and forgotten with a reset.
- The start screen greets a returning player with their rank and stars. The screen itself stays, because a browser plays sound only after a tap.
- Steady Pulse says "and hear it play", since a loop that is already playing counts.
- On a phone the squares of the beat grid are wider.

## 1.2.5 (published December 25, 2026)

What the keyboard reaches no longer stops under the top bar (Shift+Tab in the notebook and the hub did). The bar's height is measured.
Test: `node tests/browser/top-bar.js` (7 checks; fails on 1.2.4).

## 1.2.4 (test version, not published)

The December 14 repairs of the public copy (its 1.2.1 to 1.2.3: gameplay, accessibility, quieter loops in a hidden tab, live refresh between tabs, a security rule for the page) are now in this source, together with the later save repairs. Where the two differed, the later save repairs stay: an unreadable save is set aside exactly and can be shown from the notice or Settings. Two repairs came out of joining them: the one-file build has its own security rule (the page's rule would have blocked it), and Interval Ladder's second bonus can be earned when the half-step counter is turned off before the first interval is built.

## What's in v1.2

| Station | Challenges (unlock in order) |
|---|---|
| Rhythm Lab (host: Tock) | R1 Steady Pulse · R2 Backbeat Boogie · R3 Fill the Beaker · R4 Waltz Machine · R5 Echo Beats · R6 Tap Along |
| Chord Lab (host: Octavia) | C1 Note Hunt · C2 Interval Ladder · C3 Major Recipe · C4 Mood Swing · C5 Scale Stairs · C6 Song Builder |
| Ear Lab (host: Echo) | E1 High or Low? · E2 Bright or Dark? · E3 Interval Detective · E4 Spot the Difference · E5 Rhythm Match · E6 Home Base |
| Melody Lab (host: Wren) | M1 Staff Spotter · M2 Steps and Leaps · M3 Minor Moods · M4 Key Signatures · M5 Finish the Tune · M6 Melody Maker |
| Sandbox | Free experiment: beat grid, keyboard with chord mode, chord pads, measure builder |
| Daily Experiment | Six mixed puzzles that change every day, with a day streak |
| Lab Notebook | Each challenge's lesson (unlocks when finished) plus a glossary |

- 24 challenges, each worth 1 star plus 2 bonus-goal stars (72 total). Mistakes are explained, never penalized.
- 8 ranks, 20 achievements, 5 instruments and 4 drum kits that unlock with stars. Replays generate new targets.
- Ear Lab and Daily visual mode draws every sound for players who can't use audio.
- Settings: volume, key labels, visual mode, larger text, reduced motion, Tap Along timing adjustment, backup and restore (with undo), reset progress.
- Gentle hints: after two misses in a keyboard challenge, the right key or chord glows.
- Controls: mouse, touch, and computer keys (A W S E D F T G Y H U J K … play C4 upward; Space/J/F tap in Tap Along; Tab/Enter/Space/Esc everywhere).
- Progress saves in `localStorage` on this device. When hosted on a website, the game installs to the home screen and works offline (manifest + service worker).

## Project layout

```
index.html            app shell
css/styles.css        all styles
js/theory.js          music theory core (pure)
js/challenges.js      challenge definitions + checking logic (pure)
js/progress.js        stars, ranks, unlocks, achievements (pure)
js/storage.js         save/load with validation and fallbacks
js/audio.js           Web Audio engine, sequencer, timeline
js/art.js             SVG characters, scenes, notation, diagrams
js/widgets.js         DOM helpers, beat grid, keyboard, measure builder
js/lab-*.js           Rhythm, Chord, Ear and Melody labs and the Sandbox
js/app.js             router, hub, menus, completion, daily, notebook, settings
js/pwa.js             registers the offline service worker (hosted builds only)
sw.js, manifest.webmanifest, icons/   install-to-home-screen package
tools/build.js        builds dist/theory-lab.html and dist/theory-lab-artifact.html
tests/unit/           Node unit tests (node:test, no dependencies)
tests/browser/run.js  Playwright end-to-end tests (Chromium)
```

## Develop and test

```
npm test               # unit tests (Node 18+)
npm run build          # writes dist/theory-lab.html and stamps sw.js, so installed games get the update
npm run test:browser   # end-to-end tests; needs Playwright + Chromium installed
node tests/browser/persistence.js   # saving, undo, backups and two open tabs
```

Browser tests write screenshots and `browser-results.json` to `test-output/`.
Add `?seed=123` to the URL for repeatable challenge targets.

## How progress is protected

- Two open tabs share one save. Progress from both is united, and a setting is stored only by the tab where it was changed.
- A reset or restore keeps a safety copy that includes what other tabs had saved. Older progress never joins the save again by itself.
- If the browser has no room, progress stays in the tab, the game says so, and closing asks first. It is stored as soon as there is room.
- Damaged saves and undo copies, and those from a newer version, are kept exactly as they were. Settings can show them. Fields this version does not know are carried along.
- Each save also leaves a short note under `theoryLab.save.v1.note.…` for a few seconds. If two tabs save in the same instant, either tab or the next visit repairs the save from the notes. The save key and format have not changed.

Limits: an older version open in another tab leaves no notes, so a save that crosses it can still lose progress. The same goes
for storage too full for a note. If two tabs change settings in the same instant, one change can be lost. Phones can close a tab
without asking. If a save crosses a reset and its tab closes at once, that last bit of progress may be missing from the safety
copy. Tested in Chromium only, not on a real iPhone.

## Hosting

Use GitHub Pages from this repository for web hosting.
