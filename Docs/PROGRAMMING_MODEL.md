# Programming Model (web app)

How the web app turns a user's answers into one custom program and one mesocycle.
Code: `Web/local-app/smart-planner.mjs`, `smart-coach.mjs`, `program-generator.mjs` (generation), `program-model.mjs`
(install, migration, calendar mesocycle, prescriptions, explanations, swaps), `views-programming.mjs` (Program tab + Build Your Program).
Tests: `Web/local-app/tests/programming.test.mjs`, `tests/program-model.test.mjs`.

**Rebuilding saved programs.** `needsRebuild` (program-model.mjs) rebuilds a saved generated program when `t.programModel < MODEL_VERSION`. Any change to what the generator builds needs a `MODEL_VERSION` bump; `tests/model-version.test.mjs` enforces it.

**Single-program model (Daniel, 2026-11-29).** The generator is the ONLY program source. There is no program library,
picker, combiner, from-scratch editor or user-facing program lab: the 16 prebuilt programs, the Quick Program Builder,
the old Mac wizard generator, the template/phase editor and the combiner are archived in
`_archive/prebuilt-programs-2026-11-29/` (not imported, not built, not precached; a guard test fails if they return).
Engine-approved swaps (same pattern, gear you have, injury-safe, under every MRV cap) are the only edit.

## 1. What is ported from the Mac app

| Swift | JS | Status |
|---|---|---|
| `SmartPlanner.swift` | `smart-planner.mjs` | Ported: 97-move catalog (generated from the Swift source), mobility/balance/stability pools, Ctx, fatigue, patterns, fallback, gearRank, ranked, pick, reps, perSet, region, makeItem, strengthItems, drills, Zone 2/interval naming, strengthLabel, sessionCap, warm-ups (warmDrills, strengthWarmup, liftWarmup), `build` for every session kind, weekdays, slots, hardCapacity, decay, overlap, assignVariants, strengthIntensity, candidates, targetRange, isoPattern, volumeReport. **Not ported:** `cost`/`place` search, `adjustVolume` swap heuristics, `qualityScore`, rest-day walk plans, `naivePlan`, sample dumps. The generator replaces these with the placement, volume fitter and audit below. |
| `SmartCoach.swift` | `smart-coach.mjs` | Ported: e1RM (Epley/Brzycki/RIR), %1RM table, loads, plate rounding, exposures, trend, state, auto model, linear/double/RPE/waves prescriptions, deload weeks, MEV/MAV/MRV landmarks, volume status. Used for next-session targets (`nextTargets`). Missed-day helpers and SessionReview are not ported. |
| `ProgramsMeso.swift` | `program-generator.mjs` `phaseSplit` / `PHASE_RECIPES` | Phase recipes and the share-split arithmetic. The catalog and the Mac Programs/Mesocycle views are deliberately not ported (single-program model). Text helpers from `ProgramTargetParser` live in `plan-text.mjs`. |

Extensions over Swift (clearly not in the Mac app): `jointSafe` / `preferLongevity` / `extraFlags` context options, injury tags for Wrist, Hip, Neck and Elbow (`EXTRA_FLAGS`), and everything in sections 2-7.

## 2. Answers

Onboarding and the Build Your Program sheet (Program tab) collect, and every one of them changes the program (unit test per answer):
- ranked priorities (Build muscle, Get stronger, Longevity & healthspan, Mobility & range of motion, Lose fat, Conditioning & endurance, Sport performance). Onboarding no longer ranks: the picked pursuit goal puts its top priorities first (`goals.mjs` `applyGoalToAnswers`) and the rest keep the default order; a skipped goal keeps the default balanced order. The ranking stays editable in Build Your Program. Ranking works by pointer drag on the ⠿ handle (mouse, pen and touch: `touch-action: none`), arrow keys on the focused handle, or the ▲▼ buttons. The copy tells the user the top 3 matter most.
- age, sex, experience (when a pursuit goal is set its level IS the experience: `PG.yearsOf` reads `LEVEL_YEARS` = 0/1/3/6 and the stored answer is ignored; without a goal onboarding derives it from the goal level: Beginner/Intermediate/Advanced/Competitor → 0/1/3/6 years, and asks the question below only when the goal was skipped; one question: Under 1 year / 1-2 / 3-5 / 6+ years, stored as both the Mac experience level and `trainingYears`), days/week, preferred weekdays (pick exactly N or leave empty to spread them), session length, equipment, injuries (Shoulder, Knee, Low back, Wrist, Hip, Neck, Elbow).
- optional 5-rep maxes (bench, squat, deadlift; "Not sure" = empty). They seed starting loads only (see 9).
Weight and height are profile data for the avatar, tools and game; they do not change the program.
Stored as `programming` (whitelisted by `normalizeAnswers`); the program as `customProgram`, schedule = `toSchedule(program)` with `dayIndex` on each day, `programName` = "My Program".

## 3. Weights

`w_i = 0.6^rank`, normalised to 1. Ranked first ≈ 0.42, second ≈ 0.25, third ≈ 0.15, the rest share ≈ 0.18.
Training age → experience: <1 y Beginner, 1-2 Intermediate, 3-5 Advanced, 6+ Expert.

## 4. What the weights drive

- **Session mix:** Swift `candidates()` for the goals of the top three priorities; the candidate whose strength/cardio/mobility share best matches `mixTargets(w)` wins (0.1 penalty per rank below first).
- **Intensity / rep ranges:** strength days undulate between the top two priorities (top three from five lifting days) by largest remainder: muscle → hypertrophy, strength → heavy, longevity → foundation, fat loss → circuit, conditioning → endurance, sport/mobility → general. Reps then come from Swift `reps()`/`makeItem()`.
- **Exercise selection:** Swift `ranked()/pick()`; joint-safe selection when longevity weight ≥ 0.3, longevity is first, or age 55+; lower-risk variations sorted first from age 40 or longevity weight ≥ 0.14 (top three).
- **Session count:** muscle or strength ranked first on a 4-day week → four lifting days (upper/lower), unless the Swift beginner caps say fewer.
- **Placement:** every distinct arrangement of the week's sessions is scored (recovery cost: same-region overlap on consecutive days, hard-after-hard, decayed by rest days). If hard same-region days would still land back to back, full-body lifting days become upper/lower pairs (fewest conversions first). Sweep: 0 back-to-back clashes in 12,096 programs.
- **Frequency:** with 3+ lifting days every major group (chest, back, shoulders, quads, hamstrings, glutes) gets two days a week; the movement is picked by the planner and room comes from trimming accessories.
- **Weekly volume:** per group, `Σ w × targetRange(goal)` (Swift ranges from SmartCoach MEV/MAV/MRV), then × age factor, top × sex factor, capped at MRV × age × sex. The #1 priority's groups get at least the literature MEV × age volume factor (muscle first: every group; strength first: chest, back, quads, hamstrings, glutes). Floors scale down when the week has less lifting time than 3 × 45 min of lifting. The fitter cuts sets until every group is ≤ cap (hard), balances push:pull to ≥ 0.67, then adds sets/accessories toward the floors; when a session is full it moves a set from a lift whose muscles all stay above their floors, and small-muscle accessories (arms, calves, core, delts) are added as supersets. Added work may run a session at most `SLACK` = 6 minutes past the asked length (4 cost too many floors; 8 ran sessions 10%+ long). Push:pull is re-balanced at the end, and two same-pattern lifts on one day are merged.
- **Mobility block:** `w.mobility ≥ 0.12` → 5-12 min of drills on lifting days (balance drills when 55+ or longevity ≥ 0.2).
- **Conditioning block:** `w.conditioning + w.fatloss ≥ 0.14` (so either ranked in the top three counts) → 6-15 min Zone 2 (conditioning-led) or 30/30 intervals (fat-loss-led) after lifting.
- **Power block:** `w.sport ≥ 0.12` → box jumps (low box for beginners), KB swings, or med-ball passes with a knee/hip injury.
- Add-on blocks never take more than 30% of a session; their minutes come off the lift budget.

## 5. Age and sex

| Tier | Volume | MRV | Max loading weeks | RIR floor | Selection |
|---|---|---|---|---|---|
| under 40 | 1.0 | 1.0 | 6 | 1 | Swift default |
| 40-54 | 0.9 | 0.9 | 4 | 1 | lower-risk first |
| 55+ | 0.8 | 0.8 | 3 | 2 | joint-safe only, balance drills |
| under 18 (8.3.0) | 0.9 | 0.9 | 4 | 2 | lower-risk first; loaded lifts at 6 reps or more (8 under 16); all-out and max-training build as fill-my-time |

**What one day may hold (8.3.0, `dayLimits`, `capDays`, `consolidate`).** A week that meets its weekly numbers can still pile them into one day, so each day has its own ceilings. These are coaching judgment, not trial results.

| Intensity | Sets a day | Sets for one muscle a day | Lifts a day | Sets for one lift (`liftCeiling`) |
|---|---|---|---|---|
| minimum to max-time | 30 | 12 | 10 | 6 |
| max-training | 34 | 14 | 11 | 7 (6 for beginners) |
| all-out | 38 | 14 | 12 | 7 (6 for beginners) |

Day ceilings × 0.85 at 55+ and under 18, × 0.92 at 40 to 54, × 0.9 for beginners; the lift ceiling is one lower at 55+ and under 18. A same-day second session counts toward the day. The main session never passes `SESSION_MAX_MINUTES` (120), whatever the daily limit. Order in `buildProgram`: `fitVolume`, `tidy`, `capDays`, `regulateRepeats`, `applyStyleSpecialties`, `clearHeld`, `consolidate`, `tidyDays`, `fitTime`, `consolidate`. `capDays` cuts sets above two before it removes a lift, and never removes a lift that holds a weekly minimum or a second weekly day (`keepsFrequency`) unless the day is over its total. `consolidate` grows a one-set lift to two, folds it into another lift of the same day, or drops it when nothing depends on it; Minimum mode keeps single sets on purpose. Sessions under 30 minutes get no add-on blocks. Guard: `tests/program-limits.test.mjs`.

Female: top of each range and MRV × 1.1, isolation rep ranges +2 at the top. Male: no change. Not stated: range tops and MRV × 1.05 (halfway), no rep change.
Head pain / migraines (7.36.0): see `Docs/PAIN_LOG.md` (Head). A Head injury keeps out heavy barbell straining lifts, upside-down moves, jumps and Olympic lifts.

Elbow injury (7.33.0): `injuryFlags(name)` in `program-generator.mjs` adds `"Elbow"` to every move that loads the elbow, so the planner leaves it out of lifts, warm-ups, drills, power work, Tabata and metcon pools. Catalog lifts are judged by their elbow stress from `joints.mjs` (`ELBOW_STRESS_LIMIT` 0.75 on a 0-3 scale): presses, push-ups, rows, pull-ups, pulldowns, curls and triceps work are out, machine and cable versions (0.85) too; flyes and pec deck (0.4-0.5), lateral raises, face pulls, rear-delt work and band rows (0.6) stay, as do legs, core, cardio and mobility. Names outside the catalog go by words (push-up, press, dip, pull-up, chin-up, row, curl, extension, skull, pushdown, pulldown, handstand, burpee, muscle-up; scapular push-ups, leg curls, leg press, back extensions and the like are excepted). A "Ramp-up Sets for X" / "Practice Set of X" warm-up takes X's own elbow load. `smart-planner.mjs` `flagsOf` reads `ctx.flagsFor`, so catalog lifts honour it, and stop-level Elbow pain (`painAvoidKeys`) and the pain-skip swap use the same flags. The old 12-20 rep rule for biceps/triceps isolation (generator line ~712) is kept but now rarely applies. `MODEL_VERSION` 10. Tests: `tests/elbow-programming.test.mjs`. Not medical advice: it keeps elbow-loaded work out, it does not treat the elbow.

## 6. Mesocycle

Loading weeks = round(Σ w × base) with base muscle 5, longevity 5, others 4; +1 for beginners; clamped 3…tier max. Then one deload week.
Volume factor ramps from 0.85 to `1 + 0.3 × (muscle + 0.5 strength + 0.3 sport)` (half the ramp at 55+), never past a group's cap.
RIR falls from 3 to `max(tier floor, 1, round(3 − 2.2 × (muscle + strength + 0.5 sport)))`; deload = half the sets at RIR 4.
Phases use the Mac app's recipe for the top priority, plus a Deload phase.
Each week is prescribed with `weekForMeso`: sets × the week's volume factor, with rounding shared across the week by largest remainder (so a +10% week really adds ~10% of the sets even when lifts have 2-3 sets), never past a cap, every lift ≥ 1 set; the week's RIR is attached to every lift.
**On the calendar:** `cycleStartDay` is the Monday of the week the program was built; the current week = calendar weeks since then, modulo the mesocycle length (after the deload the next mesocycle starts automatically; `cycle` counts them). "Repeat this week" moves the start one week later.

## 7. In the app (program-model.mjs)

- **Workouts:** starting a scheduled day builds it for the current mesocycle week (`workoutPlan` → `dayPlan`), shows "Target: N in reserve" and a rest time (heavy compound 3 min, compound 2 min, accessory 75 s, core 45 s, circuit 45-60 s; the rest timer uses it), and fills the sets from `SmartCoach.prescribe` with `weekInCycle` (deload weeks: half the sets at ~90%; fatigue deloads and plateau resets from `state()`; the RPE model is re-aimed at the week's RIR). No history: the 5RM seed (fraction of the base lift's e1RM per exercise, `LOAD_SEEDS`, then `load(e1RM, reps, 10 − RIR)` rounded to loadable plates/dumbbells), else a calibration note ("pick a weight you could lift for about N more reps").
- **Program tab:** one program: answers summary, Build Your Program, what changed after a rebuild (`explainChanges`), the mesocycle table (weekly sets per muscle for every week, RIR, volume %, deload highlighted, current week marked), this week's sessions with sets × reps, RIR and rest per lift and a Swap button, and "Why this program" (`explainProgram`, one plain line per answer). The audit's deficiencies are shown as "trade-offs the engine could not avoid".
- **Swaps:** `swapOptions` = same pattern, gear available (a loaded lift is only swapped for a loadable one), no injury flag, joint-safe if the program is, beginner-friendly for beginners, and no muscle over its cap. Program-page swaps change the program; mid-workout swaps change that workout only. Rebuilding resets swaps.
- **Migration:** `ensureProgram` (core.mjs on load, and after a BatesAI account restore) rebuilds any onboarded player whose program is not the current generated one (library, combined, wizard, quick, custom/edited, pre-v3 generated, or none) from their saved answers, or from profile-derived answers flagged for review. Sessions, records, XP, level, streak, quests, achievements, talents, seasons, custom rep ranges and the household are never touched; deferred while a workout is running. `previousProgram` lets the Program tab say "was: 5x5 Strength". The engine keeps a frozen list of v7 `catalog:<name>` movement names (`legacy-movement-ids.mjs`, mirrored in `Server/functions/_lib/`) so old cloud saves still pass `validateState`.

## 8. Audit

`auditProgram` adapts the v7 science audit (main@682a997, `science.mjs`): volume vs floors/caps 30% (groups the #1 priority covers weigh double and a miss there costs quadratically), frequency (2×/week) 15%, push:pull and quad:posterior balance 15%, injury safety 15%, recovery (back-to-back calendar days hitting the same region hard, deload present) 10%, priority fit for the top three 15% (at 55+, a heavy-intensity day counts as strength work because joint-safe rules forbid sets under 8 reps).
Test grids: 60/90-min sessions, all 42 priority pairs × ages 25/45/62 × 2-7 days × three gear levels: ≥ 90 except 2-3 bodyweight days at 55+ (≤ 1%). `science.mjs` itself is run as an independent cross-check on muscle/strength-first programs (3+ days, 60+ min): ≥ 90 in ≥ 90% of cases, minimum ≥ 75 (it scores every program against whole-body hypertrophy landmarks and rep-range undulation, so time-limited and 55+ joint-safe weeks land at 79-89).

## Short sessions (8.5.0)

At 30 minutes or less (`PAIRED_UP_TO`) a lifting session is built as paired sets by `pairedItems` in `smart-planner.mjs`.

| Rule | Value |
|---|---|
| Sets per lift | two or more (one only where the plan's own count is one, as in Minimum) |
| Lifts | the day's main lifts always; others in the plan's order while the time holds; at most 6, 4 or 3 by lifting minutes |
| Who pairs | push with pull first, then a big lift with a small move, then two small moves; never two big leg lifts, a carry, or lifts sharing a muscle |
| Set time | 0.65 of the usual in a pair; 0.5 for a small move done in a big lift's rest and for each station of a round of three |
| Warm-up | two drills, ramp-up sets of the first lift, a shorter ramp for its partner; easy cardio only from 55 or when sore and no rehab move opens the day |
| Spare time | whole rounds: one more set for every lift of a pair |

The reasoning: paired sets of lifts that do not compete keep the work done and cut the time by about a third to a half, and a warm-up specific to the first lifts does what a general one does for lifting. A round of three is the fallback when three main lifts will not fit as a pair and a lift on its own.

## Decision trail (8.5.0)

- `it.over`: up to two `[name, code]` the lift was picked over, from `passedOver`. Codes: an injury area, `pain`, `level`, `joints`, `week`, `goal`, `heavy`, `light`, `used`, `made`, `gentler`, `turn`, `gear`. `it.standIn` when the lift fills another slot's place.
- `day.cut`: up to four lifts picked for the day and left out to fit its minutes.
- A new rule in `ranked` needs its code in `passedOver`, a sentence in `why.mjs overLine`, and a line in `tests/decision-trail.test.mjs`, or the trail will name the wrong reason.

## Sweep

`npm run sweep` (`scripts/sweep-programs.mjs [count] [seed]`) builds programs from random answers and sorts what it finds into rules that must hold (it exits 1 on any), findings that are allowed but counted, and expected ones. `DUMP="text of a check"` prints the answers behind each failure. 8.3.0 and 8.4.0 measured 98.3% clean on seed 7; 8.5.0 measures 99.5%.

## Known gaps

- (8.3.0) A muscle group that injuries and equipment together rule out is not scored against: the audit says "nothing this week. No lift for it fits your injuries and equipment right now." (`trainable`). At 55+ a group with no joint-safe lift gets the gentlest allowed lift at 8 reps or more (`pick` in `smart-planner.mjs`).
- (8.5.0) Sessions of 30 minutes or less are built as pairs (section "Short sessions"). Three 20-minute days still cannot reach calves and core; the audit says so.
- 2-day or 30-minute weeks can score 84-89: there is not enough time to hit every floor twice a week. The audit says so in its deficiencies.
- Bodyweight-only programs cannot reach biceps MEV: the catalog has no curl without a band or dumbbell (rows give 0.5 credit).
- Rolling (days on/off) schedules are supported by `slots()` but the generator plans weekly days only.
- Wrist/Hip/Neck/Elbow tags, the drill keyword rules and the 5RM load-seed fractions are web-only judgement calls, not Swift data.
- "Prefer not to say" changes only the volume caps, so its sets often equal the male program.
