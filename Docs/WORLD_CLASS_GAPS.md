# Endgame Fitness inadequacies — the road to world-class in every domain

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

Honest audit (2026-12-07): the app is a good evidence-based generalist with the best adherence
story in its class, but "best possible for world-class goals in each domain" is unproven. The 224+
unit tests prove the software is correct, not that the physiology works. Each item below names the
gap, the current state with file pointers, and the acceptance criteria that closes it. Work them in
order; check the box when the criteria (including tests) pass on `main` and live.

## Objective 1 — Outcome telemetry (strength rate + adherence) [DONE]

- Gap: no measured outcomes. No strength-gain rates, no retention curves, no comparison to anything.
- Was: Progress tab showed totals, PRs, volume trend, calendar — but never a rate (am I gaining?).
- Closed by: `science.mjs` `strengthRates()` + `adherenceWeeks()`, "Strength Rate" and "Consistency"
  cards on the Progress tab, tests in `science.test.mjs`.

## Objective 2 — Individual volume calibration (per-muscle landmarks from your own data) [DONE]

- Gap: `VOLUME_LANDMARKS` are population heuristics (`Docs/TRAINING_SCIENCE.md` says so outright).
  Two lifters with the same profile get the same targets regardless of how they actually respond.
- Files: `Web/local-app/science.mjs` (`landmarks()`), `program-generator.mjs` (`volumeTargets()`).
- Close when: per-muscle MEV/MAV adjust from the user's own RIR drift + logged volume (up when the
  user grows at the floor, down when RIR collapses above it), bounded (never below 0.7× / above 1.3×
  the population landmark), with unit tests on synthetic histories and no change for users without
  enough history (falls back to population landmarks).

## Objective 3 — Adaptive nutrition loop (fat-loss domain) [DONE]

- Gap: nutrition is calculators only (`views-train.mjs` Tools: TDEE, macros). No bodyweight-trend
  intake adjustments, no adherence loop, no diet breaks — the part that actually drives fat loss.
- Files: `Web/local-app/views-train.mjs` (`TOOLS`), `tools.mjs` (`X.macros`).
- Close when: daily bodyweight logging exists; weekly trend adjusts calorie targets up/down by rule
  (e.g. ±10% when the trend misses the goal rate two weeks running); stalls trigger a diet-break
  recommendation; all of it unit-tested on synthetic weigh-in series.

## Objective 4 — Assessment-driven mobility (range-of-motion domain) [DONE]

- Gap: mobility is priority-ranked generic drills (`smart-planner.mjs` drills, `extrasPlan` quotas).
  Nothing ever measures the user's range of motion, so drill selection can't target actual restrictions.
- Files: `Web/local-app/smart-planner.mjs`, `program-generator.mjs` (`extrasPlan`, `extraQuotas`).
- Close when: a 5-minute self ROM screen (shoulder, hip, ankle, T-spine pass/fail per side) steers
  drill selection toward failed patterns; re-screening every mesocycle updates programming; unit tests
  map screen outcomes to drill choices.

## Objective 5 — Strength competition readiness (strength domain) [DONE]

- Gap: general progression only. No peaking/taper block, no attempt selection, no meet-prep handling
  for powerlifting/Olympic lifting.
- Files: `program-generator.mjs` (`buildMesocycle`), `program-model.mjs` (`prescribeSets`).
- Close when: a strength-first user can opt into a dated peaking block (volume taper, intensity hold,
  RIR → 0 in the final week, deload timed to the date) with unit tests on the taper shape.

## Objective 6 — Conditioning dose verification (conditioning domain) [DONE]

- Gap: zone 2 is prescribed by time (`zone2()` minutes) with no heart-rate personalization and no
  verification the dose landed (no wearables: web-only, no HealthKit by design — see `HANDOFF_MUSE.md`).
- Files: `program-generator.mjs` (`zone2`, `extraQuotas`), `smart-planner.mjs`.
- Close when: zones anchor to a self-test (talk-test/nasal-breathing check or a 20-minute HR drift
  field test the user can enter); sessions record RPE/drift so the next block adjusts duration;
  unit-tested. Full wearable sync stays out of scope until a native client exists.

## Objective 7 — Sport-specific blocks (sport domain) [DONE]

- Gap: "sport performance" is generic power + conditioning (`powerBlock`, finishers). Nothing models
  any actual sport's demands.
- Files: `program-generator.mjs` (`buildProgram` power/finisher blocks).
- Close when: at least two sport templates (e.g. court/field repeat-sprint ability, grappling grip +
  isometric emphasis) change session composition measurably, with unit tests on template differences.

## Objective 8 — Human-coach escape hatch (all domains) [DONE]

- Gap: open-loop software can't see technique, pain behavior, or medical complexity. No pathway from
  "the app can't solve this" to a human.
- Close when: red-flag rules (e.g. injury checkboxes + pain-pattern logging, repeated missed-rep
  sessions on one lift, plateau swaps exhausted) surface a "get eyes on this" card linking
  `help@batesai.org` coaching review; rules unit-tested. This is product copy + rules, not a hire.

## Objective 9 — Wearable / HealthKit integration [BLOCKED: auto-sync; web-only part DONE]

- Gap: no sleep, HRV, resting-HR or step-count inputs; readiness is self-report by omission.
- Blocked on: a native client. Web-only by owner decision; no HealthKit, no App Store membership
  (`HANDOFF_MUSE.md` §5). Do not attempt auto-sync until that decision changes.
- Web-only part (done): manual wearable-test inputs — tested max HR anchors Zone 2 bands
  (Objective 6), daily weigh-ins feed the adaptive nutrition loop (Objective 3). No background or
  OAuth wearable sync exists by design.

## Objective 10 — Social safety before broad promotion [DONE, 7.9.2]

- Gap (2026-12-07): friend codes are self-reported; no block/report flows or rate limits.
- Closed by: block and report controls on feed, friends, guilds, duels and boards (`views-community.mjs`);
  server limits of 20 reports/day, 200 kudos/day and 10 duels/week (`social-api.mjs`); quarantine from feeds
  and boards after 3 distinct reporters within 30 days, each at least 7 days old (`flaggedIds`, 7.9.2).
  Tests: `Server/tests/social.test.mjs`.
- Still open, not blocking: reports are saved but reviewed only by hand (`Docs/MODERATION.md`); no appeal
  path; sign-in is the only sybil barrier; quarantine does not hide duels.

## Standing rules for this list

- One objective at a time; all repo gates green (`npm test`, `npm run build:web`, cache-busting hash)
  before the merge that closes it. Merging releases to real users — verify with
  `node scripts/check-live.mjs <sha>` like every other release.
- Never claim a physiological outcome that the telemetry (Objective 1) cannot show.
- This repository is public: no secrets, no personal data, no training logs in commits.
