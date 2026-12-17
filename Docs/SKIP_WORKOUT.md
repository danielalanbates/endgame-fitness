# Skip a workout, with a reason that reshapes the program

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Daniel (2026-12-16): "there needs to be an option to skip a workout and the user should have to say why and choose from a list. the list should effect the program in the future. and i would like a pop up window with a thinking animation while the software remakes the program for the user. there's a dragon pic you can use"

## What the player sees

1. **Skip This Workout** sits under **Start This Workout** on the Workouts page, only on the workout a skip would skip (today's workout on a weekly plan; the day the cycle is waiting on for days on / days off). The missed-day card's **Skip Day k** opens the same list.
2. A sheet asks **why**. One of seven reasons must be picked; **Skip Workout** stays greyed out until then. "Pain or injury" also asks where (the Pain log's areas) and how bad ("It hurts a lot" or "It's achy"). Under the list, **What happens** shows exactly what that reason will change, before anything is saved.
3. The **dragon pop-up**: the green dragon logo (`dragon-logo.webp`, already in the app) bobs with a glow while three status lines take turns ("Reading why you skipped…", "Remaking your program…", "Checking every week still fits…") for 2.2 seconds, or 0.7 seconds with reduced motion turned on. Then it shows what changed and an **OK** button.

The rebuild itself takes milliseconds; the pop-up's pause is deliberate so the change is noticed, as Daniel asked.

## The reasons and their rules

Every skip is saved to `t.workoutSkips` (newest 60) with its reason, and synced with the account. Every number is in `RULES` in `skip-reasons.mjs`.

| Reason | Right away | If it repeats |
| --- | --- | --- |
| 😮‍💨 Too tired or sore | Next workout 10% lighter, 1 more rep in reserve (once, within 7 days) | 2 tired/sick skips in 14 days: week 3 or later moves to the deload week now; week 2 steps back to week 1; week 1 or a deload one week away changes nothing more |
| 🤒 I'm sick | Next 2 workouts 15% lighter, 1 more rep in reserve (within 14 days), plus "train again when the fever is gone" | Same fatigue rule as above |
| 🩹 Pain or injury | Logs a pain entry on that area: "hurts a lot" = 7/10, "achy" = 4/10 (plus 5% lighter next workout). At 7/10 the program is rebuilt without exercises that load that joint, for about 4 weeks | A second "achy" (4+) on the same area in 4 weeks takes the joint out too (the Pain log's own rule) |
| 📅 No time today | Nothing: one busy day is a one-off | 2 time skips (busy or too long) in 14 days: the daily time limit drops 15 minutes |
| ⏱️ Workouts are too long | Daily time limit drops 15 minutes below the skipped day (never under 30) and the program is rebuilt | Each further skip drops another 15 |
| 🥵 Workouts are too hard | Weekly sets per muscle × 0.9 for 4 weeks (rebuilt now) and next workout 5% lighter | Each "too hard" in 4 weeks multiplies again, never below 70%. Volume returns by itself as each skip passes 4 weeks |
| 🧳 Away from my gym | Nothing | Nothing: a trip is no reason to train less. A whole empty week already slides the mesocycle (`away.mjs`), and 8+ days away already starts lighter |

There is no "Other": Daniel asked for a list, and every reason has to teach the program something (or deliberately nothing).

## Why these rules (training science)

The references are named from the coaching literature for a reader who wants to look further; they were not re-checked online for this release.

- **Fatigue first lowers intensity, then volume.** A single bad day calls for autoregulation, not a new program: dropping load about 10% and adding a rep in reserve is the standard RIR/RPE adjustment (Helms et al. 2016; Zourdos et al. 2016). Two fatigue skips in two weeks is a pattern, which is what a deload is for; pulling the deload forward is the usual coaching response to accumulated fatigue (Bell et al. 2023, deload consensus; Pritchard et al. 2015). Early in a mesocycle loads are already low, so stepping back a week is enough there.
- **Illness:** the "neck check" guidance (train lightly only for above-the-neck symptoms, rest with fever or body-wide symptoms) and a graded return (Eichner 1993; ACSM guidance on exercise and illness). Two lighter sessions follow that graded return. The app gives general guidance only, never medical advice.
- **Pain:** reuses the Pain log rules already in the app (`pain-rules.mjs`: one 7+ or two 4+ in 4 weeks stops a lift or area, lifted again after 4 pain-free weeks). Pain that is sharp, worsening or with numbness or swelling is a reason to see a clinician, and the pop-up says so.
- **Time:** adherence drops when sessions do not fit the week (Rhodes et al. 2017). Shorter sessions keep almost all the gains when the big compound work is kept (the generator's time budget already keeps the most important work first). One busy day says nothing about the plan; two in two weeks does.
- **Too hard:** dread and missed sessions are the sign that volume is above what the player can recover from (their MRV, Israetel's volume landmarks). A 10% step per report, floored at 70%, keeps volume above maintenance (MEV floors still apply inside `calibrateGroups`). It comes back on its own because a hard block feels hard; it should not shrink the program for good.
- **Away:** detraining takes weeks, not days (Mujika and Padilla 2000), so a trip does not change the program.

## Progress is never touched

The skip uses the same path as the missed-day card (`rolling.mjs` `skipDay`): a skipped day is passed over, never ticked as done, never renumbered. Finished days keep their day numbers through any rebuild the reason causes, because `installProgram` pins every session to its day (`stampDays`, 7.38.0) before it rebuilds. Weekly programs keep their calendar: the day shows as skipped on the calendar and the next workout stays on its usual day. Tests: `tests/skip-workout.test.mjs` (a rolling skip after Days 1 and 2 leaves them done, Day 4 next, and survives a forced rebuild).

## Code map

- `skip-reasons.mjs`: pure rules. `SKIP_REASONS`, `RULES`, `planSkip(reason, prior, ctx)` returns `{ effects, lines }`, `volumeFactor`, `scaleCalibration`, `takeSkipTrim`, `cleanSkips`.
- `skip-workout.mjs`: applies a skip to the training state. `skippable`, `previewSkip`, `applySkip`, `dayMinutes`, `skippedTodayWorkout`.
- `views-skip.mjs`: the reason sheet, the dragon pop-up and the actions (`skipOpen`, `skipPick`, `skipArea`, `skipHurt`, `skipConfirm`, `skipDone`). Registered through `trainSheets` in `views-train.mjs`.
- `program-model.mjs`: `buildFromAnswers` multiplies the calibration by `volumeFactor(t.workoutSkips)` and stamps `program.skipVolume`; `refreshSkipVolume` (from `ensureProgram`) rebuilds once the factor changes, so volume returns without a tap. The default program is unchanged, so `MODEL_VERSION` did not move.
- `views-train.mjs`: the button, "Skipped today" tag, `rollSkip` opens the list, and `startScheduled` spends `t.skipTrim` (combined with `away.mjs` and check-in advice, the most cautious wins). `views-checkin.mjs` shows the 🐉 note in the workout.
- `calendar.mjs`: skip days come from `rollSkips` and `workoutSkips`.
- `account-sync.mjs`: `workoutSkips` and `rollSkips` are saved with the answers, restored on a new device and merged by time.

## Next steps (for a future AI or Muse)

- Ask Daniel how the rules feel after a few weeks of real skips, especially the 15-minute time step and the 10% volume step.
- A "too easy" counterpart is the after-workout check-in's "Next time I'd like it harder" (`checkins.mjs`); no reason here pushes harder on purpose.
- Possible: let the coach summary (`coach-summary.mjs`) mention skip reasons, so the chat coach can talk about patterns.
