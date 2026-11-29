# Programming Model (web app)

How the web app turns a user's answers into one custom program and one mesocycle.
Code: `Web/local-app/smart-planner.mjs`, `smart-coach.mjs`, `program-generator.mjs`, `views-programming.mjs`.
Tests: `Web/local-app/tests/programming.test.mjs`.

## 1. What is ported from the Mac app

| Swift | JS | Status |
|---|---|---|
| `SmartPlanner.swift` | `smart-planner.mjs` | Ported: 97-move catalog (generated from the Swift source), mobility/balance/stability pools, Ctx, fatigue, patterns, fallback, gearRank, ranked, pick, reps, perSet, region, makeItem, strengthItems, drills, Zone 2/interval naming, strengthLabel, sessionCap, warm-ups (warmDrills, strengthWarmup, liftWarmup), `build` for every session kind, weekdays, slots, hardCapacity, decay, overlap, assignVariants, strengthIntensity, candidates, targetRange, isoPattern, volumeReport. **Not ported:** `cost`/`place` search, `adjustVolume` swap heuristics, `qualityScore`, rest-day walk plans, `naivePlan`, sample dumps. The generator replaces these with the placement, volume fitter and audit below. |
| `SmartCoach.swift` | `smart-coach.mjs` | Ported: e1RM (Epley/Brzycki/RIR), %1RM table, loads, plate rounding, exposures, trend, state, auto model, linear/double/RPE/waves prescriptions, deload weeks, MEV/MAV/MRV landmarks, volume status. Used for next-session targets (`nextTargets`). Missed-day helpers and SessionReview are not ported. |
| `ProgramsMeso.swift` | `programs.mjs` (existing) + `program-generator.mjs` `phaseSplit` | Phase recipes and the share-split arithmetic (tested equal to `mesoTemplate`). The SwiftUI views are not ported here (the web UI already has its own). |

Extensions over Swift (clearly not in the Mac app): `jointSafe` / `preferLongevity` / `extraFlags` context options, injury tags for Wrist, Hip, Neck and Elbow (`EXTRA_FLAGS`), and everything in sections 2-7.

## 2. Answers

Onboarding (steps 8 and 9, after the Mac app's seven) and Settings › Programming Profile collect:
ranked priorities (Build muscle, Get stronger, Longevity & healthspan, Mobility & range of motion, Lose fat, Conditioning & endurance, Sport performance; drag or ▲▼), age (onboarding step 3), sex, training age, injuries (Shoulder, Knee, Low back, Wrist, Hip, Neck, Elbow), equipment (step 6), days/week, session length.
Stored on the training record as `programming`; onboarding sets `onboarded`, so returning users never redo it. The built program is stored as `customProgram` and its schedule/mesocycle phases replace the current ones.

## 3. Weights

`w_i = 0.6^rank`, normalised to 1. Ranked first ≈ 0.42, second ≈ 0.25, third ≈ 0.15, the rest share ≈ 0.18.
Training age → experience: <1 y Beginner, 1-2 Intermediate, 3-5 Advanced, 6+ Expert.

## 4. What the weights drive

- **Session mix:** Swift `candidates()` for the goals of the top three priorities; the candidate whose strength/cardio/mobility share best matches `mixTargets(w)` wins (0.1 penalty per rank below first).
- **Intensity / rep ranges:** strength days undulate between the top two priorities (top three from five lifting days) by largest remainder: muscle → hypertrophy, strength → heavy, longevity → foundation, fat loss → circuit, conditioning → endurance, sport/mobility → general. Reps then come from Swift `reps()`/`makeItem()`.
- **Exercise selection:** Swift `ranked()/pick()`; joint-safe selection when longevity weight ≥ 0.3, longevity is first, or age 55+; lower-risk variations sorted first from age 40 or longevity weight ≥ 0.15.
- **Weekly volume:** per group, `Σ w × targetRange(goal)` (Swift ranges from SmartCoach MEV/MAV/MRV), then × age factor, top × sex factor, capped at MRV × age × sex. Floors scale down when the week has less lifting time than 3 × 45 min of lifting. The fitter cuts sets until every group is ≤ cap (hard), balances push:pull to ≥ 0.67, then adds sets/accessories toward the floors while the session still fits.
- **Mobility block:** `w.mobility ≥ 0.12` → 5-12 min of drills on lifting days (balance drills when 55+ or longevity ≥ 0.2).
- **Conditioning block:** `w.conditioning + w.fatloss ≥ 0.25` → 6-15 min Zone 2 (conditioning-led) or 30/30 intervals (fat-loss-led) after lifting.
- **Power block:** `w.sport ≥ 0.12` → box jumps (low box for beginners), KB swings, or med-ball passes with a knee/hip injury.
- Add-on blocks never take more than 30% of a session; their minutes come off the lift budget.

## 5. Age and sex

| Tier | Volume | MRV | Max loading weeks | RIR floor | Selection |
|---|---|---|---|---|---|
| under 40 | 1.0 | 1.0 | 6 | 1 | Swift default |
| 40-54 | 0.9 | 0.9 | 4 | 1 | lower-risk first |
| 55+ | 0.8 | 0.8 | 3 | 2 | joint-safe only, balance drills |

Female: top of each range and MRV × 1.1, isolation rep ranges +2 at the top. Male / not stated: no change.

## 6. Mesocycle

Loading weeks = round(Σ w × base) with base muscle 5, longevity 5, others 4; +1 for beginners; clamped 3…tier max. Then one deload week.
Volume factor ramps from 0.85 to `1 + 0.3 × (muscle + 0.5 strength + 0.3 sport)` (half the ramp at 55+), never past a group's cap.
RIR falls from 3 to `max(tier floor, 1, round(3 − 2.2 × (muscle + strength + 0.5 sport)))`; deload = half the sets at RIR 4.
Phases use the Mac app's recipe for the top priority, plus a Deload phase.

## 7. Combiner

`combinePrograms(sources, answers)`: any of the 16 catalog programs and/or "My priorities". Days are taken round-robin in the user's order of preference up to days/week; sources beyond that fold their first day's lifts into existing days. Catalog lift names are classified to Swift patterns/muscles; injured or equipment-impossible lifts are swapped with Swift `pick()`; sessions are trimmed to the session length; the same volume fitter enforces MRV; one mesocycle is built from the user's top priority plus the sources' goals. `editProgram` supports set changes (capped so no group passes MRV, with a warning), rep changes, add/remove exercise, move/rename/remove day.

## 8. Audit

`auditProgram` adapts the v7 science audit (main@682a997, `science.mjs`): volume vs floors/caps 30%, frequency (2×/week) 15%, push:pull and quad:posterior balance 15%, injury safety 15%, recovery (back-to-back calendar days hitting the same region hard, deload present) 10%, priority fit for the top three 15%.
Test grid (7×6 priority pairs × ages 25/45/65 × 3-6 days × full gym/bodyweight, 60 min): every program ≥ 90 and no group over MRV.

## Known gaps

- 2-day or 30-minute weeks can score 85-89: there is not enough time to hit every floor twice a week. The audit says so in its deficiencies.
- Placement is a greedy recovery cost, not the Swift exhaustive cost search, so a 4-day full-body week can still put two full-body days back to back (flagged by the audit).
- Rolling (days on/off) schedules are supported by `slots()` but the generator plans weekly days only.
- Wrist/Hip/Neck/Elbow tags and the catalog-name keyword rules are web-only judgement calls, not Swift data.
