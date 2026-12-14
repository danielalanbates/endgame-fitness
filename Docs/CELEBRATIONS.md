# Joyful, fast XP rewards (7.27.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel: "Getting exp needs to be more joyous and celebratory but still a fast processs"

## What a player sees

| Moment | Look | Sound (Hz) | Buzz |
|---|---|---|---|
| A set is ticked | "+53 XP" bubble floats up from the ✓ box, 5 to 8 sparkles | two notes on a rising scale | none |
| Combo x2 or x3 (sets back to back) | warm orange-pink bubble, "Combo x2", 9 sparkles | three rising notes, one step higher per combo level (up to three steps) | short |
| Combo x4 and up | gold bubble with stars, "🔥 Combo x4", 14 sparkles | three rising notes, highest step | pattern |
| Last set of an exercise | gold bubble with stars, "Exercise complete!" (plus the combo), 14 sparkles | four quick notes: 784, 988, 1175, 1568 | pattern |
| Workout finished | confetti, stat tiles pop in, "+197 XP" counts up from 0 | fanfare: 523, 659, 784, 1047 then a chord 1047, 1319, 1568 | pattern |
| Level up | card bounces in with a glow, bigger confetti | longer fanfare (6 notes and a 3-note chord) | longer pattern |
| Quest reward claimed | same bubble as a set, no header count-up | two notes | none |

The XP number in the workout header (`#xpChip .xpnum`) bounces and counts up to its new value after each tick.

## Fast, and never in the way (rules held by `tests/celebrate.test.mjs`)

- A set's effect is at most 900 ms (`MAX_SET_MS`); notes end by 0.6 s; confetti at most 2.4 s (`MAX_FINISH_MS`); the count-up at most 900 ms (`countMs`).
- The effects layer `#joy` is `pointer-events: none`, so nothing waits on an animation: the next ✓ box, Done and Close work immediately.
- Only `transform` and `opacity` are animated. At most 160 elements are in the layer at once, so hammering the ✓ box cannot pile up. Every element has a back-up timer that removes it.
- The bubble is measured after it is added and kept fully on the screen (the ✓ box is at the right edge).
- Effects are seeded (`sparksPlan`, `confettiPlan`), so the tests can check bounds and the look repeats nothing it does not need to.

## Never in the way of a result (7.27.1)

- Effects are decoration. Every exported effect in `joy.mjs` goes through `safely()`, so if sound, animation or layout fails on some phone the error is swallowed. `toggleSet` saves and redraws after the pop; a throw there once could have left a tick unsaved and the box unticked. The sound and the buzz are wrapped separately, so a failed sound still shows the picture.
- Numbers and cards are never started from invisible. `joyIn` and `joyPop` only move (slide and scale); the summary tiles are readable on the first frame. `countUp` has a back-up timer so a paused or slow screen still ends on the real number.
- Tests: `tests/e2e/port.e2e.mjs` ("if a celebration breaks on someone's phone...") breaks audio, animation and layout on purpose and checks the set is ticked, saved after a reload, and the summary and history are right. Keep that test passing when you add an effect.

## Settings and accessibility

| Setting | Key | Default | Does |
|---|---|---|---|
| XP pop-ups and sparkles | `xpPopups` | on | everything visual above; off means no bubble, sparkles, confetti or sound for sets |
| Celebration sounds | `joySound` | on (unless `false`) | the notes and fanfares; off keeps the visuals |
| Vibration (phones) | `vibration` | on | buzz for combos and bigger, and the finish and level-up |

- "Reduce motion" (or no Web Animations support): nothing flies; the old plain "+53 XP · Combo x2" notice shows and the header number just changes.
- `#joy-live` is an `aria-live` region, so screen readers hear the XP. Everything is added with `textContent`, never `innerHTML`.
- No buzz is attempted before the first tap on the page (`navigator.userActivation`); browsers refuse and log a warning otherwise.

## Where it lives

- `Web/local-app/celebrate.mjs`: pure rules. `setCheer({gain, combo, exerciseDone})` picks the tier, label, sparkle count and sound; `toneFor(cue, step)` lists the notes; `sparksPlan`, `confettiPlan`, `countMs`, `countValue` are the plans. All notes sit on one scale (`LADDER`), so streaks sound musical, not random.
- `Web/local-app/joy.mjs`: draws it. `cheerSet` (called from `toggleSet` and `claimQuest`), `confetti`, `countUp`, `bumpXpCounter`, `celebrateSheet`; the last two run in `onAfterRender` and celebrate each summary or level-up once.
- `style.css`: the "Rewards" block (`#joy`, `.joy-xp`, `.joy-spark`, `.joy-conf`, `.joy-in`, keyframes). Entrance animations are inside `prefers-reduced-motion: no-preference`.
- Sound goes through the shared `sound.mjs` (`playTones`), the same audio setup as rest and Tabata timers.

## Not tested on a real phone

- Smoothness of confetti on an older phone, how the notes sound in a loud gym, and the buzz. Everything else (timings, caps, taps going through, settings, reduce-motion) is covered by the unit and browser tests.
