# Nutrition: driven by the training goal (7.90.0)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. help@batesai.org

Portion Daily is retired into this tab. 7.76.0 carried over a thin copy (most settings were lost); 7.90.0 brings the
whole engine and its settings, and adds what Portion Daily did not have: the training goal and the body choose the
nutrition block, and blocks run in training mesocycles.

## Pieces

| File | What it does |
|---|---|
| `diet-*.mjs` | Portion Daily's engine, unchanged in behavior: targets, safety screen, diet phases, energy use, weight trend, body estimate, food rules, week shape, USDA search |
| `diet.mjs` | Endgame layer: `goalKind`, `bodyMarkers`, `recommend`, `alignWeeks`, `tickPlan`, `roadmap`, `runDiet` (pure; tests in `tests/diet.test.mjs`) |
| `nutrition.mjs` | Settings shape and migration, food rules gate, diary totals, meal planner, Portion Daily import |
| `views-nutrition.mjs` | Tab, dashboard "Fuel for your goal" card, Settings → Nutrition |
| `foods-usda.json` | 12,881 foods (USDA FoodData Central, public domain), loaded on first search, then cached |

Rules and sources: [NUTRITION_SCIENCE.md](NUTRITION_SCIENCE.md).

## Bringing a Portion Daily diary across

The diary lives in the browser under batesai.org, which this app (endgamefitness.app) cannot read.
`batesai.org/portion-daily/` (website repo, `public/portion-daily/index.html`) downloads it; Settings → Nutrition →
"Import food diary file" reads it. Do not put a redirect back on that path.

## Account sync (7.91.0)

Signed out, the diary stays in the browser. Signed in (Google or Apple), it follows the account, including health
answers, so a safety restriction applies on every device.

| Piece | Rule |
|---|---|
| Storage | `ef_nutrition_items` (migration 0009): one row per item: a day's food, check-in, weigh-in, sleep, wearable row, plus settings, health, plan, own foods, saved meals |
| API | `GET/PUT /api/endgame/nutrition`, own rows only; account deletion removes them |
| Merge | `nutrition-sync.mjs`: each edit stamps its item; the newest wins |
| A device's first sync | The account wins for single values; food, saved meals and own foods from both sides are kept |
| Shared devices | Only the signed-in person's own player syncs; a diary stays with the first account it synced to |

## Servings first (7.93.0)

Search results with a labeled serving lead with it: the row reads "1 bar (60 g)" with the serving's
macros and the primary button logs one serving. The grams box stays for custom amounts; foods without
servings read exactly as before. Entries still store grams, so cloud sync, saved meals and the Portion
Daily import read unchanged. Seed foods: Kirkland Signature and Quest protein bars, canned coconut milk
(1/4-cup servings), homemade peanut-butter cookie and hazelnut chocolate treat. Follow-ups: show the
serving label on diary rows (entries would need to carry it), and per-serving custom foods.

## End date at 100% adherence (8.14.0)

| Piece | Rule |
|---|---|
| Module | `diet-adherence.mjs` (pure; tests in `tests/diet-adherence.test.mjs`): `dailyDeficit(v)`, `adherenceEnd(...)`, `setbackFromLog`, `daysText` |
| Shown | Goal card on the Nutrition tab, loss and recomposition blocks only: "Ends {date}", "Based on 100% adherence", days added so far, today's overage |
| After a log | Every logging action that adds calories to today (food, planned food, saved meal, whole plan, copied meal, swap in the log) appends "This will set you back X days, to the new date of Y." when the day goes further over target |
| Per-day snapshot | `daily[date].goalKcal` and `daily[date].deficitKcal`, written by `dietToday()` in deficit blocks and synced with the day. A day with nothing saved uses today's figures |
| Hidden | Gain and maintenance blocks, diet-break and time-off weeks, safety pauses, hidden numbers, and any safety verdict with `dailyNumber` or `streaks` off |
| Formula | Rule A9 in [NUTRITION_SCIENCE.md](NUTRITION_SCIENCE.md) |

Possible next: show the date on the Home "Fuel for your goal" card; let the coach read the setback.

## Goal-weight date from the weigh-in trend (8.18.0)

| Piece | Rule |
|---|---|
| Module | `diet-adherence.mjs` `trendEnd({ weights, block, today, goalKg })`, constants `TREND_END`; tests in `tests/diet-trend-end.test.mjs` |
| Shown | Goal card, under the end date, loss and recomposition blocks with a goal weight: "If your weigh-in trend keeps its pace, you reach {goal} on {date}." |
| Pace | Slope of the smoothed trend (`diet-trend.mjs` `weeklyRate`) from day 15 of the block, over at most the last 28 days. The trend lags real weight, so the date errs late rather than early |
| Needs | Day 22 of the block or later; 2+ weigh-ins in each of the last three 7-day windows; newest within 7 days |
| States | `early` (says the day a date comes), `few` (asks for two weigh-ins a week), `flat`, `far` (more than 8 weeks: no date, rule A8), `reached` (nothing shown; the block hands over), `date` |
| Hidden | Safety verdict with `weighIn` or `weightTargets` off, no goal weight, and everywhere the 8.14.0 end date is hidden |
| Formula | Rule A10 in [NUTRITION_SCIENCE.md](NUTRITION_SCIENCE.md) |

Possible next: a short "why" under the date (current trend and pace); use the planned pace instead of the observed one in the first 3 weeks; let Daniel choose a longer horizon if A8 is ever relaxed.

## Choosing the block

Body figures, best first: measured body fat; else an estimate from waist and height; else BMI (marked rough, and the
app asks for a waist). Bands: high = body fat 25%+ men / 35%+ women (or BMI 30+ without it); elevated = 20%+ / 30%+
(or BMI 27+); lean = 15% / 25% or under; under = BMI below 18.5.

| Goal asks for | high | elevated | middle | lean |
|---|---|---|---|---|
| Muscle | cut (beginner: recomposition) | cut (beginner: recomposition) | lean gain | lean gain |
| Strength | cut | recomposition if eligible, else maintain | beginner gain, else maintain | lean gain |
| Endurance, power-to-weight, look, health | cut | cut | maintain (look: recomposition or cut) | maintain |
| Sport, weight class, tactical | cut | recomposition if eligible, else maintain | maintain | maintain |
| Fat loss | cut | cut | cut | gentle cut |
| Recomposition | recomposition | recomposition | beginner only | beginner only, else gain |

The safety screen always wins (no deficit when underweight, pregnant, under 18 and so on). The thresholds for
recomposition and leanness are from the science file (C1, C6); the order "cut before gaining" for muscle goals at
elevated body fat is coaching judgment and the app says so.

## Blocks and mesocycles

- New user: 2 weeks at maintenance (G10), with a button to skip it.
- Cut and recomposition about 12 weeks, gain about 16, recovery at least max(8, half the cut) where a whole mesocycle
  allows (never under 4). Lengths are rounded so a block ends on a deload week.
- A diet break is placed on the deload week of a long cut (G3).
- Blocks change only at their end, when the goal or the user's choice changes, or for safety.
- Calories are held between weekly reviews; after 2 to 3 weeks of logging, energy use is blended from the user's own
  intake and weight trend (A6, A7).

## Not carried over (decide before building)

| Portion Daily feature | Why not yet |
|---|---|
| Barcode scanner, packaged and restaurant foods | Needs network lookups and about 2 MB more data |
| Vitamins and minerals level | 1.2 MB more data; no screen for it here |
| Recipes | Saved meals cover repeat meals; per-serving recipes are not built |
| Money pledges | Endgame has its own reward system; money stakes need care |
| Per-meal alarms, menstrual-cycle-aware trend window settings, photo body check | Alarms need a native shell; photo check was experimental |

## Next steps, in order

1. Barcode lookup (Open Food Facts) behind the same rules gate.
2. Let the coach read the block and today's intake.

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
