# Workout polish (7.31.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel, Dec 15, 2026, after doing Day 3: a list of fourteen things that were unclear or missing on the workout screen and the Progress page. This page says how each one works now, so the next AI does not have to rediscover it. Pure logic is in small modules with tests (`tests/workout-polish.test.mjs`); screens are in `views-train.mjs`; browser checks are in `tests/e2e/port.e2e.mjs` (tests 52–59 screenshots).

## 1. Effort boxes are the only way to finish a set (`effort.mjs`, `effortCell` in `views-train.mjs`)

- "Take out the check mark": there is **no ✓ box any more** on any normal set. Lifts, timed holds, warm-up drills, ramp-up sets, skills, mobility and cardio rows all finish with the six boxes. Club-style blocks (EMOM, AMRAP, Tabata, chipper) keep their own round-by-round flow; `isRated(e)` is the single rule.
- **Reps in reserve (RIR) is the big number**, RPE is the small print: `5+ · 4 · 3 · 2 · 1 · 0` (RPE 5–10). Storage is unchanged: `set.rir = 10 − RPE`. The data attribute `data-r` still carries the RPE.
- Visual prompt: the set to do next has a purple ring that pulses (calm under "reduce motion"), a bobbing 👇 and the sentence "Finished? Tap how many reps you had left (RIR)". Warm-up and ramp-up rows use a smaller strip without the sentence. The first-workouts hint says the same in words.
- A finished set is a green pill, `2 RIR` (or `Done` when a timer finished it and nobody rated it). Tapping the pill takes the set back. To rate a timer-finished set, undo it and tap a box.
- Mobile label: the column header is "RIR" and the chip says "Target: 2 RIR" (it used to say "number in reserve" and got cut off).

## 2. A set always pops and sounds (`celebrate.mjs`, `joy.mjs`, `toggleSet`)

- Cause of "sometimes": `cheerSet` returned early whenever the set earned 0 XP (timed sets, warm-ups). Now a set with no XP still gets the bubble ("Set logged") and the two notes; the XP counter only moves when XP was earned.
- A set that earns no XP also still says why no rest timer started and what is next (`afterSetRest` is quiet only when an XP bubble is showing).

## 3. Start timer is a worded button (`views-work.mjs`)

- Timed exercises show "▶ Start 3 min timer" (the condensed warm-up row had a bare ▶). Rep drills have no clock; ramp-up sets get a 45 s rest between sets instead.

## 4. Ramp-up sets with weights, right above their lift (`ramp.mjs`)

- The program line "Warm-up: Ramp-up Sets for Dumbbell Bench Press (…)" becomes real sets (weight, reps, effort boxes), worked out from the lift's own first working set: about 50%, 70% and 85%, rounded to what can be loaded, never reaching the working weight; a barbell warm-up starts at the empty bar. With no working weight yet the weights are blank for the player to fill in.
- `placeRamps` moves the line **directly above the lift it prepares**. A ramp line whose lift is not in the workout stays a plain drill.
- Ramp-up sets never count for volume, XP, PRs, the community totals or the live counter (`e.ramp` is skipped in `volumeOf`, `syncSession`, `views-community.mjs`, `toggleSet`).

## 5. Box height and assisted weight (`setup.mjs`)

- Anything with a box (box squat, box pistol, box jump, step-up, elevated move): a "📦 Box height" row with − / + and a typed field (inches, or cm for kg users). Start value: the height used last time for that exercise, else a starting height by movement snapped to the plyo boxes the player owns. Whatever the player sets is remembered per exercise in `t.setupMemory`.
- Assisted pull-ups: shown as **−LB** with a minus sign on every set. The stored value is a **positive `assistLb`** and `weight` stays 0, so no negative load can reach strength maths. The first value is about 35% of bodyweight snapped to owned bands; next time it is the last used help, or less (10% / at least 5 lb) when every rep hit the top of the range with at least 1 RIR. Editing one set carries to the later sets.
- A short **note field** ("Band at 200% length") is remembered with the exercise.
- The displayed name was "Band -Assisted Pull-ups" because `displayName` stripped "Band" from "Band-Assisted"; fixed (`MODEL_VERSION` 9 so saved programs refresh the name).
- Not synced to the account copy: `assistLb` and the setup memory live on the device (the cloud copy of a session keeps `weight`, which is 0 for assisted sets). Say this if asked.

## 6. Pain from the exercise (`pain-skip.mjs`, `actions.painInWorkout`)

- Every exercise card has a visible **🩹 Log pain** button (the duplicate ⋯-menu entry was removed in 7.68.0 — the footer button is the one). From a workout the sheet defaults to **"During this exercise"**, the joint is guessed from the exercise, and "Skip or swap this exercise and any later ones that load the same joint" is ticked.
- `planPainChanges` looks at the current exercise and the ones still to come (not started, not folded): it stops the current one (keeps completed sets), and for each later exercise that loads the joint (by `PG.injuryFlags`, or joint stress ≥ 1.5 from `joints.mjs`, metcons by their movements) swaps it to an approved substitute that does not load the joint, or skips it when there is none. "Other / Not sure" only affects the current exercise. The result is said in a note.
- Skipped exercises are not saved as sets, but count in `session.plan` (so the calendar shows "partly done") and are listed in `session.skipped`; `learning.mjs` treats a planned lift with zero sets as skipped.

## 7. Skip in every exercise menu

- "Skip Exercise" is the first item of the ⋯ menu (lifts and metcons). A skipped card shows "Skipped… Undo skip". Done exercises show a green "Done" tag and any box / note / help summary.

## 8. Progress: chart axes and a coloured calendar (`charts.mjs`, `calendar.mjs`)

- **Volume per Workout**: a line chart with grid lines, numbers up the Y axis, dates along the X axis, axis titles ("Volume (lb)", "Workout date (latest 12)") and a tooltip per dot.
- **Calendar**: each day is green (done: every planned set), amber/green split (partly done), red (missed: a workout day with nothing logged, or skipped), grey (rest / no plan / future). Legend under the grid; tapping a coloured day prints what it was ("Fri, Dec 4 · Partly done (2 of 6 sets)").
- What counts as missed: weekly programs use their weekdays; days-on / days-off programs replay the cycle from what was actually done (`rolling.mjs`), so a planned rest day is never missed. Today and days before the program began are never missed. Workouts finished from 7.31.0 store `session.plan {sets, done}`; older ones fall back to each exercise's `plannedSets`.
- The tab "Awards" is now **Achievements** (the page was already called that).

## Questions answered for Daniel

- *Does the software use the RIR, the reps and the missed or extra sets?* Yes. SmartCoach and the micro-cycle read each set's weight, reps and RIR; sets that were planned but not done count as missed; extra sets feed volume and learning; skipped and swapped exercises feed `learning.mjs`. Details: `Docs/EFFORT_BOXES.md` ("What feedback changes").

## Not done / ideas

- Real-phone check of the new strips, the pulse and the sounds.
- Rate a timer-finished set without undoing it.
- A "Done" pill for EMOM/AMRAP rounds with effort.
- Sync `assistLb` and `setupMemory` to the account.
- Backfill: a box height typed after a workout is finished is not applied to that finished session.
