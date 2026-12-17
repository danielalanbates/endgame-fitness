# Days on / days off, missed workouts and time away (7.29.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

## What was wrong (reported Dec 15, 2026)

"Why's it telling me to do my day 1 strength again", "I already did day 1 and 2 programming, so I'm not sure why it keeps showing up as not being completed yet", "Are you doing anything with missed workouts".

- A rolling program (for example 4 days on / 1 off) found today's workout by counting calendar days from `rollingStartDay`.
- `installProgram` (program-model.mjs) set `rollingStartDay` to **today on every rebuild**, and the app rebuilds every saved program at launch whenever `MODEL_VERSION` rises (every release that changes the generator). So after a release the cycle restarted at Day 1, whatever had been done.
- "Done" marks looked at today only (Workouts pills) or at a Monday-based calendar week (Program page). Neither means anything in a 5-day cycle: Day 1 done on Sunday belonged to "last week".
- A missed day was silently skipped by the calendar. Nothing in the program waited for the player.

## The rule now (`rolling.mjs`, pure logic)

For a generated program in rolling mode:

- **The next workout is the day after the last one done (or skipped).** Not the calendar.
- A session is matched to its day by `session.rollDay` (saved with every workout from 7.29.0), else by workout name (and day number when two days share a name). Second sessions of a day (Zone 2 afternoon, accessories) never move the cycle.
- After the last training day of a cycle come the **off days** (rest). After them a fresh cycle starts with nothing ticked. The ticks of the finished cycle stay on screen through the rest days.
- **Today's page**: if a day was already trained today, today's workout stays that day (so it shows ✓ Done) and the next opens tomorrow.
- **Missed days wait.** If the next day has been open for one or more whole days, the Workouts page shows a card: "Picking up at Day 3: …. You last trained Monday. Your plan waited for you, so nothing was dropped." with **Skip Day 3**. Skip records `t.rollSkips = [{k, at}]`; a skipped day is passed over and never ticked.
- Done marks: Workouts day pills and "✓ Done" use the current cycle (`lapDone`); the Program page uses `lapStartMs` as its window.
- Programs that are weekly, or whose schedule is not a clean "Day 1..N" list (old saves, custom programs), keep the old calendar behaviour (`rollingState` returns null).
- `installProgram` keeps `rollingStartDay` when the mesocycle is continued.

## Time away (`away.mjs`, pure logic)

- **Empty calendar weeks do not count as mesocycle weeks.** `settleAway(t, now)` runs from `ensureProgram` (every launch) and slides `cycleStartDay` later by the empty weeks since the last real workout (recovery and steps do not count). It is idempotent (`t.awaySlid` remembers what it did) and starts fresh after a new workout, a rebuild that restarts the mesocycle, or "Repeat this week". A two-week trip lands you on the week you left, not in the deload or the peak.
- **The first workout back is lighter** (`layoffTrim`): 8–13 days away −5%; 14–27 days −10% and one more rep in reserve; 28–55 days −15%; 56+ days −20%. It applies to unfinished lift sets when a programmed workout starts, shows a "Welcome back" note inside the workout (`t.active.away`), and combines with the quick check-in trim without double counting (`views-checkin.mjs` trims only by what the check-in asks beyond it). Every number can still be edited.

## Also in 7.29.0 (same release)

- **Dragon on the phone's Home tab** (`app.mjs` `DRAGON_TAB`): replaces the weightlifter on phones only. The image is invisible until decoded (`html.dragon-ready`), so a redraw can never make it blink (Daniel asked for the launch blinking to be removed completely).
- **Each side, each leg, each arm** (`sides.mjs`): "Thoracic Rotations 2 × 10" read as 20 reps. `schemeText` now adds "each side/leg/arm" for one-sided movements, the workout screen shows "Each side: do the full count on the left, then on the right", and circuit moves say how the count splits ("Walking Lunge 10 steps (5 each leg)"). Display only: names and history are unchanged, so no `MODEL_VERSION` bump. `tests/sides.test.mjs` sweeps generated programs and the mobility, balance and stability pools: a new one-sided movement without side words fails the test. Add new movements to the regexes in `sides.mjs`.
- **Equipment on a phone**: "Where are you training?" one-tap setups (full gym, home gym, dumbbells & bands, bodyweight only) at the top of the Equipment tab with the Save button right under them; a "Training with … Change" line on the Workouts page. Saving a new setup keeps your place in the mesocycle (`continueMeso`).

## Progress survives updates (7.38.0, reported Dec 16, 2026)

"It says that I just finished day 1. Every time it updates, I lose my progress in my workouts. I just finished day 4 strength session." His account save held all four days; the app misplaced them.

- **Cause 1, a renamed day.** Days 1 and 2 were saved before 7.29.0, so without `rollDay`; Day 3 was saved as "Upper Body Strength-Endurance A (Push/Pull Superset)". The 7.33.0 elbow rule removed the superset, and the rebuild every release triggers renamed the day to "Upper Body Strength-Endurance A". Name matching failed, so Day 3 dropped out of the cycle and the Program page tick went.
- **Cause 2, the next cycle's Day 1 looked done.** After Day 4 (the last training day of a 4 on / 1 off cycle), auto-finish browses to the next workout, Day 1, which still showed "✓ Done" from the cycle just finished, and the summary said "Next workout: Day 1". Read together: "you just finished day 1".
- **Cause 3, the account copy dropped the day.** `sessionsMeta` did not carry `dayIndex` / `rollDay`, so a restore from the account could not place a session after a rename.

Rules now:
- `dayOfSession`: valid `rollDay` → exact name → `sameWorkout` (name without the trailing note in brackets; `dayIndex` breaks a tie) → `dayIndex` only when that day's name starts with the same word.
- `stampDays(t)` runs in `installProgram` and `ensureProgram` before the schedule is replaced, so every session carries `rollDay` from then on.
- `rollingState().cycleDone`: all main days done and the next cycle not open yet. The Workouts page shows "Next cycle · <weekday>" in place of ✓ Done on that page with a caption, and `nextWorkout().opensAt` adds "after your rest day, on <weekday>" to the finish summary.
- Program page main days tick from `lapDone`.
- `account-sync.mjs`: `sessionsMeta` keeps `dayIndex` and `rollDay`; `mergeCloudSessions` keeps the device's when a newer cloud copy lacks them.
- Tests: `tests/progress-survives-updates.test.mjs`.

## Browsing microcycles (7.47.0)

Daniel: "the workouts tab only shows 1 microcycle at a time. i can't go on to the next micro cycle". Workouts now has a microcycle bar (◀ Previous · Next ▶) and the day arrows cross into the next or previous cycle (`rolling.mjs` `stepDay`). A future cycle's start is `cycleStartMs`: `openFrom` after a finished cycle, otherwise the later of (this cycle's start + on + off days) and (today + days still to train + rest days), so a missed day pushes it back. Each look-ahead day is planned for its own mesocycle week (`cycleDayMs` → `PM.workoutPlan(t, dayIndex, at)`), and has no Start except the next workout. After Day N the page opens on the next microcycle (`defaultCycle`).

## Limits and next steps

- Estimated session minutes still count one side of each one-sided drill; a few minutes at most.
- Skipping is per day; there is no "swap Day 3 and Day 4" yet.
- A "just for today" equipment change (hotel gym) is not built; "Find substitute" in a workout covers one exercise at a time.
- Not tested on a real phone (only the 390-wide touch browser in the e2e suite).
