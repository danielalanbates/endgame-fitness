# Nutrition (merged from Portion Daily, 7.76.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. help@batesai.org

Daniel (2026-12-19) merged Portion Daily into Endgame Fitness so one app covers training and food.
Portion Daily stays live at batesai.org/portion-daily; this is the same coaching inside Endgame Fitness.

## What moved over

| Portion Daily piece | Endgame Fitness home |
|---|---|
| Exact targets, protein floor (`engine/targets.js`) | `nutrition.mjs` `dailyTargets()` (Mifflin-St Jeor BMR × activity, goal adjustment) |
| Hard rules as code (`engine/rules.js`) | `nutrition.mjs` `checkFood()` + `RULE_PRESETS`; one gate for search, planner and logging |
| Food logging, day totals, what-to-eat-next | `views-nutrition.mjs` Nutrition tab (Progress group on phones, sidebar on desktop) |
| Meal planner (allowed foods only, swap by rebuild) | `planDay()` + "Build today's plan" |
| Weight trend / adaptive direction | `weightTrend()` (least-squares kg/week) |
| All settings (goal, diet style, meals/day, presets, banned list) | Settings → Nutrition (`nutritionSettingsCard()`) |
| Body stats | Reuses the training profile (weight/height/age/sex already asked in setup) |

Data is per-player in `localStorage` (`endgamefitness.nutrition.v1.<playerId>`): settings, daily log,
weigh-ins, custom foods, wearable imports. No server change, no migration, no `ef_` table — nutrition
syncing to the account is a named next step, not part of this merge.

Kept honest from Portion Daily: word filters cannot see cross-contamination or wrong labels; the tab
says so wherever rules are on. Protein is a floor to clear, never a ceiling.

## Sleep

No sleep tab (Daniel 2026-12-19: it would be wasted space). The Nutrition tab carries one sleep card:
target defaults to 8 h (Settings → Nutrition), advice compares last imported/logged sleep to it.

## Wearables — what a website can and cannot do

| Route | Works on the web? | Status here |
|---|---|---|
| BLE heart-rate strap/watch (Web Bluetooth) | Yes — Chrome/Edge/Android, not Safari/iOS | Built: Nutrition tab → Connect heart-rate device (`wearable.mjs`) |
| Apple Health / Google Fit / generic CSV export file | Yes, everywhere | Built: import parses steps, resting HR, sleep, weight; weight feeds the trend |
| HealthKit (iPhone), Health Connect (Android) direct sync | No web API exists | Needs a future native shell; not faked |
| Fitbit / Garmin / Whoop cloud sync | Needs server OAuth + vendor approval | Possible later via the existing API; not built |

## Brand domains (checked 2026-12-19, RDAP)

`endgamefitness.com` is registered (parked "under construction", Squarespace). Available to register:
`endgamefit.com`, `getendgamefitness.com`, `myendgamefitness.com`, `trainendgame.com`, `portiondaily.com`,
`endgamefitness.app`, `endgamefitness.io`. Taken: `endgame.fitness`, `tryendgame.com`, `playendgame.com`,
`goendgame.com`, `endgamehq.com`, `endgametraining.com`. Recommendation: register `endgamefit.com`
(short, ownable) + `portiondaily.com` (defensive), endgamefitness.app is the live home since 7.86.0 (batesai.org/endgamefitness redirects there).
Availability changes; re-check before purchase, and a trademark search is separate from domain availability.
