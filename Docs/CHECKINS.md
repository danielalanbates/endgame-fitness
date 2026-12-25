# Workout check-ins (7.23.0; conditions 7.65.0; skip re-asks 8.12.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://endgamefitness.app/ · Support: help@batesai.org

Daniel (2026-12-13): "Can we work in beginning and exit questionnaires to workouts to better understand where the user is at?"

## What it does

- **Before a workout** (sheet "Quick check-in"): energy (1 to 5), sleep (under 5 / 5 to 6 / 7 to 8 / 9+ h), body (fresh / muscles sore / joints sore + which joints), stress (low / medium / high), and "Anything going on today?" (7.65.0): headache, migraine, dizzy, sleepy, sick, fever, nausea, congested, sore throat, allergies — pick as many as apply. Every answer is optional; Skip starts the workout untouched.
- **After a workout** (sheet "How did that go?", opened when the player taps Finish): pain first (none / mild / sharp + where — entered before effort so a hurt finish is logged first), then how hard it felt (easy / about right / hard / brutal), energy left (drained / OK / great), "next time I'd like it" (easier / the same / harder), one optional note (200 characters). The ✕ goes back to the workout; Skip finishes without answers.
- **Asked once a day (7.41.0).** Daniel (2026-12-16): "it's asking me how i slept for my 2nd session of the day. past the first session, the answers should just be saved and it should not ask questions again before the session". The before sheet only opens for the day's first workout (local calendar day). Start saves `t.dayCheckin = { day, pre }`; Skip or ✕ saves `{ day, skipped: true }`. Later workouts that day open with no sheet: saved answers are put on the workout and trim it the same way (note "Using your check-in from earlier today."). A skip only sticks once exercises have been done (8.12.0; Daniel: "if the user had not done any exercises of a workout the questionnaire should come up again"): skipped with nothing logged yet, the sheet comes up again at the next workout start; a completed set in the open workout or a session finished today settles it (`checkins.mjs` `exercisesDoneToday`). A workout finished today that carries `checkin.pre` (another device, or saved before 7.41.0) also counts. Logic: `checkins.mjs` `dayCheckin`, `rememberDay`; view: `views-checkin.mjs` `askBefore`. The after sheet is still asked after every workout. `t.dayCheckin` stays on the device (not in the account save); the session fallback covers a second device once the first workout has synced.
- Recovery Sessions and Steps Walks are not asked (`askAbout`). Workouts with no ticked set never reach the after sheet. Settings has one switch, "Quick check-in before and after workouts" (`settings.checkins`, default on); off hides both sheets.

## What it changes

| Answer | Effect |
|---|---|
| Readiness 70 to 100 | Nothing. The plan stands. |
| Readiness 45 to 69 ("ok") | Planned loads on lifts not yet ticked go down 5% (rounded to loadable plates), +1 in reserve on lifts with a RIR target. Note stays on the workout screen. |
| Readiness under 45 ("low") | Same, 10%, plus a line suggesting a Recovery Session and going easy on any sore joint. Nothing is skipped; every number can be edited. |
| Mild condition (sleepy, headache, congested, sore throat, allergies) | Loads trimmed 10% (2.5% more per extra mild condition, 20% at most, never looser than the readiness trim), at least 2 more in reserve and never fewer than 3 left. Headache also skips head-below-heart moves for today. |
| Moderate condition (migraine, sick, nausea) | Light work only: heavy compounds, power work, metcons, hard intervals and ramp-up sets fold away as skipped for today (undoable, not counted); zone 2, mobility, warm-ups and easy technique stay, loads trimmed 40%, at least 4 in reserve. Migraine also skips head-below-heart moves. |
| Severe condition (fever, dizzy) | Rest is the recommendation, in plain words. Only very light movement stays in (walk, mobility, balance, stability); everything harder is skipped for today. Copy says it is not medical advice and a fever or dizziness that does not settle needs a clinician. |
| Sharp pain after | A note on the Program page: log it on that lift so the program swaps it out, see a clinician if it does not settle. Never medical advice. |
| Same sore area in 3 of the last 5 | Program-page note naming the area. |
| 3 hard/brutal in a row | Note: the plan may be too much, step the goal down or add a rest day. |
| 3 easy in a row | "Room to push" note. |
| 3 low-readiness starts in a row | Note about sleep, stress and a lighter week. |

Conditions alter that day only: the once-a-day answers are reused for later sessions, so every session today adjusts the same way, and tomorrow returns to the normal program. The highest selected tier wins. The check-in never rewrites the saved program (so `MODEL_VERSION` is unchanged); it only trims or folds away parts of today's open workout and writes notes. Logic: `checkins.mjs` `CONDITIONS`, `conditionTier`, `adviceFor` (mode `trim`/`light`/`rest`), `exerciseVerdict`; applied in `views-checkin.mjs` `usePre`. Conditions save as `session.checkin.pre.conditions` (whitelisted, catalog order) and sync in `sessionsMeta` like the rest; no migration. Using the answers to re-plan volume or loads between mesocycles is the next step (see below).

## Where it lives

| Piece | File |
|---|---|
| Pure logic: constants, `normalizePre/Post/Checkin`, `readiness`, `adviceFor`, `summarize`, `flags`, `describe` | `Web/local-app/checkins.mjs` |
| Screens and actions: `preCheck` / `postCheck` sheets (`ckPick`, `ckArea`, `ckPreSkip`, `ckPreSave`, `ckPostSkip`, `ckPostSave`), `activeNote`, `checkinBlock`, `checkinBanners`, `checkinCard` | `Web/local-app/views-checkin.mjs` |
| Hooks: `startScheduled` asks before; `finishWorkout` asks after, `finishWorkoutNow` does the old finish; `finishSession` writes `session.checkin` | `views-train.mjs` |
| Program page notes | `views-programming.mjs` (`checkinBanners`) |
| Progress card "How you've been feeling" (last 28 days, readiness sparkline) | `views-train.mjs` (`progressView`) |
| Cloud save: `sessionsMeta[id].checkin` out, `mapLegacySessions` back in | `account-sync.mjs` |

Stored on each session as `session.checkin = { pre, post }`, whitelisted by `normalizeCheckin` (junk and unknown keys are dropped, areas must be in `PAIN_AREAS`). `pre.trim` records the factor applied. It stays inside the 3 MB cloud-save limit (tens of bytes per session). Personal answers live only in the player's own save and the signed-in cloud save; nothing goes to GitHub or any outside service.

## Readiness score

`readiness(pre)` is 0 to 100 from whichever answers exist, re-weighted over the answered ones: energy 40%, sleep 25%, soreness 20%, stress 15%. One answer is enough. `adviceFor` maps it to good / ok / low as above. Thresholds and factors are judgement, not research: tune them in `checkins.mjs` and update `tests/checkins.test.mjs`.

## Not done yet (next steps for a future AI)

1. Feed the answers into the next mesocycle: repeated "too hard" should lower volume a notch, repeated "too easy" raise it; `program-generator.mjs` would read `program.checkinTrend` and `MODEL_VERSION` must be bumped when it does.
2. Use the pain areas to suggest adding an injury to the profile (today the note only says to log it on the lift).
3. Public profile or coach views of readiness (deliberately not shown to others for now).
4. Real-phone check of the sheets (keyboard over the note box, small screens). Only desktop-emulated 390 px browser runs have been done.
