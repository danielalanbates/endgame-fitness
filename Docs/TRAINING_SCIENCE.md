# Training Science Engine

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · batesai.org · help@batesai.org

Source: `Web/local-app/science.mjs` (pure, no imports; mirrored to `Server/functions/_lib/science.mjs`). Tests: `Web/local-app/tests/science.test.mjs`.

## Exports

| Export | Purpose |
|---|---|
| `oneRmFactor(r)`, `e1rm(w, reps, rir)`, `bestE1rm(sets)`, `loadFor(e1rm, reps, rir)` | Epley/Brzycki blend (Brzycki faded out above 10 reps); RIR added to reps |
| `rpeToRir`, `rirToRpe`, `plateStep`, `roundLoad` | Effort scale + 1.25 kg / 2.5 lb micro-loading |
| `prescribe({sets, low, high, targetRir, unit, lower})` | Double progression + RIR autoregulation. Actions: `start`, `reps`, `load`, `reduce`, `recalibrate`, `harder-variation` |
| `VOLUME_LANDMARKS`, `landmarks(muscle, level)`, `REQUIRED_MUSCLES` | Weekly-set MV/MEV/MAV/MRV per muscle (beginner ×0.8, advanced ×1.15) |
| `mesocycle({weeks, goal})`, `weeklySetsFor(muscle, t, level)` | MEV→top-of-MAV ramp (<MRV), RIR 3→1, final deload week (½ sets, RIR 4, 90 % load) |
| `shouldDeload(signals)` | Scheduled + fatigue deload (readiness ≤2, RIR drift ≥2, e1RM drop ≥5 %, 2 missed-rep sessions) |
| `DUP`, `dupRange(goal, exposure)` | Daily undulating rep ranges per goal |
| `inferMeta(name)`, `SECONDARY`, `JOINT_STRESS`, `INJURIES`, `allowedEquipment`, `candidates`, `selectExercise` | Exercise metadata, equipment + injury filtering (shoulder, knee, lowBack, wrist) |
| `detectPlateau(history, {window, minGainPct})`, `swapExercise`, `e1rmHistory(sessions, id)` | Plateau = last 4 exposures fail to beat prior best e1RM by 1 % → swap variation |
| `strengthRates(sessions)`, `adherenceWeeks(sessions)` | Outcome telemetry: e1RM change per 30 days per loaded lift; share of the last 12 weeks with a training session |
| `weighinTrend(weighins)`, `recommendCalories({calories, goal, trend})` | Adaptive nutrition: median scale-weight trend as %/week; ±10 % calorie moves against the goal band, diet break after a 6-week stall |
| `generateProgram(library, profile, {week, mesoWeeks})` | Evidence-based plan; each muscle ≥2×/week, ≤6 sets/muscle/session, time-budget scaled; output is `makePlan`-compatible + `science` block |
| `auditProgram(program, ctx)`, `AUDIT_WEIGHTS` | Scores any program 0–100 with concrete `deficiencies` |

Engine additions (`engine.mjs`, backward compatible; `makePlan`/`nextLoad` unchanged): `Science` namespace, `makeSciencePlan(p, opts)`, `nextLoadScience(p, id, low, high, targetRir)` (adds `plateau` and `swap`), `auditPlan(p, plan?)`. `native-programs.mjs`: `catalogAsProgram(entry)`.

## Audit dimensions (weights)

| Dimension | Weight | 100 means |
|---|---|---|
| volume | 18 | every required muscle between MEV and MRV |
| frequency | 14 | each major muscle ≥2×/week |
| balance | 8 | push:pull and quad:posterior ≥ 0.67 / 0.5 |
| repRanges | 5 | ranges within 1–30 and ≥2 wide |
| undulation | 8 | each multi-exposure muscle sees ≥2 rep ranges |
| progression | 14 | `double+rir` (double only 65, linear 50, none 0; inferred from low<high if undeclared) |
| autoregulation | 10 | every exercise has RIR 0–4 |
| periodization | 10 | volume ramp 40 + scheduled deload 35 + fatigue deload 25 |
| plateau | 5 | plateau detection declared |
| selection | 8 | equipment fit, no injured joints, compound rest ≥60 s |

## Measured results (2026-11-28)

- Generated: ≥90 for all 108 combos of gym/dumbbells/bodyweight × strength/muscle/balanced × 3–6 days × 45/60/90 min (tested). 2–3 days × 20–30 min scored 91–93 (spot check, not in tests).
- Bro split 3×10 fixed weight: <50 (tested). Native catalog programs: 33–61, all below generated.
- Old `makePlan` (4d gym muscle): 59.

## Known gaps / next steps

- App UI does not call `makeSciencePlan` / `nextLoadScience` / `auditPlan` yet (out of scope this pass). Wire: plan creation, set prescription, and a "Program audit" card on the custom-program builder.
- `validateState` rebuilds `p.plan` with `makePlan` on import, so a science plan is replaced on backup restore. Store `p.planKind = "science"` and branch there.
- Library has no arm isolation; arms only get indirect volume and are not required by the audit.
- Generated 4-day gym plan has push:pull 16:10 (vertical press counted as push); balance 97.
- Landmarks are population heuristics, not individually calibrated; next: adjust per muscle from RIR drift + soreness feedback.
