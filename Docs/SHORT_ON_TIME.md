# Short on Time: today's workout, cut to its essentials

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://endgamefitness.app/ · Support: help@batesai.org

Daniel (2026-12-24): "on the workout screen i would like the user to be able to press a short on time button before they start their workout. it should reprogram just that days workout to be just the essentials and use time saving tacticks"

## What the player sees

1. **Short on Time** (clock icon) sits under **Start This Workout** on each day of the Workouts page that has not been done or started. It is not shown on a day that is already short or partly done.
2. A sheet asks **How much time do you have?** It offers 15, 20, 30 and 45 minutes, but only the ones that save at least 8 minutes against the day as planned. Each row says what that pick keeps: "Main lifts kept · 2 pairs · 3 moves left out · about 19 min". One row is marked **Suggested**: the largest choice at or under 55% of the planned minutes (about half), else the smallest. **Keep Full Workout** closes the sheet.
3. After a pick the day shows a **Short on Time · ~N min** tag, an **Undo** button and a **What changed** list ("Kept: … (today's main work)", which lifts are paired, shorter rests, fewer sets, "A shorter warm-up that keeps your ramp-up sets", "Left out today: …"). The day's minutes in its header and in the week's total use the short plan.
4. **Start This Workout** starts the short plan. **Undo** before starting puts the full day back.
5. **Two sessions today:** the pick covers the whole day, and the two sessions become **one block** (\"Legs + Pull · One block\") with a single **Start One Block** button. The sheet previews the merged block, the pick's minutes are the budget for the whole day, and the finished block marks both sessions done (the session names every entry it covered).

Only that day changes, and only today. The pick is stored as `t.shortOnTime = { date, dayIndex, workoutType, minutes, at }` and `pickFor` reads it only while `date` is today and the day matches. Nothing in the program, the generator or `MODEL_VERSION` changes; tomorrow the plan is as it was. The Program tab still shows the full plan.

## How the day is rebuilt (`short-on-time.mjs` `shortenDay`)

Lifting days, in this order:

1. **Main lifts** (`essential`) always stay. Every lift starts at 2 sets (fewer if planned fewer) and main lifts win back sets first as time allows, never past the planned count.
2. **Ramp-up sets** stay for every compound lift that keeps them in the plan, timed at 2 minutes. A heavy lift is never started cold. `ramp.mjs` still works out the ramp weights at the start.
3. **Other lifts**, in the plan's own order, while the day fits. Lifts are paired with `SP.pairUp` (push with pull, big lift with a small move, never two big leg lifts or lifts sharing a muscle), so two lifts share one rest. If the main lifts alone overflow, a third station joins a pair.
4. **Shorter rests** for a lift on its own (`shortRest`): myo or rest-pause 20 s, superset 60 s, core or carry 30 s, heavy compound 120 s, other compound 90 s, isolation 60 s.
5. **Shorter warm-up**: two drills (one at 20 minutes or less). The easy-cardio warm-up stays only from age 55 (2 minutes). A practice set stays.
6. **Power and conditioning** only when they fit whole. **One cooldown stretch** (mobility first) when there is room.
7. If still over the time: sets come off the last lift first, then whole lifts from the end (never the first lift).

Days without lifts keep the main piece and shorten it: a build-up warm-up of at most 3 minutes, then EMOM rounds and minutes, AMRAP minutes, interval rounds (at least 2) and cardio or walk minutes cut to fit. Tabata and chipper workouts stay as written. Mobility days use one set per drill while it fits.

`PM.dayPlan(program, dayIndex, week, { short })` and `PM.workoutPlan(t, dayIndex, now, { short })` take the minutes; the plan carries `short = { minutes, before, after, lines, left, paired }`. A short workout records `short` on `t.active`.

## Defaults (my call, Daniel's to overrule)

- Ask, don't guess: the player picks from 15, 20, 30 and 45 minutes, and the app suggests about half the planned time.
- A pick must save 8 minutes or more to be offered.
- A sweep over 150 random programs (seed 19, every choice) keeps every main lift; fewer than 2% of cases run over, by at most 2 minutes (a VO2max interval day at 15 minutes keeps its minimum two rounds). The sheet shows the real minutes.

## Tests

`Web/local-app/tests/short-on-time.test.mjs` (9): choices, pick and undo, main lifts and ramps kept, rests and set caps, input not changed, a cardio day, an EMOM day, `PM.dayPlan` short against full, and the sweep.

## Next pathways

- Remember the last pick and suggest it first.
- Offer the same trim from the Program tab and from a missed-day card.
- Let a short day count toward a lighter next session only if the player wants (today it changes nothing after the day).
- A real-phone check: sheet size, tags, the Undo button, a short workout started and finished.
