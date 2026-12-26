# Effort boxes, and what feedback changes (7.30.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

**Now (8.19.0):** each set ends with one Log button (`Log · n RIR` for rep-based exercises, `Log · RPE n` for timed/cardio/no-rep exercises), pre-set to the movement's prescribed number (`effort.mjs` `prescribedRpe`, `program-model.mjs`, `ramp.mjs`, `tools.mjs`). Tapping the rating on the last remaining set of a movement also presses the exercise's Done button (folds the card away into `Done` with `Edit` to reopen). Stretches and rehab moves keep manual Done. Ending a workout offers Save (or Save as partly done), End without saving, and Keep going — there is no Close / "Keep it for later" option. The sections below are history.

**Changed in 7.64.0:** Daniel, Dec 18, 2026: "The RPE selection in the workout should still be a single box with a drop down menu." The six tap-boxes are gone. Every rated set now finishes from **one box with a drop-down menu** (`effortCell` in `views-train.mjs`, choices from `effort.mjs` `OPTIONS`): placeholder "RPE — how hard was that set?", then "RPE 5 — 5 or more reps left: easy" … "RPE 10 — nothing left: all-out". Picking a value finishes the set exactly as a box tap did (`setRpe` change handler; `set.rir = 10 − RPE`); the green RIR pill and tap-to-take-back are unchanged, as are the ringed "next" set, the lead-in ("Finished? Pick how hard it was (RPE)"), mini rows for warm-up/ramp-up sets, and the cardio blocks' own RPE menu. Tests pick with `select[data-change="setRpe"]` `selectOption(...)`. The rest of this file is the 7.30.0 history and the feedback audit, which still stand.

**Changed in 7.70.0:** Daniel, Dec 18, 2026: "i would like the rir button to have just rir numbers for appropriate exercises. and it should be replaced by rpe for appropriate exercises like running or jumping jacks". Rep-based lifts and power work now finish from an **RIR menu** (`effort.mjs` `RIR_OPTIONS`, `setRir` handler, `isRirExercise`: kind lift/power with countable reps): placeholder "RIR — reps left?", then "RIR 5 — 5 or more left: easy" … "RIR 0 — nothing left: all-out", stored as-is. Everything else (holds, drills, warm-ups, cardio, blocks) keeps the RPE menu. The finished pill still reads RIR for both, and the first-workout hint names both menus.

Daniel, Dec 15, 2026: "We can replace the done button and check marks with RPE / Boxes. I don't know how to communicate visually that selecting it means the set's over but that's the goal." and "Are you using user feedback of every single kind to adjust programming".

## Effort boxes (`effort.mjs`, `views-train.mjs` `effortCell`)

- A loaded rep set (lifts, power work, exercises the player added) no longer has a reps-in-reserve menu and a ✓ box. It has **six effort boxes under the row: ≤5, 6, 7, 8, 9, 10** (RPE). Tapping one **finishes the set**: it is logged, XP pops, the rest timer starts, and the box becomes a **green "✓ RPE 8" pill** in the row. Tapping the pill takes the set back (the effort is kept).
- How it says "choosing this ends the set": the set you are on shows full-size boxes, a purple ring and a lead-in "Done? Tap how hard"; the column is headed EFFORT; the first-workouts tip says it in words; a finished set turns green with ✓, the same signal the old tick gave; later sets show smaller boxes.
- Storage did not change: `set.rir = 10 − RPE` (RPE ≤5 is 5 in reserve). Progression, e1RM, readiness and the micro-cycle read `rir` as before; they now get a value on every set instead of only when a player opened a menu.
- **Changed in 7.31.0** (`Docs/WORKOUT_POLISH.md`): the plain ✓ is gone too. Warm-ups, mobility, balance, skills, timed sets and cardio rows finish with the same boxes (warm-up and ramp-up rows use a smaller strip), and reps in reserve is now the big number with RPE small. Only EMOM / AMRAP / Tabata / chipper blocks keep their own round flow. `isRated(e)` decides.
- Layout: phones put the boxes on a second line under the row (one line of boxes is too wide); wide screens in the condensed layout put the boxes inline.
- Old tests/screens that tapped `[data-act="toggleSet"]` on a lift now tap `[data-act="rpe"][data-r="8"]`; `toggleSet` remains for the pill, plain rows and programmatic use.

## What feedback changes (audit, Dec 15, 2026)

| What the player tells us | What it changes | Status |
| --- | --- | --- |
| Weight, reps, missed sets on each set | Next session's load and number of sets (SmartCoach + `micro-cycle.mjs`) | Used |
| Effort on each set (RPE → reps in reserve) | e1RM, readiness, "hit the top of the range with ≥1 in reserve" before adding load, deload flags | Used (richer now: every set has one) |
| Exercises skipped, added or substituted | The program swaps them at the next rebuild (`learning.mjs`) | Used |
| Pain log entries | Stops or limits movements, and rebuilds around them (`pain-rules.mjs`) | Used |
| Injuries in the program answers | Safety limits and the banner on the Program page | Used |
| Quick check-in before (sleep, energy, soreness, stress, sore areas) | Today's loads −5% or −10% and one more rep in reserve; three tired starts in a row → a note | Used for today |
| Quick check-in after: how it felt, "next time easier / same / harder" | **New in 7.30.0:** the next programmed workout, once. "Easier" or "brutal" → loads −5%, +1 rep in reserve. "Harder" (when it did not already feel hard) → loads +2.5%, −1 rep in reserve (never closer than 1, or 2 at 55+). Three hard or three easy in a row still add a note | Used |
| Cardio effort (RPE on Zone 2 blocks) | Zone 2 block length ±5 min (`zone2Adjustment`) | Used |
| Logged volume per muscle | Weekly sets per muscle at the next rebuild (`calibrateGroups`) | Used |
| Missed workouts and time away | The cycle waits, empty weeks do not count, the first workout back is lighter (7.29.0, `Docs/ROLLING_SCHEDULE.md`) | Used |
| Benchmarks | Goal level and the program that follows | Used |
| After-workout sore areas / sharp pain | A note on the Program page, a clinician reminder. **No pain-log entry is made for you** (the answer is not tied to one exercise) | Partly used |
| After-workout energy | Shown in the summary and Progress card only | Not used |
| Free-text notes | Stored and shown | Not used (nothing to compute) |

Rules for the next AI: a new kind of feedback should either change a number the player will see within one or two workouts, or be listed above as not used. The post-workout answer is applied once (`t.feedbackUsed` holds the session id it was applied for) and goes stale after 10 days; a push never stacks on a break trim; two cautious trims take the more cautious of each (`checkins.mjs` `nextAdvice`, `combineTrims`).

## Not done / ideas

- Turn a "sharp pain" answer into a one-tap "log it in the pain plan" with the exercise that hurt.
- Use after-workout energy: two low-energy days in a row could shorten the next session.
- Show the RPE trend per lift in Progress.
- Real-phone check of the boxes (thumb reach, small screens at 320 px).
