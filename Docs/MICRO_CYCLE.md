# Micro-cycle regulation (week to week, per lift)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Support: help@batesai.org

## What it does
Each lift's next prescription is adjusted from its last session (within 14 days). It sits after SmartCoach has chosen the week's load and sets, so SmartCoach's choice still stands unless a rule below changes it.

| Last session | Sets next time | Load next time |
|---|---|---|
| Every set reached the top of the rep range, nothing missed | +1 (capped at the program's base sets + 1) | up one loadable step, from the heaviest weight used |
| A set missed (fewer sets done than planned) | −1 (never below 2) | held at last time's heaviest, never above it |
| Every set beat the top of the range by 2 or more reps | +1 (same cap) | up two steps |
| A set below the bottom of the rep range | unchanged | down one loadable step |
| Pain flagged on the lift (watch or stop) | −1 (never below 2) | held at last time's heaviest |
| Otherwise | unchanged | unchanged |

Deload weeks, metcon, timed and intensifier protocols (myo, rest-pause) are not touched. 5/3/1 waves change only for pain. A session at another rep range, or in a deload week, is skipped when looking for "last session". A lift with no session in the last 14 days is not touched.

Every change is written into the exercise's coach note, e.g. "Last time every set reached 12 reps: one more set and load up."

## Where it lives
- `Web/local-app/micro-cycle.mjs`: `lastExposure(sessions, ex, now)` and `regulate(rx, ex, opts)`. Pure.
- `Web/local-app/program-model.mjs` `prescribeSets`: calls `regulate` after SmartCoach and before the owned-weight snap.
- `Web/local-app/views-train.mjs`: `finishSession` stores `plannedSets` (sets the exercise was planned with) and the rep range on each session exercise. The four `prescribeSets` call sites pass `pain: painRestrictions(...)`.
- Tests: `Web/local-app/tests/micro-cycle.test.mjs` (rules, lookback, two real-program checks through `prescribeSets`).

## Limits to know
- Progression is per exposure. A lift trained twice a week can step up twice a week after two clean sessions. Load stays capped by the owned-weight snap.
- Cross-device: the synced copy of a session is a compact form (`account-sync.mjs` `mapLegacySessions`) and may not keep `plannedSets` or the rep range. In that case the rep range comes from the current program, and `plannedSets` falls back to the planned count for the current week. Same-device history is complete.
- A lift skipped entirely leaves no session record, so it is not regulated. It is treated as "no session" after 14 days.
- The load rules compare against one number only: last time's heaviest weight. They raise to that plus one step, or cap at it. They never set a load from anything else.
