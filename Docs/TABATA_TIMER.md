# Tabata timer (7.26.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel: "The Tabata workout needs a Tabata timer built into it that has different tone beeps for different sections, and the amount of reps should just be like total reps or lowest and highest reps, something like that, because the user cannot put in reps for every single exercise or remember it."

## What a player sees

A Tabata block in a workout is one card: a big clock, **Start timer**, and a place for reps. No row per round.

| Part | Word | Box colour | Beep (Hz) | Buzz |
|---|---|---|---|---|
| Timer starts | GET READY (10 s) | yellow | one soft note, 523 | short |
| 3-2-1 before WORK | | | three short high ticks, 988 | tiny |
| Round 1 to 7 starts | WORK (20 s) | red | two rising beeps, 784 then 1319 (top one long) | long |
| 3-2-1 before REST or the end | | | three short low ticks, 392 | tiny |
| Rest starts | REST (10 s) | blue | two falling beeps, 523 then 330 | double |
| Round 8 starts | WORK, "last one!" | red | three quick high beeps, 1175, 1175, 1568 | pattern |
| Finished | DONE! | green | rising run, 523, 659, 784, 1047 | long pattern |

- Eight rounds of 20 s work and 10 s rest, with no rest after the last round (4:00 in all, get-ready included).
- A Tabata with two or more moves ("Tabata: Burpees, Air Squats") takes turns, one move per round; the clock line names the move that is up.
- **What the beeps mean** (a fold-out list on the card) lets the player hear every beep, so nobody has to learn them mid-workout. It plays even when sound is off.
- The colour and the big word change with each part, so the clock reads with the sound off, from across a room.
- Pause, Resume and Reset. The clock counts real time, so a phone that slept catches up on return (only beeps from the last 1.5 s are replayed). The screen is kept awake while it runs (Screen Wake Lock, where the browser has it).
- Sound and vibration follow Settings → "Vibration" and "Timer sounds (rest and Tabata)" (the old "Sound when rest ends" switch, same setting `restSound`). The card has its own Sound on/off button for the same setting.

## Reps: never one number per round

- **Total reps**, or the **lowest** and **highest** round (both needed). Total wins when given. From the lowest and highest the app uses the middle times the rounds done and says so ("≈ 88 reps"). A guess is fine.
- Behind the scenes the 8 rounds are still 8 sets (history, volume, XP and sync are unchanged); the total is spread over them so they add up exactly (`splitReps`: 100 over 8 = 13,13,13,13,12,12,12,12).
- Changing a number later is safe: `syncReps` backs out what it added before, so reps and XP are never counted twice.
- When the clock finishes, every round is logged for the player and the usual break before the next exercise starts. Reps can be added afterwards. A Tabata done without the timer logs with one tap ("Did it without the timer? Log it"). Pausing partway shows "Stop and log N rounds".

## Code map

| File | Job |
|---|---|
| `tabata-timer.mjs` | Pure: `buildPlan`, `stateAt`, `cuesBetween` (which beep falls in a window), `CUES`, `readout`, `repsTotal`, `splitReps`. Tests: `tests/tabata-timer.test.mjs`. |
| `views-tabata.mjs` | The card, the 200 ms clock loop (`tick`), the beeps, wake lock, logging (`logRounds`, `syncReps`) and the `tabata*` actions. State is `ui.tabata` (`id`, `offsetMs`, `startedAt`, `running`, `lastMs`); reps are saved on the exercise as `e.tabata = { total, low, high, counted, sent }`. |
| `sound.mjs` | The shared `AudioContext` and `playTones` (the rest timers use it too). Tones may set `type` and `gain`. |
| `views-train.mjs` | `metconCard` hands Tabata blocks to `tabataCard`; `ui.afterTabata` starts the break after a finished Tabata. |

Changing the 20/10/8 pattern: `buildPlan` already takes `{ prep, work, rest, rounds }`; the card uses the defaults and `e.sets.length` for rounds. The generator is unchanged (so `MODEL_VERSION` stays 7); the Tabata starting note comes from `prescribeSets`.

## Tested and not tested

- Unit tests: timing, the exact beep list (65 cues, 84 notes), no beep missed or doubled however the clock is read, reps rules.
- Browser test (390 px, touch, fake clock and fake speaker): a whole Tabata, every note in order, pause, colours, the auto-log, reps as a total and as lowest/highest without double counting, the break afterwards, silent mode.
- **Not tested on a real phone** (needs a person): that the beeps are heard on iPhone Safari (sound is unlocked on the Start tap), loud enough in a gym, and still sounding with the screen locked. A locked phone may stop the page's timers; the Wake Lock keeps the screen on to avoid that.

## Next steps for a future AI

1. Real-phone check of the sound, the buzz and the Wake Lock.
2. Remember a player's Tabata total as "last time" on the card.
3. Let a player pick other patterns (30/15, 40/20) from the card; `buildPlan` supports it, the card and `metconSets` assume 20/10.
4. EMOM and intervals blocks could use the same clock and beeps.

## Time-left colour (7.39.0)

WORK is green, then red for its last 10 seconds (with a white ring), instead of red the whole time; REST stays blue and GET READY yellow. Same rule as the exercise timers: `timeLeftLevel` in `tabata-timer.mjs`, `readout().left`, `data-left` on `.tabata`.
