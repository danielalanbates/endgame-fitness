# Athlete Percentile Reference Datasets

Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Saved offline inside `Web/local-app/athlete-percentiles.mjs` (`HISTORICAL_DATASETS`, pulled December 26, 2026). Used by the Home screen endgame countdown card to show an honest **Top X% of \<goal\> athletes** estimate based strictly on the player's logged workouts, entered 5-rep maxes, bodyweight, and selected goal.

## Saved Distributions (`[10th, 25th, 50th, 75th, 90th, 95th, 99th]`)

| Dataset | Metric | Source | Notes |
| :--- | :--- | :--- | :--- |
| `dots` | Raw full-power DOTS score | OpenPowerlifting historical raw full-power archive | Best total per lifter; male `[264.1..495.9]`, female `[224.6..481.0]`. Skewed toward active competitors, higher than general gym population. |
| `lifts` | 1RM / bodyweight ratio (`squat`, `bench`, `deadlift`, `press`, `row`, `hip`, `snatch`, `cleanjerk`) | Strength Level published standards | Interpolated from Beginner / Novice / Intermediate / Advanced / Elite ratios. |
| `reps` | Strict max reps (`pullups`, `pushups`) | Strength Level published rep standards | Evaluated from logged bodyweight sets over the last 180 days (weighted/assisted excluded). |
| `races` | Finish time in seconds (`5k`, `10k`, `half`, `marathon`, `hyrox`) | RunRepeat global race meta-analyses & HYROX 2024–2025 Open distributions | Lower seconds = faster percentile. Only applied to logged runs/events covering at least 90% of race distance. |
| `weeklyCardioMin` | Mean weekly aerobic minutes (28-day window) | CDC / ACSM U.S. adult physical activity surveillance (NHIS) | ~47% meet 150 min/wk; top ~20–25% reach 300+ min/wk; top ~5–10% reach 450+ min/wk. |

## Honesty & Safety Rules

- Returns `null` (no rank shown) when the player has no matching real metric (e.g., no bodyweight for lift ratios, no logged runs/cardio minutes, no matching 5RM).
- Every displayed ranking includes the metric used and notes it is an unofficial estimate vs. published benchmarks.
- Unspecified sex uses the midpoint of male and female curves.

## Refreshing Data

1. Re-query OpenPowerlifting raw full-power DOTS percentiles, RunRepeat race-distance distributions, Strength Level ratios, HYROX Open distributions, and CDC/NHIS aerobic surveillance.
2. Update `HISTORICAL_DATASETS` and `updated` dates inside `Web/local-app/athlete-percentiles.mjs` and this document.
3. Run `npm test` (including `Web/local-app/tests/endgame-countdown.test.mjs`) and `node scripts/build-web.mjs`.
