# Purposeful cardio (7.28.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Daniel: "I don't like being told to pick a random zone 2 modality. I want specific elite programming, which is always purposefully chosen."

Before 7.28.0 a Zone 2 block read "Zone 2 Cardio (bike or rower)" or listed every machine the player owned. Now **every cardio block names one activity and says why** (`cardio-modality.mjs`, pure and tested). Nothing in a generated program tells the player to pick.

## What gets an activity

| Block | Role | Example |
|---|---|---|
| Zone 2 session | `zone2` | Zone 2 Cardio (Bike) |
| The long session of a goal (long run, long ride) | `long` | Zone 2 Cardio (Easy run) |
| Warm-up pulse raiser before lifting | `pulse` | Warm-up: Easy Cardio (Rower) |
| Easy build before a Zone 2 session | `pulse` | Warm-up: Easy Build to Zone 2 (Bike: start very easy, raise the pace gradually) |
| Conditioning finisher | `finisher` | Conditioning Finisher: 30 s hard / 30 s easy (Bike) |
| VO2max intervals | `intervals` | VO2max Intervals: 4 min hard / 3 min easy (Hill run) |
| Second sessions (two-a-days) | `zone2` | built from that day's lifting |

Each of these items carries `why` (one sentence, shown on the workout card and under the cardio's name on the Program page) and, for Zone 2, `how` (how to do it, plus an estimated heart-rate band when no max was tested).

## How the choice is made (in this order; `chooseModality`)

1. **Walls** (never crossed): an injured joint rules an activity out (`BLOCKED_BY`: knee/hip → run, stairs; low back/shoulder → row, ski; shoulder → swim; shoulder/elbow/wrist → air bike), the player's equipment (explicit cardio gear if any is ticked; the Full Gym preset assumes bike, rower, treadmill, elliptical; running and walking always exist; swimming only for swim and triathlon goals), and age-sparing choices.
2. **The week around it**: easy cardio the day before or after heavy leg training moves off the legs (run and stairs are dropped; bike, rower and walking stay). The long session keeps its goal activity unless it lands next to or on a leg day. A warm-up pulse raiser matches what the day trains (legs lifting: bike or walk; upper lifting: rower).
3. **The goal's family** (`FAMILY_OF`): running goals run, rowing goals row, swimming goals swim, cycling goals ride, hiking and ruck goals walk or ruck, CrossFit and Hyrox rotate bike, rower and run (keeping the goal's own machine in the mix), triathlon rotates its three sports, fat loss uses low-cost walking and bike, general strength uses bike, walking and rower. With no goal the questionnaire aim decides.
4. **Rotation** (`k`): goals that blend sports rotate by how many cardio days came earlier in the week, so a triathlete does not swim five days running. Second sessions keep counting after the main days.

The reason string is built from the difference between the ideal choice and the chosen one ("Your knee rules out running, so the same easy aerobic work is done on the bike." / "It follows heavy leg training, so do it on the bike: no pounding or muscle damage on tired legs.").

## Rules for the next AI

- Never add a cardio list, "or", or "pick" to a generated name. `tests/cardio-modality.test.mjs` sweeps all 80 goals x injuries x equipment and fails if it finds one.
- A change here changes generated programs: bump `MODEL_VERSION` (now 8) and the fingerprint in `tests/model-version.test.mjs`.
- `daysAround(specs, week)` wraps Sunday to Monday for a plain Monday to Sunday week.
- `exercise-guides.mjs` `guideKey` strips brackets before cutting at the colon, because the warm-up name has a colon inside its bracket.
- Not done: letting a player say "I prefer the bike" (a preference would sit below the walls and the goal, and show as an override banner, like the other overrides).
