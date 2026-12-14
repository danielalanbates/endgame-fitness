# Rest timers (7.24.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Daniel (2026-12-13): "Certain exercises don't need a cooldown or rest between sets. And we need to make sure the timer goes off for rest between sets differently than it goes off between rest between exercises."

## What was wrong

- Only lifts, stability work and metcons carried a rest time. Warm-up drills, stretches, cardio, walks, power work and skill drills had none, so the app fell back to the 90 s default after **every** set of them (a 5-minute easy-cardio warm-up, then 90 s of "rest"; two stretches, 90 s each).
- Rest after the last set of an exercise was the same timer and the same sound as rest between sets, and one also started after the last set of the whole workout.
- The alert was one 0.2 s sine beep made by a new `AudioContext` created inside the timer callback. Phones keep an audio context created outside a tap silent, so the beep often never played.
- The countdown was a one-second `setInterval` decrement, so a phone that slept mid-rest never caught up.
- The bar was `position: sticky` but never stuck: `body { overflow-x: hidden }` made `<body>` a scroll container that never scrolls, so every sticky element (this bar and the phone sub-tab strip) stayed at the top of the page and scrolled out of sight. Fixed with `overflow-x: clip` (falls back to `hidden` in old browsers).

## Rules (all in `Web/local-app/rest-timer.mjs`, pure and unit-tested)

| Situation | Timer |
|---|---|
| Warm-up drill, ramp-up sets, stretch, cardio, walk, interval block, or anything the exercise library files under stretching or cardio | **None** between sets (`needsNoRest`) |
| Lift, power work | The program's rest for that exercise (`restSec`), else Settings "Rest between sets" (default 90 s) |
| Skill drill | 60 s |
| Stability / balance drill | 30 s |
| Metcon rounds | The block's own rest (unchanged) |
| Tick a set that is not the last of its exercise | **Set rest**: "Rest before set 2 of 3" |
| Tick the last set of an exercise and another exercise is open | **Exercise break**: the Settings "Rest between exercises" (default 60 s), or half the finished exercise's own rest if longer, never above 2 min. "Next exercise: X" |
| ... the next exercise is a warm-up, stretch, cardio or walk, or the finished one was easy | No break |
| Last exercise of the workout | No timer |
| Superset / giant set | No rest after the first member: a hand-off bar "Superset: go straight to X" (no countdown). The rest comes after the last member of the group |
| Player chose Off or a time in the exercise's ⋯ menu (`restOverride`) | That wins. Off also means no break after it |
| "Rest between exercises" set to 0, or "Rest timers during workouts" off | No breaks / no timers |

Superset members are carried into the open workout as `ex.superset` (`true` pairs up in order; a string label groups a giant set).

## Making the tap obvious (7.24.1)

- The ✓ box (`button.check`) shows a faint ✓ when empty, the set table has a DONE column label, and `nextTick()` rings the next box to tap (`.check.next`). `checkHint()` shows a "Tap the ✓ box" card above the first set until the first tick, for a player's first five workouts or until "Got it" (`settings.hintCheck = false`).
- `afterSet` returns a `reason` when no timer starts (`noRest`, `timerOff`, `last`, `easyNext`, `breakOff`); `noteFor(d)` turns it into a one-line pop-up so a warm-up tick never looks like a broken timer.

## How each rest ends

| | Sound | Buzz | Pop-up | Bar |
|---|---|---|---|---|
| Between sets | one 660 Hz beep | one 200 ms buzz | "🔁 Rest over: set 2 of 3" | purple, "⏱ Rest before set 2 of 3" |
| Between exercises | three rising beeps (523, 659, 784 Hz) | long pattern 200-100-200-100-450 ms | "➡️ Next up: X" | blue, "➡️ Next exercise: X" |

Both follow Settings "Vibration" and "Timer sounds (rest and Tabata)" (the old "Sound when rest ends"). One shared `AudioContext` is created and resumed on the tap that ticks the set. The countdown stores an end time and re-checks twice a second and when the app is shown again, so it is accurate after the phone sleeps (the alert itself cannot sound while the screen is locked: not fixable from a web page).

## Where

| Piece | File |
|---|---|
| Rules, alert patterns, labels | `Web/local-app/rest-timer.mjs` |
| Bar, timer, sound, ⋯ menu "Rest timer" field, `exRest` | `views-train.mjs` (`afterSetRest`, `startRest`, `restBar`, `restField`) |
| Settings fields and explanation | `app.mjs` (`exerciseRestSeconds`, default in `local-game.mjs`) |
| Styles (blue and green bars, pinned under the sub-tabs, `body` clip) | `style.css` |
| Tests | `tests/rest-timer.test.mjs`, e2e "rest timers" |

Program generation is unchanged, so `MODEL_VERSION` stays 7.

## Not done yet (next steps for a future AI)

1. Real-phone check: the sound unlock on iPhone Safari, vibration on Android, the bar under a notch, and a locked screen. Only a desktop browser emulating a phone was used, with sound and vibration recorded rather than heard.
2. A screen-locked alert needs notifications (permission and a service worker); not built.
3. Remember a player's per-exercise rest choice for next time (today `restOverride` lasts for that workout).
4. EMOM blocks still keep their own round timing. Tabata has its own built-in clock and beeps since 7.26.0 (`Docs/TABATA_TIMER.md`); EMOM and intervals could reuse it.
