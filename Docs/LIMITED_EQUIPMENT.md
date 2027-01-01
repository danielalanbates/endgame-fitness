# Limited Equipment: one day remade from the gear you have today

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://endgamefitness.app/ · Support: help@batesai.org

Request (2027-01-01): the player can pick a limited equipment option for one day's workout, select the equipment they have access to, and have just that day's workout remade from it.

## What the player sees

1. **Limited Equipment** (dumbbell icon) sits under **Start This Workout** on a single session that has not been done or started.
2. A sheet asks **What equipment do you have today?** Equipment is grouped as on the Equipment tab. Nothing is ticked at first.
3. **Remake With N Pieces**, or **Remake As Bodyweight Only** when nothing is ticked. Bodyweight moves are always allowed.
4. The day shows a **Limited Equipment · N pieces** tag, an **Undo** button and the equipment used. Start This Workout starts the remade day.

## How it works (`limited-equipment.mjs`)

- `remakeDay` runs `PG.generateProgram` with the player's saved answers, `gear` set to the ticks and `gearExact: true`, then keeps the one day at the same `dayIndex`. If the day's label changes (the split moved), it refuses with a message rather than swap in a different day.
- Empty ticks set the equipment preset to `Bodyweight`. The generator reads an empty gear list as "every piece", so this is the only way to say bodyweight only.
- The build uses the same history options as a full rebuild (`PM.generatorOptions`: skip volume, calibration, zone 2, pain stops, fatigue).
- The result is stored as `t.limitedDay = { date, dayIndex, workoutType, gear, day, at }`. `limitedFor` reads it only on the same date and for the same day of the plan. `PM.workoutPlan(..., { limited })` plans from that day (`PM.withDay`); every other day is the same object.
- The stored program, its week and `MODEL_VERSION` are not changed.

## Defaults (my call, Daniel's to overrule)

- Today only, like Short on Time. A remade day for another day of the plan, or for a later date, is not kept. If Daniel wants a remade day to stay for that schedule day or the whole week, that is a small change to `limitedFor`.
- Nothing is ticked at first, so a player never remakes a day with full-gym gear by mistake.
- Not offered on two-session days (the merged block), where the day is not built from a single generated day.

## Tests

`Web/local-app/tests/limited-equipment.test.mjs`: the pick is for today and this day only, dumbbells and a bench leave out barbell and machine lifts, nothing ticked is bodyweight only, the stored program and other days are unchanged, the remade plan works with Short on Time, and a day outside the program is refused.

## Not yet checked

- A real-phone look at the sheet (chip wrap, the Remake button, the note under the day).
- Whether a remade day should be logged on the session record (today it is not marked on the session).
