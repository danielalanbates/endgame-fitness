# Exercise timer (7.28.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel: "It doesn't start a timer though when a user starts a timer exercise, which is needed."

Timed exercises (planks, holds, stretches, Zone 2 and other cardio blocks, interval sessions, AMRAP, EMOM) now have a **▶ Start** button and a timer. Tabata keeps its own card and timer (`Docs/TABATA_TIMER.md`). Logic is in `work-timer.mjs` (pure, tested); the bar, buttons and clock are in `views-work.mjs`.

## What a player sees

| Exercise | Button | What the timer does |
|---|---|---|
| Hold, stretch, cardio block (one set) | `▶ Start 25 min timer` (`▶ Start set 2 · 45 s` when there are several sets) | counts down the next unfinished set, then **ticks that set** (which starts the normal rest timer) |
| Interval session ("30 s hard / 30 s easy", "4 min hard / 3 min easy") | `▶ Start intervals · 8 × 30 s` | alternates hard and easy, ticks each set as its hard part ends, no rest timer between (the easy part is the rest) |
| AMRAP | `▶ Start 12 min AMRAP clock` | counts down; "Time! Log your rounds." Nothing is ticked for you |
| EMOM | `▶ Start 20 min EMOM clock` | 3-2-1 ticks, then two rising beeps at the start of every minute (7.39.0), "Minute 3 of 20 · moves"; the minutes stay yours to log |
| Hold or cardio with no target time, chipper | `▶ Start stopwatch` | counts up; Log writes the time; time cap beeps and logs |
| Warm-up drills done by reps ("Leg Swings (10 each leg)", ramp-up sets), Cat-Cow | none | the clock has nothing to say |
| Aerobic warm-ups ("Easy Cardio (Rower)") | `▶ Start 5 min timer` | timed |

While it runs a coloured bar is stuck to the top of the workout (inside `.timer-bars`, shared with the rest timer): word (GET READY, HOLD/STEADY/HARD, EASY), big clock, a line saying what and which set, a progress strip, **Pause**, and a sound switch. Paused: **Resume**, **Log 0:09** (steady/stopwatch: ticks the set with the time done; else **Stop**) and **Cancel**. Colours: yellow get ready, blue easy, green done. **Time left (7.39.0):** the hard/hold/steady part is green with plenty left, amber in the last stretch (the second half of the part, at most its last minute) and red for the last 10 seconds, with a white ring as a second sign; an EMOM does this every minute, a time-capped "for time" block counts to its cap, and a plain stopwatch (no cap) stays teal. `timeLeftLevel` in `tabata-timer.mjs`, `readout().left`, `data-left` on the bar. Daniel (2026-12-16): "Emoms and all times workouts need different colors to represent time left. Last 10 seconds should be red. Emoms should make sounds every minute".

## Beeps (same language as Tabata)

get-ready: one soft note (523), then 3-2-1 high ticks; hard/hold/GO: two rising beeps (784, 1319); last interval: three quick high beeps; 3-2-1 before the end of a hard part: low ticks; easy: two falling beeps (523, 330); **halfway** (blocks of 8 min or more): two soft notes (587, 740); **one minute left** (blocks of 3 min or more): three soft low notes (440); EMOM each minute: 3-2-1 high ticks (988), then two rising beeps (880, 1175) on the minute, same modest volume as the others (7.39.0; before it was one short beep with no warning); finished: rising run (523, 659, 784, 1047). Sound follows Settings → "Timer sounds (rest, Tabata and exercise timers)"; the buzz follows Vibration.

## Rules that matter

- Real time, not ticks: the clock is `offsetMs + (now - startedAt)`, so a phone that slept catches up. After a sleep only beeps no older than 1.5 s play.
- The timer is saved with the workout (`active.workTimer = { id, spec, offsetMs, startedAt, running, lastMs, ticked }`), so a reload resumes it and one that ended while the app was closed ticks its set when the app opens. The plan is rebuilt from `spec`; `spec` is plain data (see `timerSpec`).
- One timer at a time. Starting one clears the rest bar and resets a Tabata; starting a Tabata stops it (`ui.stopRest`, `ui.stopWork`). Starting another exercise's timer while one runs says so and does nothing.
- Auto-ticks go through `actions.toggleSet`, so XP, combos, folding a finished exercise and the rest timer all behave as if the player had tapped. The tick for all but the last interval is `_quiet` (no rest pop-up).
- If the player ticks every set by hand, the timer cancels itself.
- Not done: chaining all sets of a hold automatically, per-exercise target editing from the bar, a stopwatch for the chipper's movements, a real-phone sound and screen-lock check.
