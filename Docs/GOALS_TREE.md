# Goals tree

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Added in 7.13.0 (Daniel, 2026-12-12: "Goals should be a tree format… 4 different choices: beginner, intermediate,
advanced and competitor… as many branches as necessary").

## What the player sees

Goals tab → category (Running) → branch (Distance running, Short track running…) → goal (Marathon) → level
(Beginner, Intermediate, Advanced, Competitor) → "Where you stand" against that goal at that level → Pick.
A breadcrumb lets them go back up. Picking re-derives the program and mesocycle (mesocycle week kept).

## Files

| File | Role |
|---|---|
| `Web/local-app/goal-catalog.mjs` | **All the content**: `GOAL_TREE`, `LEVELS`, `RACES`, `LEGACY_GOALS`. Pure data and tiny builders. |
| `Web/local-app/goals.mjs` | Logic: tree lookups (`nodeById`, `pathTo`, `childrenOf`, `goalById`), `benchmarksFor(goalId, level)`, `normalizePursuitGoal`, `applyGoalToAnswers`, `assessGoal`, goal-time and pace math. |
| `Web/local-app/views-goals.mjs` | The UI: breadcrumb, branch cards, level cards, pick panel, current-goal card. State: `ui.goalPath`, `ui.goalLevel`, `ui.goalTime`. |
| `Web/local-app/views-goal-setup.mjs` | Goal first (7.14.0): the onboarding goal step, the "what the goal needs" step, the dashboard "Pick your goal" / "Finish setting up" cards and their actions. |
| `Web/local-app/tests/goals.test.mjs` | Tree shape, level monotonicity, legacy mapping, measurement, program direction for every goal. |

Stored value (in the Build Your Program answers, so it syncs): `pursuitGoal: { id, level, goalTimeSecs? }`.
No server or migration change: the answers are opaque JSON to the API.

## Add a goal, branch or category

1. Open `goal-catalog.mjs`. A goal is `goal(id, name, icon, blurb, priorities, benchmarks, extra?)`; a branch is
   `branch(id, name, icon, blurb, children)`. Ids are unique across the whole tree (the module throws on a duplicate).
2. `priorities` is a string of letters in order: M muscle, S strength, L longevity, B mobility, F fat loss,
   C conditioning, P sport. The first ones lead the program.
3. Benchmarks take **four values, one per level** (or a `[male, female]` pair of four bodyweight multiples for
   lifts). Use the builders: `squat dead bench press row hip pull push cj snatch` (lifts and reps), `wk lg z2 mc dy mb`
   (minutes per week, longest session, Zone 2, metcon sessions, training days, mobility sessions), `skill`, `pace`.
   `from` (0–3) makes a benchmark appear only from that level up (advanced skills are not asked of beginners).
4. Endurance goals: `ENDURANCE(id, name, icon, blurb, weeklyMinutes[4], longestMinutes[4], { time: "5k" })`.
   `time` names a key of `RACES`; the player may then enter an optional goal time and get a pace.
5. `npm test`. The tests fail if a table is not four values, ever decreases with level, or an id repeats.

## Measuring (what the app can and cannot see)

Measured from data the app already has: lift e1RM from logged sets and 5RMs, best reps in a set, ticked bodyweight
skills, cardio minutes per week and longest session, metcon sessions, distinct training days in the last 7 days, and
mobility sessions in the last 7 days.

**Not measured:** run, ride and swim distance or pace. Endurance goals use logged cardio minutes only. The `pace`
benchmark is shown as "Guide only" (`informational: true`) and never counts toward progress or milestones, so it
cannot block "Ready to peak". Fat-loss and body-composition goals have **no weight targets on purpose**: they measure
the training (days, cardio, strength), not the scale.

## Honesty rules (keep them)

- Every number is the app's own rough target, not an official standard or qualifying mark. `GOAL_HONESTY` says so in
  the UI. Competing and qualifying are earned at real events; Competitor means "training to compete", not "you will".
- Levels are guides. Do not describe them as certifications.
- Targets are judgement calls (bodyweight-multiple tables in the style of public strength standards, and weekly
  volume ranges). They have not been reviewed by a coach. Daniel should tune them; the tables are in one file.

## Goal or your own priorities (7.63.0)
A player either follows a goal (the goal sets the priority order, so its programming stays accurate) or sets their own priorities
(drag-to-rank in Build Your Program or first-run setup; the goal is parked in `parkedGoal` and comes back on switching). Custom mode can
add training styles (strongman events, Olympic lifts, metcons) through `goal-plan.mjs` `stylePlan`. Strongman is a branch under Strength
with four goals (all-round, static, moving events, stones); each trains the events in `strongman.mjs`, substitutes missing implements and
shows what an injury or missing gear rules out in the limits banner.

## Goal first (7.14.0)

Daniel: "goals should take priority over preferences". The goal is now the first real onboarding question and the
questionnaire is built around it.

- **Onboarding order** (`app.mjs` `stepIds`): waiver, intro, goal, about you, what the goal needs, equipment,
  training profile, stiff joints. Steps are named, not numbered; the "needs" step is dropped when the goal asks for
  nothing (`onboardingNeedsAnything`), and the progress bar follows the list.
- **What replaced what**: the goal replaces the old goals cards, the experience question and the priorities ranking.
  `finishOnboarding` applies the goal with `applyGoalToAnswers` (its priorities lead), sets experience from the level
  (`EXPERIENCE_FOR_LEVEL`) and writes `profile.primaryGoals` from `primaryGoalsFor` (the old "Get Stronger"-style
  labels other code still reads).
- **What it asks next** (`goals.mjs`): `goalNeeds(id, level)` lists the lifts that have a profile 5-rep-max field
  (squat, deadlift, bench) and the skills the goal's benchmarks name. `missingForGoal` is what is still absent: no 5RM
  and no logged set of that lift, and skills the player hasn't answered (`skillsAnswered`; an empty answer counts).
  Onboarding, the dashboard and the Goals page all read these two functions, so they agree.
- **Skipping**: "Not sure yet? Skip this" leaves `pursuitGoal` null. The old experience question and all three lifts
  appear instead, and the dashboard shows "Pick your goal" until a goal is chosen.
- **Dashboard**: `views-goal-setup.mjs` `goalPromptCard()` shows "Pick your goal", or "Finish setting up" when a goal
  is set but lifts/skills are missing. Saving writes the 5RMs to `profile` (lb) and the skills to the answers, then
  rebuilds with the mesocycle week kept. "Not now" stores `t.needsDismissed` (`goalId:level`) and hides it on the
  dashboard only.
- **Not asked in onboarding for a goal**: lifts without a profile field (overhead press, row, clean and jerk…). They
  are measured from logged sets only. Adding a profile field for them is a future step.
- **Where the pieces live**: `views-goal-setup.mjs` (onboarding goal and needs steps, dashboard cards, their actions),
  `views-goals.mjs` (the tree widgets it reuses, exported: `crumbs`, `nodeCards`, `levelCards`, `raceField`,
  `readGoalTime`), `app.mjs` (step order, `canContinue`, `finishOnboarding`).

## Overrides, limits and the banners (7.22.0)

A goal overrides *preferences* (days per week, the daily limit on its one long cardio day) and never *safety limits* (injuries, pain stops, equipment). Overrides are recorded on the program (`overrides`) and the player's own answers are saved untouched (`requested`), so stepping down or changing goal restores them. What the safety limits keep out is `program.limits`. The Program page shows a banner for each. CrossFit uses `trainDays: [3, 4, 5, 6]` on the goal because it does not measure days. Goals with Clean and Jerk / Snatch benchmarks get `olympicBlock`; goals with a metcon benchmark get `goalMetcons`; goal skills drive the skill drill.

## The goal drives the workout, the limits stay walls (7.21.0)

`goal-plan.mjs` turns a goal at its program level into a plan: `cardioMinutes`, `longestMinutes`, `metconSessions`, `mobilitySessions`, `idealDays`, `featured` lift names (the `match` names of its lift and rep benchmarks) and `cardioShare`. The generator uses it three ways: the session mix (`mixFor`), the main lifts (`ctx.featured`, chosen first in `ranked` once gear, injuries, pain stops and weekly joint limits have filtered the pool) and one long zone 2 day. The player's limits are never bent: days, weekdays, daily minutes, equipment and injuries are applied first, and a gap is reported as "Goal: ..." in "Where this program falls short". To add a goal's behaviour, add benchmarks in `goal-catalog.mjs`; the plan follows. No goal means the old behaviour byte for byte.

## The goal decides the program (7.20.0)

With a goal set, `answers.priorities` is overwritten on every normalize with the goal's priorities (catalog order) followed by the default order, so no stored ranking can steer the program. There is no priority UI any more (archived in `Docs/archive/WHAT_MATTERS_MOST.md`). Without a goal the stored ranking still applies.

## Confirm your details (7.18.0)

After a goal is picked the setup sheet opens pre-filled from the stored answers (including equipment, days per week and injuries) and asks the player to confirm. `answers.goalConfirmed` records which goal's answers were confirmed; until then a dashboard/Goals card nags. Build Your Program no longer has the priorities ranking (archived).

## Level status on the profile (7.17.0)

`answers.goalLevels` keeps the best level reached per goal (merged in `normalizeAnswers`, so every save path records it). The Profile sheet lists them all; the player card carries `gl` only while "Public profile" is on.

## Earn your level (7.16.0)

Daniel: start everyone at level 1; hitting benchmarks levels them up, with a celebration; the program advances at the end
of a mesocycle.

- **Start**: every goal starts at `beginner`. There is no level picker in onboarding or on the Goals page. A goal saved at
  a higher level (older versions) keeps it.
- **Level up**: `earnedLevel(goal, ctx, maxSteps)` (`goals.mjs`) steps up while every scored benchmark of the level is met.
  The app uses `maxSteps: 1` and checks only when no level-up is waiting for the program, so it is one level per mesocycle.
  `goalProgressCheck` (`views-goal-setup.mjs`) runs when the app opens (`app.mjs` `route`), after a workout summary is
  closed (`views-train.mjs` `summaryDone`) and after goal details are saved. It never runs during a workout.
- **Two levels in the stored goal**: `level` (the earned level: targets and the Goals page switch at once) and optional
  `programLevel` (the level the program was built at; the generator reads `programLevel ?? level` via `PG.yearsOf`).
  `t.goalLevelCycle` records the mesocycle number at the level-up; when `mesoPosition(t).cycle` is higher, the program is
  rebuilt at the new level (`continueMeso`) and `programLevel` is dropped.
- **Popup**: the `goalLevelUp` sheet (`LEVEL UP`, the level name, when the program steps up).
- **Honesty**: a benchmark with no data is never met, so nothing is earned on a guess.

## After a goal pick: the follow-up sheet (7.15.0)

Existing players never see onboarding, so picking a goal on the Goals page opens `goalSetup` (`views-goal-setup.mjs`),
pre-filled from the profile and answers: age, weight, height, the goal's lifts (`goalNeeds`), its skills, and stiff joints.
`applyGoalSetup` (pure, `goals.mjs`) writes only what was given, in pounds and inches; the sheet then rebuilds with the
mesocycle week kept. "Review my details" on the current-goal card reopens it. Schedule, equipment, injuries and the
priority order stay in Build Your Program (Settings on a phone; also the Program tab).

## Old goals (7.10.0) still work

`LEGACY_GOALS` maps stored pre-tree ids: `crossfit-games` → CrossFit Competitor, `crossfit-regionals` → CrossFit
Advanced, `hyrox-nationals` → HYROX Competitor, `marathon` → Marathon Intermediate, `marathon-time` → Marathon
Advanced with its goal time. CrossFit and HYROX numbers are unchanged at those levels. Marathon strength targets are
a little lower than before. A valid `level` always wins over the old-id mapping (`marathon` is both).

## Known limits and next paths

1. Real-device check of the picker (phone) is still needed; only desktop and an iPhone-sized emulation were looked at.
2. Level-shaped programs (7.15.0): the level sets the **experience** the generator builds for (`PG.yearsOf`,
   `LEVEL_YEARS` 0/1/3/6): exercises per session, sets, session length, volume and progression. Still to do: derive
   endurance volume (running or cycling minutes) from the goal's weekly benchmark, and auto-promote the level when every
   scored benchmark is met (today moving up a level is one tap on the Goals page).
3. Distance and pace tracking would let running goals be measured properly; it needs a logging design first.
4. Per-sport detail (position, weight class, event) could become another branch level; the tree already allows any depth.
5. Have a coach or sport-science reviewer check the tables, especially strength multiples for sport goals.
