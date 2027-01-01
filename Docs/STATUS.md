# Endgame Fitness current status

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://endgamefitness.app/ · Support: help@batesai.org

Updated December 31, 2026.

## 2026-12-31: RIR on every exercise with reps (8.54.1)

What changed is in CHANGELOG [8.54.1].

- Root cause: the RIR rule (`effort.mjs` `hasReps`) treated any exercise with a protocol as a club-style block, so myo-rep and rest-pause lifts fell back to RPE. Warm-up drills were planned as one-minute blocks, and names containing "warm up" or "stretch" read as timed, so their reps were lost.
- `effort.mjs` `isClubBlock`: only metcon kinds and EMOM, AMRAP, Tabata and chipper protocols skip RIR.
- `plan-text.mjs` `namedReps`, `repCounted`, `planTracking`, `isRepDrill`: a rep count in a drill's name makes it one set of those reps; any plan with reps and no seconds is logged in reps. `core.mjs` `makeExercise` uses them, and `repDrill` exercises show a reps box with no load column.
- `account-sync.mjs`: lifts restored from the account stay rep-based even when the name reads like a timed block.
- Tests: `tests/rir-every-rep.test.mjs` checks every generated exercise with reps across 7 goals, 4 gear levels and 2 session lengths.

## 2026-12-31: GUI batch 5 (8.54.0)

What changed is in CHANGELOG [8.54.0]. Ideas 25 (quick weight chips), 46 (tap a chart point) and 50 (two-column workout on a Mac) from Docs/GUI_IDEAS.md are built.

### Layout checks (cloud headless browser, draft build with ?testmode=1)

| Layout | Browser size | What was tapped through |
|---|---|---|
| Mac | 1440x900 | Workout: two-column list with the current exercise marked, a list name scrolls to and flashes its card; weight chips +5 on Cable Flyes (20 to 25, set 2 followed, box kept focus). Progress: est. max point label opens, same point closes it; weekly sets bar label |
| Phone portrait | 500x992 (approximate; a real phone is about 390x844) | Workout: no side list, one column; weight chips -2.5 (25 to 22.5, set 2 followed, box kept focus). Progress: right-edge point label stays on screen, a tap outside closes it |
| Phone landscape | 844x600 (approximate; a real phone is about 844x390) | Workout: no side list; chips on a box near the top sat under the sticky page bar, fixed (see below) and checked again. Progress: left-edge volume point label stays on screen |

- The browser can't go narrower than 500 px or shorter than 600 px, so both phone sizes are approximate. No physical phone or Mac was used.
- Found in landscape: a weight box just under the sticky page bar opened its chips behind the bar. `revealChips` in `weight-chips.mjs` now scrolls just enough to show them.
- Whether a chip press keeps the keyboard up on iOS Safari and Android Chrome is not checked: the chips stop the press from taking focus (mousedown preventDefault), which desktop Chrome honours.
- The safety terms were never accepted. Test mode shows the "Our terms changed" banner, as intended.
- The est. max caption no longer adds a "tap a point" line: no how-to notes in the GUI.

## 2026-12-31: GUI batch 4 and a test mode for draft builds (8.53.0)

What changed is in CHANGELOG [8.53.0]. Ideas 10, 14, 24, 26, 29, 39, 40, 43, 44 and 45 from Docs/GUI_IDEAS.md are built.

### Layout checks (cloud headless browser, draft build with ?testmode=1)

| Layout | Browser size | What was tapped through |
|---|---|---|
| Mac | 1440x900 | Home, Settings side index, Workout page, finish flow and summary card, Progress |
| Phone portrait | 500x992 (approximate; a real phone is about 390x844) | Home, Train sub-tabs, Finish the Rest, delete last set with Undo card, Settings, player sheet, PIN box, Nutrition |
| Phone landscape | 844x600 (approximate; a real phone is about 844x390) | Home, finish flow, Settings, Nutrition, Resume bar placement |

- The browser can't go narrower than 500 px or shorter than 600 px, so both phone sizes are approximate. No physical phone or Mac was used.
- Swipe between days is covered by unit tests only; the headless browser can't do a touch swipe.
- The Undo button on the delete-set card was seen but not pressed: it closes after a few seconds, faster than a browser round trip. Unit tests cover it.
- The safety terms were never accepted. Home shows the "Our terms changed" banner in test mode, as intended.
- Test mode only runs on a *.endgame-fitness-app.pages.dev draft address with ?testmode=1. It must be checked on endgamefitness.app after release.

### Seen during checks, not changed in this batch

- Confetti shows on a partly done save.
- The finish dialog counted 15 planned sets while the day badge counted 17 on a chained day.

## 2026-12-29: Logged amounts edit in place, banned foods log with a warning, Finish sticks (8.50.0)

- **Logged rows edit in place**: every food in Meals today carries its own quantity box and unit picker; the amount converts through grams when the unit changes, macros follow, and deleting a row slides later rows' pending amounts down with them.
- **Typed amount wins on +**: tapping + logs exactly what the row's box holds, even when the box was never blurred; the entry remembers its portion so the editor reopens in servings.
- **The meal sticks**: logging keeps the meal select on that meal across reloads until the tab is left; tapping a meal's name sets the meal too (this was the Dinner-taps-landing-in-Lunch bug: the row name did nothing).
- **Save/Load on each meal row**: Save stores that meal under its name; Load opens a sheet of saved meals and logs one into that row's meal.
- **Banned foods log with a warning**: they keep their search row and + button with an inline "(banned: logging counts as overate)" warning instead of a blocked line; logging notes "Warning: banned food" and the entry wears the Banned badge. Allergy and preset blocks still block.
- **Closing the after-workout questions finishes when nothing is left**: the x used to abandon the finish and leave the workout in progress forever (Home kept asking to finish it); now it finishes if every set is done or skipped, and goes back to the workout otherwise.
- **Delete stays deleted**: the removed food also leaves the day plan, and a regression test pins delete-then-sync across rounds on both devices.
- Checked: 1491 tests pass (1348 client incl. 9 new nutrition-log-qty, 2 new finish-flow, 1 new sync case; 143 server), headless Chrome at phone size (15 checks: typed-+, unit conversion, logged edit, meal stickiness/row-tap/save/load, banned flow, no page errors). Not checked: real phone, Safari, signed-in sync.

## 2026-12-29: Quieter search, bans in Settings, last set finishes the exercise (8.49.0)

- **No serving box beside search**: the top amount/unit controls are gone; every result row carries its own quantity and unit picker.
- **Bans live in Settings**: no Ban/Unban buttons on search rows. Settings → Nutrition → Foods to avoid lists banned foods with Unban, plus a Find box that bans from the same universe search answers (own foods, basics, big table). Blocked lines point at Settings.
- **Last set deleted finishes the exercise**: X'ing out the final set closes the card as done; the plan already shrank with each deletion (`dropPlannedSet`), Undo restores set and card.
- Checked: 1336 client + 143 server tests, headless Chrome at phone size (no row Ban buttons, no top box, Settings find/ban/unban, no page errors). Not checked: real phone, Safari, signed-in sync.

## 2026-12-29: Honest fiber calories, a guided meal plan, and no more stuck maintenance (8.48.0)

- **Pure-fiber foods count metabolizable energy** (`pureFiber` in `foods-simple.mjs`, honored in `nutrition.mjs scaleFood` and carried through the search index in `diet-food-search.mjs toFood` plus the Nutrition view's flattening): 1 tbsp psyllium husk logs ~2 cal while its 8 g fiber still counts toward the fiber goal, instead of 17 theoretical carb calories.
- **The amount box keeps the caret**: typing or Backspace in a search row's quantity box no longer jumps focus to the search box (the results-list key handler in `keys.mjs` skipped INPUT/TEXTAREA/SELECT targets), and change-renders refocus the edited box (`keepTyping` in `views-nutrition.mjs`).
- **Build today's plan is guided**: a sheet asks which meals to fill, whether to start from foods already eaten (`planDay onlyMeals/preferIds`), and the eating style, then builds. Nothing logs until tapped per row or via Log the whole day; the morning auto-fill stays an opt-in toggle.
- **Home counts the block for custom goals** (`endgame-countdown.mjs custom`): "33 days left in this training block for building muscle" instead of "until your goal of…"; pursuit goals keep the goal wording.
- **An explicit goal pick beats stuck maintenance**: picking lose/gain/recomp ends the two-week baseline measure and exits hand-typed targets (a clinician's numbers stay).
- **Training trails stay honest**: a fallback pick with nothing picked over carries no stand-in marker (`smart-planner.mjs`).
- Checked: 1333 client + 143 server tests, program sweep, headless Chrome at phone size (psyllium row, amount focus, guide sheet, plan build, no auto-log, no page errors). Not checked: real phone, Safari, signed-in sync.

## 2026-12-29: The full food table is back, and every standing message can be put away (8.47.0)

- **Food search.** The 12,881-food USDA table (`foods-usda.json`) is restored beside Endgame's own basics. It was removed on 12-28, which left 130 foods. A new pantry list in `foods-simple.mjs` holds what USDA does not carry (plant, casein and collagen protein, ready-to-drink protein, creatine, psyllium husk, protein bars and more), so "plant protein" and "husk" find food. Order of results, the junk-food rules for the big table (`food-junk.mjs`), and how to add a food: `Docs/NUTRITION.md`, "Food tables and search". `scripts/food-probe.mjs` prints what any search returns.
- **Search results on a phone** take two lines a food instead of a tall stack: the food and its amount across the card, its numbers under their headings.
- **Health check.** Its prompt on the Nutrition page and on Home now has "None apply to me" and Dismiss. Done on the Health check sheet saves the answers as they stand (before, Done saved nothing, so the prompt came back). "None of these apply" leads the sheet. A record marked declined can be answered. A saved answer is no longer erased by a tab opened before it or by an empty account row.
- **Every standing banner has a way out**: Program (goal overrides, limits, pain flags, lighter-week offer, coach flags, check-in notes, rehab offer), Home (pick a goal, confirm details, weekly check-in "Not this week", moved-site notice), Arena (fair scoring), Workouts (planned time off), the offline bar, and safety alerts in the nutrition goal card. Dismissing hides the message, never the limit behind it. `tests/dismissible-notices.test.mjs` fails on a new banner without one.
- Not dismissible on purpose: the changed-terms agreement, the moderation notice, the goal countdown, and a workout in progress.
- Checked: `npm test`; the built app driven in headless Chrome at phone size (search, log, Health check prompt and sheet, dismissals, offline search from the saved table).
- Not checked: a real phone, Safari, real Google or Apple sign-in, sync between two signed-in devices.

## 2026-12-27: Private Shadow Rivals on Leaderboard with pixel-art dragon portraits (8.30.0)

- Added `Web/local-app/shadow-rivals.mjs` rendered at the top of Community -> Leaderboard (private to the device/player, works signed in or signed out, never uploaded or shown to others, preserves `tests/community-names.test.mjs` guarantee that real leaderboard rows never render server images).
- Two shadow rivals compare directly against your real logged week across both `Volume ÷ bodyweight` and `Training days`:
  - **You (Perfect Adherence)** with custom lossless pixel-art badge `dragon-perfect.webp` (`176x176`, `1,528 B`): 100% of programmed sessions and 100% on plan.
  - **You (Slightly Off-Plan)** with custom lossless pixel-art badge `dragon-drift.webp` (`176x176`, `1,378 B`): ~1 missed workout every 2 weeks plus 1 extra dessert/day (`~250 kcal/day`, `+21,000 kcal` / `~6.0 lb` simple calorie-math difference over 12 weeks, or exact extra cut days from `dailyDeficit`).
- Strict safety gate (`shadowRivalsBlocked`): completely hidden in `edSafe`, `minor`, `caution` (`SCOFF === 1`), `tracking === "hidden"`, or when `allow.leaderboards`, `allow.streaks`, or `allow.dailyNumber` is `false`.
- Registered `shadow-rivals.mjs`, `dragon-perfect.webp`, and `dragon-drift.webp` in `scripts/build-web.mjs` and `Web/local-app/sw.js`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Real USDA fruits & vegetables added to meal planner (8.29.0)

- Added 9 USDA SR Legacy non-starchy vegetables and 2 extra fruits to `STAPLE_ROWS` (`food-swaps.mjs`, exact values from `foods-usda.json`): Broccoli, Spinach, Carrots, Bell pepper (red), Green beans, Asparagus, Cucumber, Zucchini, Cauliflower, Raspberries, and Mango.
- Added a dedicated `produce` slot to `PLAN_PICKS` and `planDay()` (`nutrition.mjs`) so every planned meal includes a real fruit or vegetable serving (`breakfast`: berries/fruit, `main`: vegetables, `snack`: fruit/crisp veggies) before solving remaining macros — never dropped by the low-calorie `< 40 kcal` filter.
- Low-carb and keto plans draw only from `PRODUCE_LOW_CARB` (non-starchy vegetables + berries) and stay within the carb ceiling; banned/allergen rules still block items normally.
- Updated `roleOf()` (`food-swaps.mjs`) and `foodWhy()` (`why.mjs`) so produce rows swap cleanly and explain fiber/micronutrients in In-depth coaching.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Pixel-art dragon illustrations matched to main logo (8.28.0)

- Converted all 5 page/landing dragon sprites (`dragon-train.webp`, `dragon-plan.webp`, `dragon-progress.webp`, `dragon-nutrition.webp`, `dragon-community.webp`) to crisp lossless pixel-art WebPs matching `dragon-logo.webp`'s chunky pixel blocks, hard binary alpha, limited non-dithered palette (`36–42` colors), and 1-logical-px dark outer ink outline (`4×` integer nearest-neighbor upscale, `4.5–6.3 KB` each — ~7× smaller than the previous lossy versions).
- Removed the stray floating puff artifact from `dragon-train.webp` while preserving clean chalk-dust accents beside the barbell.
- Added `image-rendering: pixelated;` on `.page-art` (`style.css`) and `.lp-mascots img` (`landing.css`).
- Removed duplicated `HELP_RESOURCES` block from Nutrition's `Today` card in ED-safe mode (kept once in the nutrition goal card on the same screen, plus inside modal sheets and the Coach tab).
- Added a rotating safety-aware Nutrition tip banner at the top of the Nutrition page (`pickNutritionTip`): general adults see practical tips including `"Log before you eat when you can"`, while ED-safe, caution (`SCOFF === 1`), minor, pregnant/breastfeeding, paused/unwell, no-deficit, and hidden-numbers users only see gentle regular-eating / self-care tips with no pre-meal gatekeeping, oil/sauce guilt, or pre-meal water cues.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Restored eating-disorder safe no-numbers mode for questionnaire answers (8.27.0)

- Restored pre–Dec 14, 2026 `D5` / `S9` ED-safe no-numbers behavior in `diet-safety.mjs`:
  - `SCOFF >= 2` ("You and food" questionnaire), `edHistory`, `compensatory`, and any stored `edSafe` entry (`rescreen`, `repeatPause`, or older entries) now enter full `mode: "edSafe"` instead of `S9a` `guarded` with numbers on.
  - A second pause within 90 days (`startPause`) now enters `edSafe` and returns `"edSafe"`.
  - Unanswered or declined health checks (for known 18+ adults) remain on `S9a` extra-care guardrails until answered.
  - `edSafeReview` requires all five SCOFF answers to be explicit booleans with `< 2` `"yes"` to lift non-permanent entries (`rescreen`, `repeatPause`); diagnosis history and compensatory disclosures remain permanent.
- Full UI enforcement (`views-nutrition.mjs`, `views-coach.mjs`, `style.css`):
  - Hides calorie/macro targets, food-weight gram badges (`nut-g-eq` and `(g)` suffixes in diary/search/toast), top qty/unit bar, body markers, weigh-ins, body/photo check-ins, and target-based meal planning.
  - Displays `MESSAGES.edSafe` and `HELP_RESOURCES` (`S23`, no hardcoded country phone numbers) in Nutrition's goal card, Today card, Nutrition goal sheet, Health check sheet, and Coach chat.
  - Enforces rule `N7` in `views-coach.mjs`: disables generative AI chat UI and `coachSend()` whenever `safety.allow.chat === false` (`edSafe`, under 18, paused).
  - Replaces broken `"Food numbers"` / `"Body weight"` / `"Weigh in"` / body-fat / waist controls in Settings -> Nutrition -> More with clear safety notices while `edSafe` is active.
  - Wires `edSafeReview` into `data-nut-scoff` so non-permanent entries lift cleanly on a clear 5-item re-screen while keeping `edSafeEnded` caution group active.
- Updated `Docs/NUTRITION_SCIENCE.md` (`D5`, `D6`, `S9`, `S9a`) and expanded `Web/local-app/tests/nutrition-safety-views.test.mjs`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Skip-workout upgrades, food unit selectors, and dataset-ranked consolidation (8.26.0)

- Skip workout upgrades (`skip-reasons.mjs`, `skip-workout.mjs`, `views-skip.mjs`, `today-card.mjs`, `views-train.mjs`, `style.css`):
  - Replaced raw emojis in `SKIP_REASONS` with Forge SVG icons (`battery1`, `medical`, `bandage`, `calendar`, `clock`, `flame`, `compass`, `pen`).
  - Added `Other` reason and optional written `note` field (`skipNote`, capped at 200 chars, persisted in `t.workoutSkips`, appended to `t.prefs.log`, synced across devices via `cleanSkips`).
  - Added `Skip` action on Home's Today card (with `Skipped today` badge after skipping) and `Skip This Workout…` inside the active workout `More` menu (`skipActive`, confirming discard when completed sets exist).
  - Added `skipHistoryHtml(t)` inside the History sheet so skipped workouts and their reasons/notes remain visible.
- Food units of measure and dataset-ranked consolidation (`diet-food-search.mjs`, `views-nutrition.mjs`, `style.css`):
  - Added `datasetTier` (`Custom/Recipe > SR Legacy > Foundation > Curated > FNDDS Survey`) and `consolidateFoods` (pure, zero-data-loss merging of identical/raw-equivalent duplicate entries whose kcal/100g is compatible within `18%`, never averaging or modifying winner nutrients, adding only unique compatible portion labels within `25%`).
  - Biased `genericCore` ties slightly toward higher-quality datasets and ran combined search hits through `consolidateFoods` before capping at 25 results.
  - Added unit-of-measure selector (`serving`, `g`, `oz`, `lb`, `ml`, `fl oz`, `cup`, `tbsp`, `tsp`, plus named USDA portions per food) both in the top `nut-search` bar and inline in each search result row (dedicated single-control row layout with live macro scaling, dataset badge with merged count, and smart unit conversion).
  - Fixed food search reliability (e.g. `"pumpkin pie"` returning 0 results): precached `foods-usda.json` in `sw.js` `FILES` (served cache-first by cache version for instant offline search), resolved `TABLE_URL` from `import.meta.url`, replaced the premature `"No food found."` flash with explicit loading / retry / dietary-rule-blocked states in `views-nutrition.mjs`.
- Tests: updated `skip-workout.test.mjs`, added `nutrition-units-dedup.test.mjs`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Custom logo-based dragon illustrations across app pages and landing page (8.25.0)

- Generated 5 cohesive transparent `.webp` dragon illustrations with Nano Banana matched to `dragon-logo.webp` (31–45 KB each, pure-white background flood-fill keyed with clean alpha edges and zero text):
  - `dragon-train.webp` (`384x331`): Workouts idle header and landing showcase.
  - `dragon-plan.webp` (`324x384`): Program header (active + empty Build Your Program card) and landing showcase.
  - `dragon-progress.webp` (`272x384`): Progress header and landing showcase.
  - `dragon-nutrition.webp` (`362x384`): Nutrition header and landing showcase.
  - `dragon-community.webp` (`384x266`): Community header and landing showcase.
- Registered all 5 assets in `scripts/build-web.mjs` and `Web/local-app/sw.js`, styled responsively in `style.css` (`.page-head-art`, `.page-art`) and `landing.css` (`.lp-mascots`), lazy-loaded with `loading="lazy" decoding="async"` and decorative `alt=""`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Talent points removed completely (8.24.0)

- Removed talent points, talent tree UI, spend/respec actions, talent XP/level point awards, talent streak shields, talent season rewards, and the `GET /api/endgame/talents/community` endpoint across client and server:
  - Deleted `Web/local-app/talents.mjs` and `Server/functions/_lib/talents.mjs`, dropped from `scripts/build-web.mjs` and `Web/local-app/sw.js`.
  - Updated `app.mjs`, `views-landing.mjs`, `core.mjs`, `style.css`, `game-rules.mjs`, `local-game.mjs`, `progress-save.mjs`, `seasons.mjs` / `Server/functions/_lib/seasons.mjs`, `engine.mjs` / `Server/functions/_lib/endgame-engine.mjs`, and `Server/functions/api/endgame/[[path]].js`.
  - Season tiers 4, 9, 14, 19, 24, and 29 now award `+1 streak freeze` instead of `+1 talent point`.
  - Backward compatibility preserved: legacy local and cloud saves carrying `talentPoints`, `talentRanks`, `talentsAt`, `ranks`, `rewardPoints`, or `bonusPoints` load without error and strip those fields cleanly.
- Tests: updated `season-rewards.test.mjs`, `progress-save.test.mjs`, `mac-port.test.mjs`, and `e2e/port.e2e.mjs`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Inline reps −/+ stepper and Focus Tiers + Expert custom sliders (8.23.0)

- Inline reps stepper (`views-train.mjs`, `style.css`): replaced the stacked chevron overlay (`.rep-spin`) with an inline `− [reps] +` stepper (`.rep-step`, `role="group"`, `data-act="repStep"`, `disabled` at `0`/`100`, `min-height: 44px` tap targets) matching the RIR stepper look while keeping direct numeric entry intact across 390 px phone and desktop layouts.
- Focus Tiers default with Expert mode custom sliders (`program-generator.mjs`, `views-programming.mjs`, `style.css`):
  - Added `FOCUS_TIERS`, `TIER_WEIGHTS`, `percentsFromTiers`, `tiersFromPercents`, and `priorityUi` (`"tiers" | "sliders"`, default `"tiers"`, `MODEL_VERSION` 29) — UI preference with zero effect on generated workouts.
  - Default custom mode opens on one-tap **Primary | Secondary | Maintain | Off** tiers per category (showing the inferred `%` share and custom SVG stacked bar) across Build Your Program, onboarding, and the mid-mesocycle **Adjust mix & reprogram** sheet.
  - **Expert: custom sliders** button toggles full 0–100% sliders, exact numeric inputs, and lock toggles; switching back preserves the mix via `tiersFromPercents`.
- Tests: updated `gui-batch-2.test.mjs` (`idea 47`), `priority-mode-strongman.test.mjs`, and `priority-percents.test.mjs`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-27: Percentage-based priority customization, mid-mesocycle reprogramming, strict owned-weight enforcement (8.22.0)

- Percentage-based priority mix (`MODEL_VERSION` 28): replaced custom-mode drag-to-rank list with interactive 0–100% allocation sliders, exact numeric % inputs, lock/unlock toggles, quick presets (`90% Hypertrophy`, `Strength Peak`, `Longevity Balance`, `Cut & Condition`, `Athletic Hybrid`, `Even Split`), and a custom Forge SVG stacked allocation bar (`allocationBar`) in Build Your Program, onboarding, Program summary, and the new **Adjust mix & reprogram** sheet (`reprogramMix`) inside the Mesocycle card.
- Continuous programming effects (`program-generator.mjs`): `priorityWeights(order, percents)` uses exact normalized percentages when `priorityPercents` is set (keeping `goal` mode preset behavior intact). Continuous shares drive `volumeTargets` dominance bias toward MAV, `mainCeiling` weighted share, `plannerConfig` `jointCare` threshold (`longevity >= 14%`), `extraQuotas` Zone 2 sessions (0 forced cardio extras at 90% muscle / 1–2% others), `intensifyAccessories` / `groupGiants`, candidate selection fit, `yields`, `auditProgram`, and `coach-summary.mjs` (mirrored byte-identically to `Server/functions/_lib/coach-summary.mjs`).
- Live mid-mesocycle reprogramming (`program-model.mjs`): `reprogramMix(t, percents, { continueMeso })` and `explainMixDiff(before, after)` preview weekly sets, cardio minutes, mobility minutes, mesocycle shape, and top muscle-group deltas live as sliders move, then reprogram while keeping workout history, XP, PRs, streaks, and the current mesocycle week (or optionally restarting at week 1). Switching between `goal` and `custom` modes preserves `customPriorityPercents`.
- Strict owned-weight enforcement (fixes missing 35 lb dumbbells and similar gaps):
  - `ramp.mjs`: `rampSets` and `placeRamps` now accept `ownedWeights` / `ownedFor` and snap ramp-up sets to owned fixed-size implements, preventing 50 lb dumbbell lifts from prescribing 35 lb warm-up sets when 35 is unticked.
  - `micro-cycle.mjs`: `regulate` accepts a `snap` callback passed from `program-model.mjs` `prescribeFull`.
  - `program-model.mjs`: `prescribeSetsRaw` autoregulated path passes `implement || "barbell"`; `estimateLoad` snaps to owned weights; added `markWeightMissing(t, implement, weightValue, displayUnit)` to remove any fixed-size weight permanently (even on Full Gym) and immediately re-snap active sets and ramp-up sets.
  - `views-train.mjs` and `views-checkin.mjs`: `startTrim` and pre-workout check-in trims snap weights via `PM.snapToOwned`, pass `ownedFor` into `RP.placeRamps`, refresh ramp sets after check-in trims, and expose a one-tap `"Don't have X lb?"` action in the exercise menu (`missingWeight`).
  - `app.mjs`: onboarding Equipment step adds an expandable **"Missing any dumbbell sizes?"** chip selector honoring `dbMissing` in `ownedDumbbells`.
- Polish and public-file hygiene: added Forge `unlock` and `sliders` icons (`icons.mjs`); rendered Equipment icons via Forge `I(iconName(icon))` instead of raw emoji glyphs; added `theme-boot.js` pre-paint theme setter (`build-web.mjs`, `sw.js`, `index.html`); removed version dev comment from `index.html`; added sticky sheet footer and phone drag-handle styling (`style.css`).
- Strategic day-of autoregulation (`checkins.mjs` `strategicAdjust`, `strategicTrim`, `stepOwnedWeight`): replaced blind percentage weight multipliers (`weight * 0.9` / `0.95` that produced unowned 35 lb dumbbells on tired days) with role- and response-aware coaching decisions:
  - Low energy / short sleep / mild illness / muscle soreness: hold working weights crisp on owned sizes, drop 1 set (floor 2), strip failure intensifiers (`myo` / `restpause`), add `+1–2 RIR` (plus extra rest on wiped compounds), skip exhaustive metcons/intervals/power work, shorten/ease steady cardio (~25–30% shorter at max RPE 5 when tired; halved with 10 min floor at max RPE 4 when wiped), and drop the final redundant isolation when wiped (`energy === 1 && sleep === "lt5"`).
  - Sore joints: protect only lifts loading the named sore area(s) (skip if wiped, else -1 set, +2 RIR, 1 discrete owned step lighter), leaving non-loading lifts at full strength.
  - High stress: strip failure intensifiers, cap effort with extra RIR, trim sets on 4+ set compounds.
  - Moderate illness (`sick`, `migraine`, `nausea`): keep Zone 2, mobility, and light isolation eased by 1 discrete owned step (capped at 2 sets, 4 RIR).
  - Severe (`fever`, `dizzy`): rest, walk, and gentle mobility only.
  - Wired into `views-checkin.mjs` (`usePre`) and `views-train.mjs` (`startTrim`).
  - Headache/migraine safety (`checkins.mjs` `isHorizontalMove`, `headSafeMove`, `headacheBlockedReason`, `normalizePre` `headacheLight`): blocks both inverted (handstand, headstand, pike, etc.) and flat/horizontal moves in `strategicAdjust` and inside every active-workout swap path (`activeSwaps`, `progSwaps`, `moveOpts`, `rungSteps` in `views-train.mjs`); `swapActive` explains why and offers `"Pain is very light: allow flat moves"` for `headache` only (inverted remains strictly blocked).
- Differentiated per-exercise metadata coloration (`views-train.mjs`, `style.css`): Target (`ice`), RIR/RPE (`ember` / `ice` split out into `.chip-rir` and `.col-rir`/`.col-rpe` headers), Pause (`gold`), Speed (`teal`), Fatigue/Limiter (`orange`), Progression (`scale`/green), Assistance (`blue`), Side hint (`scale`), Rung (`cyan`), Pain (`red`), Setup note (dashed inset), and tonal Coach note callouts (`.coach-tip` gold, `.coach-adj` ice for strategic adjustments, `.coach-pain` red for pain/headache/injury protection).
- Persistent Resume Workout bar (`app.mjs` `resumeBar`, `views-train.mjs` `#resumeElapsed`, `style.css` `.resume-bar`): visible on every page whenever a workout is open and not currently on screen, showing live elapsed clock, completed sets progress, Resume, and End.
- Landmine equipment gating (`program-generator.mjs` `gearList`, `smart-planner.mjs` `GEAR["Full Gym"]`): removed `"landmine"` from automatic barbell additions and the Full Gym default preset so `Landmine Press` and `Half-Kneeling Landmine Press` are only programmed when `Landmine` is explicitly ticked on the Equipment tab.
- Estimated bodyweight memory and exercise-specific bodyweight warm-up ramps (`Web/local-app/bodyweight.mjs`, `ramp.mjs`, `program-model.mjs`, `smart-coach.mjs`, `account-sync.mjs`, `views-train.mjs`, `style.css`):
  - Remembers the user's estimated bodyweight (`t.bodyweightMemory`, synced across devices in `port.bodyweightMemory`, without ever overwriting an unset `t.profile.weight`) using priority order: latest weigh-in -> explicit profile weight -> remembered estimate -> assumed profile weight -> BMI-midpoint height estimate -> sex/population default.
  - Calculates effective bodyweight load per exercise (`BW_MOVE_RULES`: muscle-ups 100%, chin-ups/pull-ups/dips/HSPU 95%, pistol squats 85%, nordic curls 80%, archer/ring/weighted push-ups 78%, pike push-ups 75%, push-ups 64%, inverted/ring rows 55%, incline push-ups 42%, adjusted for added weight or band/machine assistance).
  - Builds staged exercise-specific warm-up ramps (never generic single half-rep practice sets on chin-ups, pull-ups, dips, ring dips, muscle-ups, HSPU, pike push-ups, nordic curls, pistol squats, or archer/weighted push-ups), scaled by effective load, age, hard RIR targets, joint sensitivity, available band gear (only prescribing exact band help when owned bands exist), and remembered per-exercise `minWarmupSets`.
  - Upgrades existing `Practice Set` lines for high-demand bodyweight moves in place, auto-inserts ramps during mid-workout swaps (`swapActivePick`, `swapProgActivePick`, `stepRung`) and manual adds (`pickExercise`), renders `.ramp-stages` stage cues on ramp cards, and enforces `safeBodyweightRir` (never `0 RIR` max-effort cold sets; `>= 2 RIR` when unconfirmed/first exposure, capped `linear`/`waves` bodyweight progression in `smart-coach.mjs`).
- Tests: added `Web/local-app/tests/bodyweight-warmup.test.mjs`, `Web/local-app/tests/no-unowned-dumbbell.test.mjs`, `Web/local-app/tests/priority-percents.test.mjs`, and `Web/local-app/tests/strategic-autoregulation.test.mjs`; updated `model-version.test.mjs` (`28`, `5dfe536c2f291d4e`) and `priority-mode-strongman.test.mjs`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-26: Home screen endgame goal countdown and athlete percentile standing (8.21.0)

- Added pure modules `Web/local-app/endgame-countdown.mjs` (`countdownModel`, `endgameCardHtml`, `pumpLine`) and `Web/local-app/athlete-percentiles.mjs` (`HISTORICAL_DATASETS`, `percentileOf`, `topPercent`, `goalStanding`), documented in `Docs/ATHLETE_PERCENTILES.md`, and registered both in `scripts/build-web.mjs` and `sw.js`.
- Placed right below the Today card on Home (`app.mjs`), keeping GUI batch 2's card order intact and reusing `.card.banner` with `I("finish")` and `I("trophy")` (zero CSS hash churn, zero emojis).
- Uses real deadlines in priority order: `peakDate` (when today or later), active fat-loss / recomposition diet block end date via read-only `views-nutrition.mjs` `dietCountdown()` (only when health safety allows numbers and streaks), then current training block end date (`PM.mesoPosition`).
- Historical athlete standing rates the player as **"Top X% of \<goal\> athletes"** using saved offline distributions (OpenPowerlifting DOTS, RunRepeat 5K/10K/Half/Marathon, HYROX Open, Strength Level BW ratios and rep norms, CDC/ACSM weekly aerobic minutes) strictly when real matching data exists, else returns `null`.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-26: Opt-in in-depth training fatigue limiters and pause-position wording (8.20.0)

- Settings: added opt-in **In-depth training** (`inDepthTraining`, default off) beneath **In-depth coaching** (`app.mjs`), synced via `account-sync.mjs` `port.settings`.
- Post-exercise fatigue prompt: when enabled, folded `Done` cards for trackable strength lifts show one-tap **"What fatigued?"** buttons (target muscles, supporting muscles, forearms, lower back, breathing, core, plus **More…**), capturing the logged RIR or RPE (`fatigue-limiters.mjs`). The `limitForm` sheet groups muscles and lets players adjust the effort reached.
- Backend programming hooks: `fatigue-limiters.mjs` drives `smart-planner.mjs` `ranked` (rotates away from repeatedly limited lifts and favors low-back-safe / lower-grip options), `program-generator.mjs` `volumeTargets` (0.9x for over-fatigued target groups, 1.1x for recurring synergist bottlenecks inside MRV caps; baseline `generateProgram` output unchanged so `MODEL_VERSION` stays `27`), `program-model.mjs` `prescribeFull` (rest, RIR, rep, set-trim, hold-set-bump adjustments with existing tip wording preserved), and `PM.refreshFatigue` on workout finish (`continueMeso: true`).
- Persistence: `calendar.mjs` `partialDraft`, `account-sync.mjs` (`lim`/`lf` on `sessionsMeta.lifts`), and History detail keep fatigue records intact.
- Pause wording: removed pause-second numbers in `tempo.mjs`, `speed-guide.mjs`, `views-train.mjs` (`pauseChip`), and `exercise-guides.mjs` in favor of **"Pause at the bottom"** / **"Pause at the top"**.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-26: Live workout polish, partly-done restore, bodyweight squat incline angles (8.19.0)

- Live workout: clicking the final set's RIR/RPE rating (`finishRir`, `finishRpe`, `setRpe`, `exEffort`) also folds the exercise card (`e.closed = true`; `#excard-<id>` stays anchored; AMRAP untouched).
- Prescribed RIR/RPE defaults: `effort.mjs` (`prescribedRpe`, `startRpe`, `stepEffort`, `syncSetEffort`) backs every button and stepper across `program-model.mjs`, `ramp.mjs` (RIR 5), `tools.mjs` (`plannedSets`), `views-train.mjs` (`startScheduled`, `effortStepper`, `compact-warm`, `addSet`), and `views-checkin.mjs` (`usePre`).
- Ending a workout: removed `Close` from the workout header and `"Keep it for later"` (`endWorkoutKeep`) from `workout-exit.mjs` `exitChoices`, leaving Save / Save as partly done, End without saving / End workout, and Keep going.
- Save as partly done: `calendar.mjs` (`snapshotPartialDraft`, `cleanPartialDraft`, `applyPartialDraft`) stores uncompleted sets, weights, reps, ratings, notes, box height, assist tension, metric, limiter, and safety gear on `session.partialDraft` and `t.partialDrafts[rootId]`, clears the draft once finished, restores it on "Finish the Rest" with an "Already logged earlier today" summary, and skips `startTrim` over restored values. `account-sync.mjs` preserves `rpe`, `eff`, `note`, `box`, `as`, and `partialDraft`. `sessionDetail` and `sessionEditor` display and preserve RIR/RPE ratings plus "Saved for later" draft rows.
- Bodyweight & box squats: `body-angle.mjs` (`isBoxSquatMove`, `isBodyweightSquat`, `INCLINE_ANGLES`, `angleOptions`) gives unloaded `Box Squats` / `Box Pistol Squats` / `Chair Squat` a `BOX IN`/`BOX CM` box height column per set (`setSetBox`, persisted in `partialDraft` and setup memory; no load or incline column), and gives `Bodyweight Squats`, `Pistol Squats`, `Sissy Squats`, `Freehand Jump Squat`, and bodyweight `Split Squats` / `Bulgarian Split Squats` a preset incline `ANGLE°` dropdown (`0°`–`60°`, preserving custom angles; no load column). Loaded squats keep their load column. All angled bodyweight movements use the same preset incline `<select>`.
- Swap button: exercise cards and circuit blocks with swappable moves have a dedicated `Swap` button (no duplicate links in `More`), and the Swap sheet now includes **Easier or harder** ladder steps (`stepRung`) alongside substitutes and program-level swaps.
- Rest timer alert: set rests play a modest-volume 3-2-1 ding-ding-dong (`rest-timer.mjs` `REST_TICK_TONE`, `REST_DONE_TONE`, `ALERTS.set`). Live countdown ticks at 2s and 1s then plays the low dong at 0s; background/skipped completion plays the full 3-tone ding-ding-dong.
- Previous performance rep-range matching: `tools.mjs` `repBand` + `lastPerformance` (plus `suggestion`) filter `Previous` weights and reps to a similar rep range when the exercise has a target range, instead of pulling unrelated rep counts.
- Legal, landing, and Community: updated `Legal/TERMS_OF_SERVICE.md` and `Legal/LEGAL_DISCLAIMER.md` (Dec 2026, Bates LLC, AI escape clause, self-rehab boundaries, zero emojis); added an upfront AI/Terms line in the landing hero (`views-landing.mjs`); replaced raw `⋯` glyphs with `I("more")` and aligned the bodyweight-sync banner text in `views-community.mjs`.
- Note on open PRs #218 (8.17.0, GUI batch 3) and #219 (8.18.0, diet trend date): left open untouched. PR #218 holds itself for real Mac + phone portrait/landscape visual verification (no duplicate Chrome instance launched on the owner's Mac). Next version after #218/#219 merge should rebase cleanly; 8.19.0 avoids version collision.
- Not checked: real phone, real Mac browser, real Google/Apple sign-in.

## 2026-12-26: Goal-weight date from the weigh-in trend (8.18.0)

- Goal card: a second line under the 8.14.0 end date, when the trend reaches the goal weight at its current pace (`diet-adherence.mjs` `trendEnd`, `views-nutrition.mjs` `trendLine`, rule A10). Week 4 onwards, two weigh-ins a week for three weeks, never more than 8 weeks ahead (A8).
- Not tested on a real phone or Mac: no browser could run in the cloud session (see the PR for what was checked).

## 2026-12-26: GUI batch 2 (8.16.0)

- Batch 2 of the 50 GUI ideas: 2 (Home order, `style.css` `.dash` orders + Mac side column order), 4 (one banner: `app.mjs` `setupBanner`, `core.mjs` `firstBanner`), 5 (`.home-greet`), 7 ("Workouts" phone label), 8 (`.subtabs-in` + `core.mjs` `stripFades`, `app.mjs` `stripEdges`), 15 (`.scheme-pill`), 19 (no duplicate swap links), 23 (workout header actions in More), 30 (display face on headings), 32 (`local-game.mjs` `COLOR_ORDER`, `DEFAULT_COLOR`), 37 (`core.mjs` `noticeTone`, `.notice-ic`), 38 (pressed look), 42 (dumbbell icon), 47 (rep arrows), 49 (Close names; rest end already spoken through `#notice`).
- My calls, Daniel's to overrule: the date lives on the Today card, so the greeting line has no date; the banner order is terms, finish setup, save progress, invite, check answers, pick a goal; the rep arrows grew to 24 px wide with a taller touch area, because 44 px won't fit in the reps box on a small phone; "warm first" keeps colour numbers so nobody's colour changes; Log already buzzed on phones, so idea 38 only added the pressed look.
- Guards: `tests/gui-batch-2.test.mjs` (15); `first-run.test.mjs` and `mac-workout-layout.test.mjs` updated.
- Checked: `npm test` all pass.
- Not checked: a real phone or Mac; how the sub-tab fade, the pills and the new message cards look on a small screen.

## 2026-12-26: Today card on Home and GUI batch 1 (8.15.0)

- Daniel (Dec 26): "make a list of 50 gui adjustment ideas that would improve the usability, simplicity, and beauty of the app, to make it truly world class", then "when you're done i want you to start working on that list". The list is a Claude Doc for him and `Docs/GUI_IDEAS.md` in the repo, with the status of each idea and the batch plan.
- Batch 1: ideas 1 (Today card, `today-card.mjs` `todayModel` / `todayCardHtml`), 11 (Workouts page order), 12 (one meso line), 16 (`.wk-progress`), 18 (icons for glyphs in the live workout), 21 (Undo: `core.mjs` `noteUndo` / `runUndo` / `actions.undoLast`, `views-train.mjs` `putBack`), 31 (tabular digits), 41 (PIN box via CSS `:has()`).
- My calls, Daniel's to overrule: the Today card links to the Workouts page with "See the Day"; Undo lasts 6 seconds; skipping the last exercise still starts the 4-second auto-finish, so Undo after that finds the workout saved and does nothing.
- Guards: `tests/today-card.test.mjs` (10); `workout-exit.test.mjs` and `mac-workout-layout.test.mjs` updated for the new markup.
- Checked: `npm test` all pass. The live app's screens after the safety terms could not be opened from the cloud (the terms are the player's to accept), and no browser could be installed here for screenshots.
- Not checked: a real phone or Mac; how the Today card reads on a small screen; the Undo message on iPhone.

## 2026-12-26: The diet's end date and setback days (8.14.0)

- Daniel (Dec 26): "I want the end date to be visible for the diet on the nutrition screen and it needs to say based on 100% adherence and it needs to say to the user after every time they log excessive calories, this will set you back x days to the new date of y".
- "The diet's end date" is read as the current block's planned last day (`roadmap[0].end`, already shown in the caption as "to {date}"), because blocks are how this app runs a diet. Loss and recomposition only: over-target calories don't set back a gain or a maintenance block.
- `diet-adherence.mjs`: `dailyDeficit(v)` = `tdee.kcal − weekTargets.kcal`, 0 outside deficit weeks. `adherenceEnd({ log, daily, block, today, now })` sums `(day kcal − day goal) ÷ day deficit` over logged block days up to today; end = planned + round(sum). `setbackFromLog(before, after)` gives one log's days and whether the rounded date moved. Rule A9 in Docs/NUTRITION_SCIENCE.md.
- `views-nutrition.mjs`: `markDayGoal` keeps today's goal and deficit in `daily[today]` (synced per day) so a later change of target doesn't rewrite past days; `endDateLine` on the goal card; `setbackNote` appended to the notice in `nutLog`, `nutLogPlan`, `nutLogSaved`, `nutLogDay`, `nutCopyDay` and `nutSwapPick` (log rows). `setbacksOn` hides it all where numbers are hidden or the safety verdict turns streaks off. `style.css` `.nut-end` (cache hash updated).
- My calls, Daniel's to overrule: under-target days don't pull the date forward; dates round to the nearest day; days logged before 8.14.0 use today's target and deficit.
- Guards: `tests/diet-adherence.test.mjs` (13).
- Checked: `npm test` all pass.
- Not checked: a real phone; how the longer notice reads on a small screen.

## 2026-12-25: Workouts saved as their own rows (8.13.0)

- Item 2 of the 8.4.0 backend list, the last unfinished item found on Dec 25. Daniel's Mac session had started it on local branch `work/workout-rows` (never pushed). Asked who should finish it, Daniel said "you can't do it here?" and "i'm on my mac", so it was built from scratch in the cloud. **The Mac branch `work/workout-rows` is superseded: don't push or merge it.**
- Migration `0015_workout_rows.sql`: table `ef_workouts(user_id, id, ord, finished, h, v)`, primary key `(user_id, id)`, index on `(user_id, ord)`; column `ef_state.rows_write`.
- `state-store.mjs`: `splitState(state)` takes `players[0].sessions` and their `port.sessionsMeta` entries out of the save (`v` = `{ s, m }` JSON, `h` = SHA-256 of `v`, `ord` = place in the list); a sessionsMeta entry with no saved workout stays in the save. `joinState(blob, rows)` puts it back exactly. `rowStatements` upserts only rows whose `h:ord` changed (chunks under 900 KB) and deletes rows no longer in the save; every statement carries `EXISTS(... write_id=?)`, so it only applies if the save in the same batch landed. `joinRows(db, stateRows)` reads the rows for every split save in one query.
- Which copy counts: the rows only while `ef_state.rows_write == ef_state.write_id`. PUT state sets both to the new write id. A save written by a build without rows (8.12.0 or older, e.g. a rollback) changes `write_id` only, so it is read whole from `ef_state.data`, and the next 8.13.0 save tidies the rows.
- Callers: GET state and PUT state in `[[path]].js`; `summaries.mjs` `loadPlayers` (boards, feeds, friends, coach). Account deletion deletes `ef_workouts` rows. Docs/MODERATION.md says how to hand-edit a save now.
- Rollback note: if the site is rolled back to 8.12.0 or older, that build reads split saves with an empty workout list. Devices that hold the history merge it back and push it (sessions merge by id), but a brand-new device would see no history until then. Roll forward instead where possible.
- Guards: `Server/tests/workout-rows.test.mjs` (9): exact round trip with sessionsMeta, only changed rows written, pre-8.13 save read whole then moved, older-build save after the change read whole, refused saves write no rows, friends' totals from rows, 2,500 workouts in several statements, account delete, split/join exact for odd ids. `social.test.mjs` big-save test now checks rows; `migrate.test.mjs` query bound 34 for 15 migration files.
- Checked: `npm test` all pass, live schema check.
- Not checked: a real D1 database with a large account's first split save (the first save after release writes every workout once).

## 2026-12-25: Skipping the check-in asks again until exercises are done (8.12.0)

- Daniel (Dec 18): "I pressed skip and now it's not popping up when I go to start my workout. if the user had not done any exercises of a workout the questionnaire should come up again." PR #136 built this as 7.67.0 but was never merged; on Dec 25 he asked for the repo's unfinished work to be finished, so it was rebuilt on 8.11.0 and #136 closed.
- `checkins.mjs` `exercisesDoneToday(t, { now })`: true when the open workout (`t.active`) or a session finished today has a completed set. `dayCheckin` now returns `{ skipped: true }` only when that is true; a skip with nothing done returns null, so `askBefore` opens the sheet again. Answers saved today, or answers from a session synced from another device, still win over a skip.
- The sheet caption stays the short 8.x one ("Today's workout adjusts to how you feel. All optional."). `askAbout` keeps Rehab exempt (added after #136 was written).
- Guards: `tests/checkins.test.mjs` 2 new tests (skip re-asks until a set is done; opt-out and light sessions never ask).
- Checked: `npm test` 1,190 pass.
- Not checked: a real phone, skipping and starting a second workout on screen.
- Still open from the Dec 25 search: item 2 of the 8.4.0 backend list ("workouts as rows"). Daniel's Mac session had started it on local branch `work/workout-rows`, which is not on GitHub. See HANDOFF item 38.

## 2026-12-24: Easier and harder versions, warm-ups before heavy lifts, variants, speed guide, angle cleanup (8.11.0)

- Daniel's asks: "if a user is failing to do the required minimum number of reps ... it should downgrade them to an easier movement for following workouts until they do an adequate number of reps. And then they should be able to bump them back up"; "It needs to build in warm-ups for things like clean and jerk"; "I don't want the user to be able to search from any exercise ... I just want a straight list"; "We're missing modality variants."
- Ladders (`ladders.mjs`): 9 ladders, easiest first. `judge(ex)`: missed = more than half the working sets below `targetRepMin`; earned = every set at `targetRepMax`; loaded, timed and range-less work is not judged. `stepAfter`: a miss steps one rung down; `EARN_STREAK` (2) earned workouts in a row on an easier rung step one rung back toward the built move (the root), never past it on its own. My call, Daniel's to overrule: the half-the-sets rule and the two-workout streak.
- Six ladder-only rungs join `SP.CATALOG` with `skill: "ladder", skillOnly: true` (wall and knee push-ups, feet-elevated pike and freestanding handstand push-ups, pull-up negatives, box pistols): the generator never picks them. `MODEL_VERSION` 27 because the saved injury-flag table grows; the training built is the same.
- Program side (`program-model.mjs` `rungOk`, `ladderRoot`, `setRung`; items carry `ladderFrom`): a step changes the move on every day, sets and reps kept. `learning.mjs` step 4 runs after each workout and keeps `prefs.ladder[root] = { at, root, streak }`; `applyLearned` re-applies it after a rebuild. Workout card: Easier/Harder in the exercise menu (`stepRung`) and a "Building back to X" chip.
- Variants (`variants.mjs`): families cleanJerk, snatch, overhead, loading, carry; `variantOptions(name, { gear, injuries, exclude })` is the straight list for Find Substitute and the circuit swap; `variantFlags` feeds `injuryFlags`. Guides for every new name in `exercise-guides.mjs`.
- Find Substitute and the circuit swap lost "Or pick any exercise" (`anySearch`, `swapAnyPick` removed). `MS.searchNames` stays for other uses.
- Ramps (`ramp.mjs` `needsRamp`, `missingRamps`, `implementOf`, heavier `rampSets` steps for 1 to 3 reps): `startScheduled` adds a ramp line for every power movement done for reps and every loaded lift with a top of range of 5 or fewer, then `placeRamps` fills it. Odd objects start from the lightest step, not a 45 lb bar.
- Speed (`speed-guide.mjs` `speedOf(ex, goalOf(answers))`): Daniel, "every lift needs a power or speed easy to understand guide statement". Order: cardio none; rehab Slow; ramp Medium; metcon Fast; timed Hold; warm-up/mobility Slow; Skill: Medium; negatives/Nordics Slow; carries Fast; power words or kind power (not strongman grinds) Explosive; named holds Hold; paused Slow; core Slow; isolation Slow; top of range 3 or less Fast ("heavy weight still moves slowly"); strength/sport/explosive focus Fast; longevity/mobility/55+ Medium; else Medium. Shown as `speedChipHtml` on the exercise card and circuit card, and in How To. `why.mjs coachingFor` passes `speedKey` to `tempo.mjs tempoLine` (8.10.0 In-depth coaching) when no speed is stored, so both say the same speed.
- Angle (`body-angle.mjs` `angleMatters`): Daniel, "Pull-ups ... don't need an angle. You need to go through all the angle movements". Before: every bodyweight move. Now: incline, decline, feet-elevated, wall and pike push-ups, rows under a bar or straps, sissy squats, incline/decline bench work, back extensions. Logged angles stay in old sessions.
- Guards: `tests/speed-guide.test.mjs` (6), `tests/ladders.test.mjs` (11), `move-swap.test.mjs` now asserts no search.
- Checked: `npm test` 1,188 pass, `npm run sweep` passed, `node scripts/build-web.mjs` built 241 assets.
- Not checked: a real phone, Safari, a real workout with a step down and back up, the Easier/Harder menu, the speed chip and the angle column on screen.

## 2026-12-24: Why each exercise is picked, and how to move (8.10.0)

- Daniel: "the in depth coaching isn't telling me why an exercise is chosen based on my goals and my priorities which is really what i want for every single movement", and "I also need to know if I need to pause my reps, if I cannot pause the movement as prescribed, period, or if I can't go as slow as prescribed, if I need to stop or keep going."
- With In-depth coaching on, every movement (plan list, warm-up drills, running cards) shows up to three lines: "Why for you" (`why.mjs` `fitLine`), the existing reason for its sets and reps (`movementWhy`), and "How to move" (`tempo.mjs` `tempoLine`). `coachingFor(ex, {program, dayIndex, index, note})` builds all three; `views-train.mjs` `whyText` calls it and `whyLine` renders the labels.
- Fit: `AFFINITY` (how much each kind of work serves each of the seven priorities, 0-3, with the catalog's longevity score folded in) picks up to two priorities the movement serves best, weighted by rank, and names them with their rank ("your #1 priority, building muscle, and your #2, getting stronger"). Goal mode names the goal and its own ranking. `howClause` adds what the movement does for that priority. Work whose best match is ranked 4th or lower says the higher priorities get most of the time. A focus area it trains is named. Warm-ups name the essential lift (or the day's main work) and the priority it serves; rehab mobility names the sore area. Swaps use the slot they replace; movements added by hand use `addedItem` (kind and muscles from the running exercise).
- How to move: pause comes from the running exercise's `pause` flag, else `pauseFor(name, primaryGoal)`, so it always agrees with the "Pause each rep" chip. The pause sits at the stretch for presses and squats, at the squeeze for rows, curls, raises and hip thrusts, and on the floor for deadlifts. Each line says whether to stop the set or keep going when the pause or the pace breaks (late reps: finish; early: stop and take about 10% off). Explosive lifts stop when a rep slows; holds stop when the position breaks; carries set down and finish; circuits keep going and scale; easy-cardio warm-ups and cardio get no line.
- Speed: `speedGuess` uses a stored `speed` (explosive/fast/medium/slow) when an item has one, else guesses from the name and reps. The progression-ladders thread is adding a speed guide per lift; when it lands, pass that field as `speed` and `tempoLine` follows it.
- Guards: `tests/exercise-fit.test.mjs` (6: every movement of 21 programs names a ranked priority and has a how-to-move line; goal mode; low-rank and focus lines; swaps and added moves; pause/stop wording; agrees with the pause rule), `tests/why.test.mjs` updated. Checked: `npm test` 1,171, `node scripts/build-web.mjs`. Not checked: a real phone.

## 2026-12-24: One Done button per exercise (8.9.1)

- Daniel: "Such a nice thing to have two done buttons." Each open set had a Done (− Done · n RIR +, or a quiet Done on later sets, or Done on stretches) beside the exercise's own Done (`ex-done`, `foldEx`). The set buttons now read Log; `ex-done` is the only Done on a card. The tip reads "Finished a set? Tap Log."
- Guard: `tests/owned-loads.test.mjs` counts the Done labels from `effortStepper` to the end of `exerciseCard` (exactly one). Checked: `npm test` 1,156. Not checked: a real phone.

## 2026-12-24: Short on Time (8.9.0)

- Daniel: "on the workout screen i would like the user to be able to press a short on time button before they start their workout. it should reprogram just that days workout to be just the essentials and use time saving tacticks".
- `short-on-time.mjs` (pure logic) rebuilds one generated day for a picked number of minutes: main lifts always kept, ramp-up sets kept before compound lifts, other lifts kept in plan order while they fit and paired with `SP.pairUp`, shorter rests (`shortRest`), a shorter warm-up, finishers only when they fit whole, at most one stretch. Days without lifts shorten their main piece. Full rules: `Docs/SHORT_ON_TIME.md`.
- Screen (`views-train.mjs`): **Short on Time** under Start on each open day, a sheet with 15/20/30/45 minutes (only picks that save 8+ minutes; the suggested one is about half the planned time), then a tag, **Undo** and a **What changed** list. `PM.dayPlan`/`PM.workoutPlan` take `{ short }`; the pick is `t.shortOnTime` and counts only today on that day. `MODEL_VERSION` unchanged (default output is the same).
- Defaults are my call, Daniel's to overrule: ask for minutes rather than guess; suggest about half.
- Guards: `tests/short-on-time.test.mjs` (9, including a 150-program sweep).
- Checked: `npm test` 1,164 pass.
- Not checked: a real phone, Safari, a Mac browser with a real workout, a signed-in account.

## 2026-12-24: Band lifts name a band (8.8.2)

- Daniel: "for band lat pull downs its telling me my body weight is the load".
- Cause: `isBodyweightMove` counted any catalog lift with no weight gear (barbell, dumbbell, kettlebell, machine, cable) as bodyweight, so band-only lifts got "Your bodyweight is the load". New `isBandLoaded(name, implement)` in `program-model.mjs` (the chosen implement decides; otherwise band-only catalog gear or "band" in the name; anything "assisted" is not band-loaded). `prescribeSetsRaw` gives band lifts a band note before the bodyweight check, and `implementOf` reads "band" from a library lift's name so the set column reads tension.
- The app does not keep a list of the player's bands; the note asks for a band by feel and the tension if it is printed on it. A band list (colors or tensions) under Equipment would let the plan name one.
- Guards: `tests/band-loads.test.mjs` (4). Checked: `npm test` 1,155. Not checked: a real phone.

## 2026-12-24: Re-rating a set keeps the timer (8.8.1)

- Daniel: "changing the RPE or RIR for an exercise should not reset the timer".
- Cause: a finished set is changed by tapping its pill (`toggleSet` takes it back), stepping, then Done (`finishRir`/`finishRpe` → `toggleSet`), which ran `afterSetRest` → `stopRest` + `startRest`. `toggleSet` now spots a set that was finished before (`again` = taken back with a `completedAt`) and skips the rest timer, the combo, the volume and the XP, and keeps the first `completedAt`. The − and + buttons only change the number and never touch a timer.
- Guards: `tests/rpe-scroll.test.mjs` (two new tests). Checked: `npm test` 1,151. Not checked: a real phone.

## 2026-12-24: RIR on every rep exercise, steppers, owned weights, green Done (8.8.0)

- Daniel's asks: "keep RIR in replace of RPE for all exercises that have reps, period"; "I don't have a 60-pound dumbbell, so I don't know why it's programming 60-pound Arnold press"; "I want them all to be buttons with a plus and minus button"; "The Done button should highlight green when the user is done with all their sets" and "maybe blink".
- RIR (`effort.mjs` `hasReps` = `isRirExercise`): anything not timed, not cardio, intervals, walk or metcon, and with no protocol. Before, only `kind` lift and power counted, so accessories (`kind: "accessory"`), drills and hand-added lifts (`kind: null`) showed the RPE menu.
- Steppers (`views-train.mjs` `effortCell`, `effortStepper`): no-rep sets get − Log · RPE n + (Log since 8.9.1) (`setRpeStep`, `finishRpe`, `EF.startRpe`/`stepRpe`), the exercise-level cardio effort gets − RPE n + (`exEffortStep`, `EF.stepEffort`, which no longer ticks a set). `setRpe` and `exEffort` stay for any old markup. `finishRir` and `finishRpe` both hold the row (`scroll-anchor.mjs`) and skip `scrollToNextBox`.
- Owned weights (`program-model.mjs`): cause was `implementOf` returning null for lifts not in the planner catalog (Arnold Dumbbell Press comes from the library through a swap), so nothing was snapped. It now reads the implement from the name. `ownedList` falls back to the home defaults (dumbbells to 50 lb) for Home Gym and Minimal when nothing is ticked; a Full Gym with nothing ticked is not guessed and gets a note on dumbbell loads over 50 lb. `heaviestIsTooLight` keeps the heaviest and raises reps (to 30 at most) to match the wanted effort. Ease Back In loads are snapped too. Onboarding's equipment step asks "Heaviest dumbbells you can use" (`DB_MAX`, `ownedDumbbells` in `app.mjs`). Variants and swaps are the progression-ladders thread's; this change touches load selection only.
- Done button: `.btn.ex-done.ready` uses `--ok` with `--on-ok` (Light and Dark) and a `donePulse` animation, off under reduced motion.
- Guards: `tests/owned-loads.test.mjs` (8), `tests/effort.test.mjs`, `tests/rpe-scroll.test.mjs`.
- Checked: `npm test`. Not checked: a real phone, Safari, the Mac layout in a browser, a signed-in account.

## 2026-12-24: Ease Back In and a steady RPE pick (8.7.0)

- Daniel's asks: "instead of just canceling a injury, the user has the option to ease it back in" and "I don't want the page to jump position after the user clicks RPE."
- Ease Back In (`views-pain.mjs` `protectEaseAsk`/`protectEase`, `program-model.mjs` `easeProtection`): offered for a marked area or rehab plan that is not on red flags and not already in stage 4 (`ease` on each `protections()` entry; lifts held after pain have none, they come back when cancelled). It puts the area's rehab plan straight into stage 4 (Return) with the ramp for the player's level (`rehab.mjs` `EASE_RAMPS`, stored as `start`/`step` on the plan; `holdLevel` picks it), keeps the area ticked, marks old pain reports cleared like a cancel, rebuilds, and logs a "rehab" entry. The ramp length is `returnWeeks` (stage 4 now lasts `returnDays`, still 28 days for a plan without its own ramp). The usual check-in rules still apply: pain 5 or more steps back to stage 3; finishing needs the days, 3 sessions and two quiet reports.
- Defaults are my call, Daniel's to overrule: beginner 60% +10%/week, intermediate 70% +10%, advanced 70% +15%, competitor 80% +20%.
- RPE pick (`scroll-anchor.mjs`, `views-train.mjs` `holdRow`): `setRpe` and `exEffort` measure the set row (its "last time" button, then the card) before the set finishes, and an after-render hook scrolls the page (phone) or the content column (Mac) back by however far the row moved, for 800 ms of redraws. An RPE pick no longer calls `scrollToNextBox`; the RIR Done button still moves to the next exercise.
- Guards: `tests/ease-protection.test.mjs` (7), `tests/rpe-scroll.test.mjs` (5).
- Checked: `npm test`.
- Not checked: a real phone, Safari, a Mac browser with a real workout, a signed-in account.

## 2026-12-24: Cancel injury protection (8.6.0)

- The injury guide (`views-pain.mjs` `protectionCard`) lists `PM.protections(t)` and cancels through `PM.cancelProtection(t, ids)` after a confirmation: the area is un-ticked, its rehab plan removed, and `programming.painCleared[id] = { at, checkins }` stops earlier pain reports counting (`pain-hold.mjs` `holdInputs`). The pain log is not edited. `checkins` is set just before an open workout's start, so the check-in that follows it still counts. `painCleared` is absent unless used, so `MODEL_VERSION` is unchanged.
- Checked: `npm test` 1,128 pass; headless Chrome at 390 px (rehab plan and a held lift listed, Keep, Cancel for each, the account copy and a reload).
- Not checked: a real phone, Safari, a real signed-in account, two devices.

## 2026-12-24: Paired short sessions and the decision trail (8.5.0)

- Items 13 and 14 of the backend list Daniel approved ("do everything except 12"). `MODEL_VERSION` 26, saved programs rebuild once.
- Paired sessions (`smart-planner.mjs`): `plannerConfig` sets `paired` when `sessionLength <= PAIRED_UP_TO` (30). `strengthItems` then picks a lift for every slot and hands them to `pairedItems`: the day's main lifts always stay, every other lift is tried in the plan's order and kept if the session still fits (at most 6 lifts with 22 or more lifting minutes, 4 with 13 or more, else 3), every lift starts at two sets, and spare time goes to whole rounds. `pairUp` makes the best matches first (`pairScore`: push with pull 3, big lift with a small move 2, two small moves 1, never two big leg lifts, a carry, or lifts that share a muscle). Pairs carry `superset: "p1"`, `"p2"`; the rest timer, the plan (`pairWith`) and the Program screen read that label.
- Time (`setCost`, `duration`): a paired lift costs 0.65 of its usual set time, a small move done in a big lift's rest (`rides`) 0.5. Only when the main lifts alone do not fit does the one on its own join a pair as a third station; each station then costs 0.5. `settlePairs` puts a lift back on full rests when its partner is taken out later (`fitTime` calls it on every drop).
- Warm-up (`strengthWarmup` with `ctx.paired`): no easy cardio, two drills, ramp 2 minutes, partner ramp 1 minute; 55 and over or anything sore keeps the 2-minute easy cardio (and the extra drill when sore) unless `rehabOpens`. This is my call, Daniel's to overrule: before, a 20-minute day spent 7 of its minutes warming up.
- Decision trail: `passedOver(p, m, ctx, intensity, used)` runs at each pick and returns up to two `[name, code]` for lifts that would normally come first; the lift keeps them as `over` (and `standIn` when it fills another slot). `ctx.cut` collects lifts picked and then left out; `fitTime` adds the lifts it drops; `settleTrail` keeps at most four per day and removes any name the day still holds. `J.forget` takes a left-out lift's day back from the weekly joint limits, which is also what makes the "week" reason true.
- Words (`why.mjs`): `overLine` (one sentence per code; it says nothing when the reason cannot be checked against the week as it stands), `pairLine`, `dayWhy`. `liftWhy` keeps three sentences at most: what, picked over, paired with, then volume and reps as room allows.
- Measured with `npm run sweep` (3,000 programs, seeds 7 and 21): clean 98.3% to 99.5% and 99.4%; lifts on one set in 20-minute sessions 69 to 13 and 7; programs with many one-set lifts 37 to 5 and 6; no rule that must hold was broken. `CLEAN_FLOOR` is now 0.985.
- A default player at 30 minutes, four days: every muscle group at or above its weekly minimum (core was 2 of 1.9 and is 3; hamstrings 4 to 8; shoulders 4 to 10), five or six lifts a day in place of three. At 20 minutes, three days: no lift on one set; calves and core still get nothing, and the audit says so.
- Guards: `tests/paired-sessions.test.mjs` (14), `tests/decision-trail.test.mjs` (6, including a truth check of every trail entry across 150 programs from random answers).
- Checked: `npm test` 1,121 pass; headless Chrome at 390 and 1280 px, 12 new steps (30 minutes a day set in the Program form, partner named on Program, day line and picked-over lines on Workouts, every day of the week drawn, a finished set sending the player to the partner) plus the 36 steps of 8.3.0 and 8.4.0 again.
- Not checked: a real phone, Safari, a real 20-minute session done against the clock (the minutes are the model's, not a stopwatch's).
- Not built from `Docs/TRANSPARENCY_IDEAS.md`: sets taken off a lift for time (only whole lifts are recorded), what `fitVolume` moved, and a "what would change this" tap.

## 2026-12-24: Server care: summary rows, limits, word check, moderation, deletion checks (8.4.0)

- Daniel asked for a list of backend changes, then: "do everything except 12" (12 was the sign-in code fix in the batesai.org repo). This release is items 1, 3 to 11 and 15 of that list. Items 13 and 14 (generator) and item 2 (workouts as rows) follow in their own releases.
- Summary rows (`Server/functions/_lib/summaries.mjs`, table `ef_summaries`, migration `0014_summaries_limits_and_moderation.sql`): `loadSummaries(db, ids, epoch)` returns each account's week score, lifetime totals, public flag and recent feed events. A row is trusted when its `revision` equals the save's, its `profile_at` equals the social profile's, and no workout dated ahead (`pending_at`) has come due; otherwise the save is unpacked once and the row rewritten. A row from an earlier week counts zero for this week without unpacking. `setProfile` also deletes the row. Leaderboard, feed, kudos check and the friends list (`Social.friendList`) use it. `loadPeople` (whole save) is left for achievements and old duels only.
- Any write to `ef_state.data` outside `PUT state` must raise `revision`, or the row goes stale.
- Stale copy (`[[path]].js` `PUT state`): on an account with `replaced_at`, a save is refused (400, `code: "replaced"`) unless the body carries `replaced` equal to it (8.4.0 app, `core.mjs` `saveOnce`) or its `port.updatedAt` is no older than `replaced_at` minus `STALE_COPY_SLACK` (one hour). This closes the gap noted in 8.3.0 for a device still running an older cached app. What it cannot catch: that old app, if the player edits their answers on it before it updates.
- Errors (`errors.mjs`): `BadRequest` (400) and `TooMany` (429) are what a caller did; everything else is logged as `endgame api failed {ref, method, path, error, at}` and answered 500 with `ref`. The app shows "Reference: xxxxxxxx." (`core.mjs` `api`). Shared checks that throw a plain `Error` (`validateState`, `validatePainEvent`) are wrapped where they are called.
- Limits (`limits.mjs`, table `ef_rate`): name 10 a day, friend requests 40 a day, friend list changes 200 a day, groups started 5 a day, other group actions 60 a day, blocks 100 a day, profile 60 an hour, food diary 900 an hour. Saves are counted on the `ef_state` row itself (`rate_hour`, `rate_n`, 1,200 an hour) so a save costs no second write. A counting fault lets the write through.
- Words (`word-filter.mjs`): hashed lists, no word in plain text. `INSIDE` matches anywhere in a word, `WHOLE` only a whole word (for strings that are also parts of real names). Letters spaced out one or two at a time are read together. `wordHash("word")` gives the entry to add. Used by `chosenName`, `publicName` (first names), group create and the open-group list.
- Moderation (`ef_moderation`, `scripts/moderate.mjs`): `pause`, `clear`, `rename`. `flaggedIds` is the report rule plus pauses, minus anything before the account's latest `clear`. `nameHeld` blocks `PUT social/name`. A pause follows a member who deletes and returns (`member`, `carryOver`). Reports keep `seen`.
- Pain ids (`pain-api.mjs`): stored as `<account id>:<id>`; rows from before keep their plain id and are still listed, deduplicated and deletable.
- Food diary size (`ef_nutrition_usage`, three triggers on `ef_nutrition_items`): totals follow every insert, update and delete; an account from before the table gets its row on its next save.
- Retired features: `stateRewards` reads once per server instance which accounts hold a raid reward and skips the table for everyone else; `settleChallenges` stops once no duel is pending or active.
- Deletion: `Server/tests/server-care.test.mjs` fills every table for one account, deletes it, and scans every column of every `ef_` table for its id, its member id and its names. The delete now names `ef_summaries`, `ef_rate`, `ef_ai_usage`, `ef_nutrition_usage`, `ef_group_members`, `ef_blocks` and `ef_membership_links` itself instead of leaning on cascades.
- `migrate.mjs` remembers each table's columns for one run, so several new columns on one table cost one query (the free plan allows 50 a request).
- Sweep: `scripts/sweep-programs.mjs` (`npm run sweep`), exits 1 on any rule that must hold or under 97.5% clean. Seed 7 today: 98.3% of 3,000, no rule broken. `tests/program-sweep.test.mjs` runs 400.
- Checked: `npm test` 1,101 pass; headless Chrome against `npm run dev`, the 8.3.0 check again (28 of 28) and 8 new steps: a friend's workout on Friends, the board and the feed; a second workout showing at once; a refused word in a name and in a motto; the eleventh name change; a provoked server fault showing its reference.
- Not checked: a real phone, Safari, a real sign-in, the live database (the migration runs on the preview before the merge), `npm run moderate` against production (it needs Daniel's Cloudflare login; its statements ran on the test database only).
- Daniel's to confirm: the word list (short, hashed, see `word-filter.mjs`), the limit numbers, and that a pause follows a returning member like blocks and reports do.

## 2026-12-22: Names, deleted accounts, day limits, In-depth coaching (8.3.0)

- Daniel: "the deleted profile should not be restored. the leaderboard shouldn't have the google full account name but just like the first name and no profile pic. the user should have the option to change their visible username. and i really need you to go thru all the possible training combinations and clean it up."
- Names (`Server/functions/_lib/names.mjs`): `publicName(name, id, chosen)` is the only name another player is ever sent: the chosen name, else the first name of the account name, else "Player XXXX". `chosenName` checks what is typed (2 to 24 characters, letters, numbers, spaces and `. _ ' -`, no link, no staff-sounding word). `PUT social/name` saves it in `ef_accounts.public_name` (empty goes back to the first name). No profanity filter and no rate limit on changes: a bad name is handled by Report ("Inappropriate name or content").
- No picture: the Community header draws the player's own badge (`useGooglePic: false`). Friends, feed, leaderboard and group rows have no image. The account picture still shows to its owner in Settings.
- Deleted accounts (migration `0013_visible_name_and_deleted_accounts.sql`): `DELETE account` writes a salted hash of the member id to `ef_deleted_members` and moves other players' blocks to `ef_carried_blocks`; reports keep `target_member`. The next sign-in makes a new account with `replaced_at` set, takes the carried blocks and reports, and nothing else. Client: `forgetPlayer(id, { unlink: true })` on the device that deleted; `AS.staleLinkedCopy` in `doCheckAuth` erases the linked copy on any other device instead of uploading it.
- Design choice to confirm with Daniel: blocks and reports follow the returning member (so deleting an account is not a way out of a block or a quarantine). To make a return a clean slate, drop the `carryOver` call in `[[path]].js`.
- Programs (`MODEL_VERSION` 25, saved programs rebuild once). Swept 6,000 random answer sets before and 9,000 after (three seeds): clean programs 77.6% → 98%. New in `program-generator.mjs`: `dayLimits` (sets a day 30 / 34 / 38 by intensity, 12 / 14 for one muscle, 10 to 12 lifts; × 0.85 at 55+ and under 18, × 0.92 at 40 to 54, × 0.9 for beginners), `capDays`, `consolidate`, `keepsFrequency`, `SESSION_MAX_MINUTES` 120, `trainable`. `smart-planner.mjs`: `liftCeiling` (6, or 7 for all-out and max-training non-beginners; one fewer at 55+ and under 18), the joint-safe fallback in `pick`, the under-18 rep floor in `makeItem`. Guard: `tests/program-limits.test.mjs`.
- What the sweep still finds (per 3,000): about 300 muscle groups ruled out by injuries and equipment together (now said in the audit), about 130 one-set lifts in Minimum mode and 20-minute sessions (by design), about 40 programs with several one-set lifts (30-minute daily limits), about 20 groups short where the week is 20 to 30 minutes a day.
- Pain (`pain-rules.mjs`, both copies): `stopReason` reads `kind` and `set`. `injuryFlags` adds `Ribs` (`loadsRibs`). Guard: `tests/pain-kind.test.mjs`.
- In-depth coaching: `why.mjs` (`movementWhy`, `foodWhy`, `itemFor`), setting `deepCoaching`. Built only from the program item, the day and the plan row: it never invents a reason for a movement the player added. Guard: `tests/why.test.mjs`. This is idea 12 of `Docs/TRANSPARENCY_IDEAS.md` in its simplest form; the decision trail (idea 1) is not built.
- Typed text (`keys.mjs` `typedFields`, `restoreTyped`; `app.mjs` `act`): a redraw that no tap or change started keeps what is typed in boxes without `data-change`, `data-input` or `data-ob`. A redraw inside an action still clears them. Found by the browser check: a sync finishing while the name sheet was open put the old name back, and Save sent it.
- Colour: `--gold-mark` (light #9A6F00) for the level ring, meters and achievement icons; `PALE_COLORS` gains peach. Guard: `tests/colour-contrast.test.mjs`.
- `tests/goals.test.mjs`: the beginner-against-competitor check counted exercises at exactly 60 minutes, where the hour limits both (it held by one item and was already false at 45). It now compares weekly sets at 90 minutes.
- Checked: `npm test` 1,084 pass; headless Chrome at 390 and 1280 px against `npm run dev` with two signed-in members and a second device, 28 checks: first name only and no picture on every Community section, the name sheet (refusals, save, reload, back to first name, Enter), Report, delete and return (no saved copy, new friend code, second device erased, block carried), In-depth coaching on the plan, in a running workout and on the meal plan, every tab in both themes without sideways scroll.
- Not checked: a real phone, Safari, a real Google or Apple sign-in, the migration on the production database before release, a device still running the old cached app when its account is deleted (it could upload its copy once before it updates).
- Still open: talent points (nothing changed). Chosen names have no word filter. Server items from 8.1.0 (per-account board summary row, pain id shared across accounts, friends-list lifetime totals, `SUM(LENGTH(v))` per nutrition save).

## 2026-12-22: Partly done workouts, pain by kind and set (8.2.0)

- Daniel: "it is marking workout as completed when I have not completed all of them … there should definitely be a delineation between completed and partially completed and not done." Cause: Finish saved a workout with sets left without asking, and only the calendar read `session.plan`.
- One rule, in `calendar.mjs`: `workFills`, `workStatus` (null, partly, done), `partlyText`, `restOf`. Workouts (`stateOf`, `markTag`), Program (`PM.dayStatusThisWeek`, `RL.lapSessions` for days on / days off), Home (`streakCard`) and History all read it.
- "Finish the Rest": `startScheduled` trims the freshly built workout with `restOf` and stamps `continues` (the first session's id) on the new one. A continuing session is asked for everything still open, so what it leaves open is what the workout has left.
- Finish with open planned sets opens the end-workout sheet first (`WX.exitChoices(...).partly`). Auto-finish (all done or skipped) is unchanged and does not ask.
- The account keeps `plan` and `continues` with each session (`account-sync.mjs` `sessionsMeta`), so a second device reads the same state.
- `planCounts` leaves out exercises the app skipped at the start (`autoSkip`). An exercise the player skipped still counts as planned.
- Daniel: "select which set caused pain, so that it doesn't just auto-delete the exercise or movement pattern by default … a sharp bone twinge pain in my rib … selecting chest pain makes the app think i'm dying."
- Pain entries gain `kind` (`PAIN_KINDS`) and `set`; area `Ribs`. Server: migration `0012_pain_kind_and_set.sql` (two nullable columns on `ef_pain_events`), `pain-api.mjs` stores and lists them. Thresholds in `restrictionFor` and `stopAreas` are unchanged.
- The pain sheet keeps its fields on `ui.sheet` (`__changes.painField`) so the choice for today follows severity, area and kind (`PS.todayDefault`). `savePain` applies keep, stop (`actions.painStopHere`) or route (`actions.painInWorkout`).
- Not done: kind does not change program thresholds or which later exercises are routed (still by joint). `Ribs` routes nothing at program level. Set number is stored and shown, not yet used in the rules.
- Checked: `npm test` 1,059 pass; headless Chrome at phone and Mac sizes, 54 checks (pain sheet defaults, chest and ribs wording, partly done on every screen, the rest of a workout, done after finishing it). Not checked: a real phone, Safari, a signed-in account on the live site, the migration on the production database before release.
- Open question from Daniel, nothing changed: "I don't know if I want talent points in there or not."

## 2026-12-22: Weekly minimums, nutrition aims, API hardening (8.1.0)

- Daniel: "look over every square inch of this app and bring it up to world class standards. especially with regard to backend logic, GUI coloration, and compounding variables in training regimes. including users who have a multitude of goals for nutrition and seperate ones for training". During the run: "the page should not jump up to the top exercise that has yet to be completed", "I can't seem to change the RIR for the first set of every exercise".
- Programs (`MODEL_VERSION` 24, saved programs rebuild once). `generateCore` builds the week as before; only when a muscle is a set or more under its own minimum does it rebuild, first with the day's unused minutes (`reclaim`), then with `findRoom` levels 1 and 2 (`fitVolume`, `force`). `coreDrillSets` credits stability drills toward the Core minimum. Guard: `tests/minimums-first.test.mjs`. Measured on 9,120 programs: muscle groups more than a set under minimum 1,777 to 160; a top-priority group at zero 656 to 10 (all age 60 with very short sessions).
- Nutrition aims: `diet-goals.mjs` (`AIMS`, `resolveAims`, `energyFor`), settings `aims`, `then`, `trainWithFood`. Aims only cap a pace or lift a protein or fibre floor inside the ranges `diet-targets.mjs` already allows. `runDiet` returns `aims` and `energy`. Guard: `tests/diet-goals.test.mjs`. The pace and protein figures in `PACE`, `PROTEIN` and `FIBRE` are coaching judgment, not trial results.
- Food to training: the Nutrition tab writes `t.energy = { state, ramp, day }` while a cut is being followed (food logged on 3 of the last 14 days, or 2 weigh-ins). `energyHold` in `program-model.mjs` reads it for 10 days; `heldWeek` in `program-generator.mjs` caps a loading week at the base week's sets (half the ramp for recomposition). Deload and peak weeks are untouched. The generator's output is unchanged when no note is present.
- Stacking check (162 programs: 54 at each of three skip-volume levels): the deficit hold never takes a muscle below the base week; no muscle reaches zero in any combination of opening week, "too hard" skips and the hold. The opening week at 85% is the low point, about one muscle group under its target minimum per program, as before.
- Workout screen: `nextStop` in `rest-timer.mjs` decides where the page goes after a tick (superset partner, else down, never up). The first undone set of every exercise shows the reps-in-reserve stepper (`effortCell`, `isOpen`).
- API (`Server/tests/hardening.test.mjs`, 14 tests): feed posts carry `volumeKg` only for their owner; future-dated workouts are skipped (`CLOCK_SLACK_MS`); `FEED_PER_PERSON` 20; a week scores at most 7 days, `MAX_SCORED_WORKOUTS_PER_DAY` 3, `MAX_SCORED_SETS` 80, `MAX_SCORED_KG` 60,000; the public board reads `ef_state` rows saved this week (index `ef_state_updated`); AI limits are counted in `ef_ai_usage` (`AI_HOURLY` coach 20, import 10; `AI_DAILY_CEILING` 1,500 for all accounts); wrong-shape bodies answer 400; saves are sized in bytes. Migration `0011_reads_and_ai_usage.sql`.
- Groups: `group/kick`, `group/rotate` (owner only); a quarantined account cannot list an open group; open groups whose owner is blocked or quarantined are not offered; reports accept `group:<id>`.
- `scripts/check-live.mjs` no longer fetches `_headers` and checks the app page's security headers instead.
- Checked in headless Chrome at 390 and 1440 px against `npm run dev` data: workout scroll, the stepper on first sets, nutrition aims (add, order, remove), the goal card, group owner controls. No page errors.
- Not tested: a real phone, Safari, a signed-in save on the live site, the AI limits against production D1.
- Left for Daniel: whether talent points stay (Daniel, 2026-12-22: "I don't know if I want talent points in there or not"; nothing was changed); deleting a profile and signing back in clears blocks, reports and quarantine; the public board lists accounts under their Google or Apple name by default (now stated in `privacy.html`); the three questions in `Docs/TRANSPARENCY_IDEAS.md`.
- Next: `Docs/TRANSPARENCY_IDEAS.md` (first slice: ideas 1, 2, 3 and 7); a per-account summary row so boards stop reading whole saves; energy state from the weight trend itself, not only the block.

## 2026-12-22: Redesign, rehab, and a full proof of the calculations (8.0.0)

- Daniel: "proof all of the algorymths and behind the scenes code. make sure everything looks legit. it needs to be a world class app. that means world class design as well... i just want to keep the tabs and menus general layout the way it is", "Someone should be able to come in with an injury, get a custom workout plan based on their injury, and rehab it themselves", and "overall it sounds like a chat log that an ai made with itself while editing the web site".
- Four audits ran the real code against made-up players: programming (18 findings), workout sessions and loads (23), nutrition (28), accounts and social (23). One is open: the sign-in handoff ignores the PKCE challenge (`Docs/BATESAI_LOGIN.md`).
- Rehab: `rehab.mjs`, `views-rehab.mjs`, `Docs/REHAB.md`. No clinician has reviewed it.
- Terms: `waiver.mjs`, `terms.html`. Raising `TERMS_VERSION` asks everyone again. No lawyer has reviewed them.
- Programs (`MODEL_VERSION` 23, so saved programs rebuild once): `usableGear` in `smart-planner.mjs`; `gearList`, `volumeTargets` (`want`), `lapTargets` and `tidyDays` in `program-generator.mjs`. `gearExact` marks an equipment list made since the bench and rack counted; lists without it are taken to have them.
- Loads: progression is per lift and rep range (`trackOf` in `smart-coach.mjs`); short-rest sets climb `CLUSTER_REPS` before the weight does.
- Calories: `REVIEW` limits, `roomToCut`, `data.plan.energy` in `diet.mjs`; two-device merge with a stored base in `nutrition-sync.mjs`; planner `portionOut` and `planDay` in `nutrition.mjs`.
- Accounts: `progress-save.mjs`; saves above 1.4 MB are gzipped (`Server/functions/_lib/state-store.mjs`).
- `build/web/_headers` sends a Content-Security-Policy: only this site's scripts run. An inline script or a new outside script needs a change in `scripts/build-web.mjs`.
- Guard tests: `tests/plain-words.test.mjs` (no change-log talk on screens), `tests/programming-proof.test.mjs`, `tests/nutrition-engine.test.mjs`, `tests/live-controls.test.mjs`.
- Not tested: a real phone, Safari, a signed-in save on the live site. The checks used Chromium at 360, 390, 820 and 1440 px.
- Next: a clinician's look at `Docs/REHAB.md`; the hands-on list in `Docs/REAL_DEVICE_CHECK.md`; figures for the rehab moves.

## 2026-12-21: Food swaps, one goal card, wider food rules (7.101.0)

- Daniel: "the how this worked out section has duplicative info. and i want the ability to press swap next to any item that the meal planner placed in my diary, even after i placed it. i should easily be able to swap proteins / carbs / fats. and each meal should sort them by relevance."
- `food-swaps.mjs` (pure): `STAPLES` (44 foods, values copied from `foods-usda.json`), `FIT` (role, then food, then four digits: breakfast, lunch, dinner, snack, 0 to 3), `swapOptions` (order: how usual at that meal, what the player logs at that meal in the last 60 days, how close the calories land), `swapAmount` (a protein for a protein keeps the protein and stops at 25% more calories, everything else keeps the calories; counted foods land on whole or half units), `swapRow`. To add a food: a row in `STAPLE_ROWS` and its four digits in `FIT`.
- `views-nutrition.mjs`: `swapButton` in `mealsTable` and `planTable`, sheet `nutSwap`. Diary rows the planner writes now carry `role` and `foodId`; older rows are matched by name. `swapPlanRow` (one blind swap) is gone.
- `goalCard` holds what the goal card and the block card both said. `facts` removes repeats.
- `diet-rules.mjs`: longer term lists, plus `usually` (dishes normally made with an allergen) and `free` (claims that settle it). `usually` is skipped when the food has an ingredient list. Checked against all 12,881 names in the food table: the milk, egg, shellfish and vegan lists miss none of the names a keyword sweep finds.
- Not tested: a real phone, Safari. The meal ratings in `FIT` are judgment, not data.

## 2026-12-21: Account saves and privacy (7.100.2)

- **Every write from endgamefitness.app was refused with 403 since the domain move (7.86.0)**: `validMutation` compared `Origin` with batesai.org only. It now uses the exact list `ORIGINS` in `Server/functions/api/endgame/[[path]].js`. Add a new domain there before the app moves to it. The dev server rewrites `Origin`, which is why local runs never showed it; `Server/tests/account-devices.test.mjs` sends every origin to the real handler.
- `core.mjs` `saveOnce`: a copy just read from the account is merged first (`mergeCloudSessions`), and newer answers are adopted (`syncDecision` "pull"), before the upload.
- `core.mjs` `isLinked`, `linkedName`, `linkAccountTo`: switching players never moves the account. A second account signing in on a device whose player belongs to someone else gets its own player.
- `Server/functions/_lib/names.mjs` `publicName`: applied wherever a name goes to other players. Old rows with an email are cleaned when read, and rewritten at that member's next request.
- Leaderboard: other entries carry `scores: { prs }` only, and `port.game.isPublic === false` leaves the public scope. In the friends and group scopes, feed volume next to the per-bodyweight score can still hint at a bodyweight; the privacy page says so.
- Not tested: a signed-in save on the live site (needs a real account). The live check sent a signed-out write and got 401 "sign in" where it used to get 403.

## 2026-12-18: Goal or your own priorities, strongman goals and event training (7.63.0)

- Daniel: "put back in the priority organizing? But the user has to pick between a goal or customizing it themselves? That way the goal programming can be accurate" and "make sure we have strong man goals and training modalities in there too".
- Answers (`program-generator.mjs` `normalizeAnswers`): `priorityMode` "goal" | "custom" (missing reads "goal"), `customPriorities` (the player's ranking, remembered while a goal steers), `parkedGoal` (the goal kept while in custom mode), `styles` (custom only: strongman, olympic, metcon). `priorities` stays the one order the engine reads. `goals.mjs` `setPriorityMode(answers, mode)` switches both ways; `applyGoalToAnswers` switches to "goal".
- UI: `views-programming.mjs` `priorityModeChoice`, `prioritiesStep` (restored drag-to-rank from Docs/archive/WHAT_MATTERS_MOST.md, Forge icons), `styleChips`, `prioritySection` (first in the builder sheet); actions `pfPriorityMode`, `pfRank`, `pfStyle`. Onboarding goal step (`views-goal-setup.mjs` `obPriorityMode`); Goals page note and `goalFollowParked` (`views-goals.mjs`); `.rank-*` and `.style-picks` CSS.
- Strongman: `strongman.mjs` (EVENTS with options in preference order, gear and injury flags; `eventOption`, `eventFor`, `blockedEvents`). `goal-catalog.mjs` branch `strongman-sport` with 4 goals and an `events-week` benchmark. `goal-plan.mjs` returns `eventSessions`/`events`, plus `STYLES`, `stylePlan`, `planFor` (goal plan, or style plan in custom mode). `program-generator.mjs` `eventBlock` puts up to 3 events a week before the first lift; `goalLimits` reports blocked events. Gear group "Strongman" in `GEAR_ITEMS`.
- `MODEL_VERSION` 12. Tests: `tests/priority-mode-strongman.test.mjs` (old saves, switching both ways, ranking drives the program, events and substitutes, injuries, styles, builder and onboarding render). 601 unit tests pass.
- Not tested here: the drag on a real phone or Mac, and the browser (Playwright) suite, since this container has no browser. Next pathways: distance-based carries once sets can log metres; event-specific loading (yoke and log weights) in the load rules; a strongman equipment preset.

## 2026-12-18: Guided first-run setup, exercise demos, real-device check (7.62.0)

- `exercise-demos.mjs`: a 2D figure rig (fixed bones, two-joint IK) posed in keyframes and animated with SVG SMIL, theme tokens only. `demoIdFor(name)` maps exercise names (warm-up target, guide key, single-move Tabata/EMOM/AMRAP, cardio machine, then ordered regex rules). `demoBlock` is shown at the top of the How To sheet in `views-train.mjs`; reduced motion gets start/finish frames. 76 demos; coverage 99.5% of programmed sets, 428 of 876 library names (`node scripts/demo-coverage.mjs`). How to add one: `Docs/EXERCISE_DEMOS.md`.
- `app.mjs` onboarding: `STEP_INFO` gives each step a title and "why we ask" line (`.ob-head`). `obSkip` (only after the waiver) fills name/age 30/weight and `goalSkipped`, then `finishOnboarding({ skipped: true })` sets `t.setupSkipped`. `setupCards()` on Home shows "Finish your setup" (opens the builder; cleared by `pfRebuild` or Dismiss) and "Save your progress" (`!ui.user && store.deviceOnly && !store.saveHintDismissed` and at least one session). Intro feature line mentions animated demos.
- Release process: `Docs/REAL_DEVICE_CHECK.md` and `scripts/release-screenshots.mjs` (Playwright from `PLAYWRIGHT_DIR`, not a repo dependency; writes to gitignored `release-shots/<version>/`).
- Not tested here: the screenshot script was not run (no browser in the build container); no real phone or Mac look at the demos, the new setup header, or the cards. Demos were checked frame by frame as rendered PNGs.

## 2026-12-18: Cardio logs distance, pace and heart rate (7.61.0)
- Daniel picked item 2 of the "world class" list: real cardio logging. `cardio-log.mjs` (new, pure): `logsDistance(e)` (timed cardio/intervals/walks via `tools.isCardioExercise`, not warm-ups, Tabatas, metcons), `toMeters` / `distanceValue` (mi for lb, km for kg; "5k", "2 mi", "800 m" accepted), `cleanHr` (30-240), `paceKind` + `paceText` (per mi/km; bikes speed; row/ski per 500 m; swim per 100 m), `exerciseTotals` / `exerciseSummary`, `setLine`, `prevLine`, `sessionCardio` / `sessionDetail` (cardio sessions only).
- `views-train.mjs`: cardio set rows get MI/KM and BPM inputs (`setDistance`, `setHr`; blank clears, a typo keeps the old value), a `#cardio-pace-<ei>` line refreshed in place by `paceRefresh` (no redraw, so the cursor stays), Previous shows time · distance, history sheet uses `setLine`, Edit Workout has `ed-d-*` / `ed-h-*` fields. `app.mjs` Home row second line uses `sessionDetail` when it has something. `style.css` block "Cardio sets (7.61.0)" at the end.
- Data: sets gain optional `distanceM` (metres) and `avgHr`; sync carries them inside `sessionsMeta.timed`. No server, schema or generator change.
- Not checked: a real phone (narrow layout has its own grid at 420 px and below) and the cloud sync round trip with a real account. Next pathways: drive running/rowing goal benchmarks from logged distance (`goals.mjs` counts minutes only today); a distance or pace target from the generator on long sessions; PR tracking for fastest mile/5k; fill these boxes from a wearable once one is connected.
## 2026-12-18: Community is just friends (7.60.0)
- Daniel: "the whole card thing and share qr code isn't built out and it's a little too much. i think friends are great. i think the party and boss idea need to go. challenges need to go".
- Community sections are now Friends (first), Feed, Leaderboard, Group, Season, Quests. `friendsPane` in `views-community.mjs`: friends sorted by training days this week, then level; "X of N trained this week"; a ⋯ menu per friend (Remove, Report, Block); friend requests; Add a friend (code, Copy, Send request, waiting list); Blocked list. Forge icons only (`people`, `more`), CSS block "Friends (7.60.0)" in style.css.
- Removed from the app: `player-card.mjs`, `qrcode.mjs`, `gym-party.mjs` (and the server copies plus `party.mjs`), the Share / My Card / Add Rival sheets, Rivals, Gym Party, Challenges and Share sections, the group raid card, the boss bar in workouts (`ui.onSetLogged`), the Live duel card on Home, Share Card on the summary, raid damage in `local-game.mjs` `applySession`, `BOSS_CATALOG` and friends in `game-rules.mjs`, the raid and duel quests, and the client calls `challenges`, `challenge`, `respondChallenge`, `raidContributors`. Group invite codes moved to `local-game.mjs` (`newGroupCode`, `normalizeGroupCode`).
- Removed from the API: `raid/status`, `raid/contributors`, `social/challenges` (GET/POST/respond), `party/*`. They now answer 404 "Unknown endpoint". `weekly-raids.mjs` keeps only `raidRewards`, so earned raid XP still loads with the account save.
- Earned XP kept: `socialXp` runs `settleChallenges` first (declines pending duels from past weeks, settles active ones after their week, so the winner still gets +150) and counts all past duel XP. Retired achievements (`raid_slayer`, `duelist`, `nemesis`, `slayer`) have `retired: true`: they stay counted and show only to players who earned them (`R.visibleAchievements`, server `shown` list).
- Old data: saves keep `rivals`, `household.raids`, `household.challenges` (ignored); an old saved Community tab (`rivals`, `party`, `challenges`, `share`) opens Friends; `?party=` / `#party=` / `#card=` links are stripped from the address and do nothing else. No tables were dropped.
- Tests: `tests/community-friends.test.mjs` (old save loads and still counts a workout, Friends first, removed files gone, deep links cleaned, retired achievements, quests, client calls); server tests updated (removed routes 404, running duel settles, raid rewards still load). Browser e2e updated but not run (no Chromium in the container).
- Next pathways: drop the unused tables in a later migration once Daniel agrees; friend search by name; a friends-only leaderboard toggle; real-phone look at Friends.

## 2026-12-18: Coach notes on every Workouts day (7.59.0)
- From Daniel's world-class list (item 4, "one line on why today looks the way it does, like 'presses held for your elbow until Jan 10'"). New pure module `coach-notes.mjs`: `dayCoach(t, w, { at, next, plan, restrictions })` returns `{ line, rank, more[], exercises{} }`; `mergeCoach` combines a day's sessions; `exerciseNote` reads one exercise's note. Listed in build-web FILES and sw.js.
- Pain reasons come from a counterfactual: the same program rebuilt with no holds and no ticked injuries (`PG.generateProgram` + `PM.applyLearned`, memoized per saved program, about 15 ms once), diffed per day. A removed lift is blamed only when it loads a held area (`PG.injuryFlags`) or carries its own stop; anything else that moved is ordinary programming. Dates come from `PP.clearsOn` (when the stop lifts; moves return at the next microcycle start, said under "Why else"). Stand-ins pair by the same `SP.CATALOG` pattern on the same day.
- Trims for the next workout (check-in, skipTrim, layoff, feedback) only show on the page that starts next (today's or the next cycle's first day). `views-train.mjs` replaces the "Mesocycle week" caption with the note; `.coach-note`, `.coach-more`, `.ex-why` in style.css (Forge tokens). Program generator untouched, so no MODEL_VERSION bump.
- Not checked: a real phone or Mac, the browser e2e suite (rendered `workoutsView` in Node with stubs: notes and exercise lines appear as expected).
- Open: rest days show no coach note (the rest-day card explains the walk); the active workout keeps its own trim notes (`views-checkin.mjs activeNote`); the Program tab could reuse `dayCoach` for its day list; wording is English only.

## 2026-12-18: feels native on phones: install, offline at the gym, haptics, lock-screen timer alerts (7.58.0)
- Daniel picked "Feels native: installable to the home screen, works offline at the gym, haptics, lock-screen timers" from the world-class list ("and do 2 3 4 5 6"). Full notes, platform limits and next pathways: `Docs/NATIVE_FEEL.md`.
- `native.mjs` (new): `haptic` (vibrate on Android, iOS 17.4+ switch tick on taps only), `keepScreenOn` (Wake Lock, re-asked when shown), `scheduleAlert`/`cancelAlert` (notification via the service worker when the app is hidden: "ends at" then "over"), `installAdvice`/`installState`/`promptInstall`. Wired into `views-train.mjs` (rest), `views-work.mjs` (timed blocks), `views-tabata.mjs`; `joy.mjs` kept as is (its test locks its own buzz rules).
- `sw.js`: slow-navigation fallback (`SLOW_MS` 4000, saved-only window 60 s), `ignoreSearch` for navigations, `notificationclick`. New icons and `native.mjs` precached; splash images not precached.
- `core.mjs`: sync-later flag `endgame.syncPending`, `pendingText` offline wording, `retryPendingSync` (online / visible / sign-in; 20 s throttle; no overlap with a save in flight). `app.mjs`: offline bar, Settings > Phone App card, wake lock while a workout is open.
- Icons: `scripts/make-app-icons.py` (Pillow) draws `app-icon-*.png`, `apple-touch-icon.png`, `splash/launch-WxH.png`. `index.html` iPhone meta + launch screens; manifest maskable icons, `launch_handler`. `build-web.mjs` ships `splash/`; `cloud-build.mjs` hashes files in subfolders.
- Tests: `tests/native.test.mjs` (13). 639 pass. Not checked: a real phone (install, notifications, wake lock, iPhone tick) and the browser e2e suite (no Chromium in the container).
- Next pathways: server Web Push so iPhone gets the end-of-rest alert; per-minute EMOM alerts; manifest shortcuts; icon badge when a workout is due.

## 2026-12-18: visible progress: estimated max, weekly sets per muscle, named records, weekly recap (7.57.0)
- Daniel picked "Visible progress: charts for estimated 1-rep max, volume per muscle and PRs, plus a weekly recap" from the world-class list ("and do 2 3 4 5 6").
- `progress.mjs` (new, pure, no DOM): Epley estimate for 1 to 12 reps (`estMax`), `history` (per-lift points plus records: "max" = higher estimated max, "reps" = more weight at a rep count done before; a lift's first log is its start, never a record), `sessionRecords(session, earlier)`, `liftChoices`/`liftSeries`, `weeklyMuscleSets` (Monday weeks, hard working sets per muscle group, warm-ups, ramp-ups, mobility, cardio and unfinished sets left out), `weeklyRecap` ("last" week vs the week before, or "this" week so far vs the same days last week; one record per lift), `recentRecords`. Old saves with missing dates, sets or exercises are skipped, never thrown on.
- `views-progress.mjs` (new): Progress page cards Weekly Recap (This week / Last week switch, four tiles with change chips, plain-language lines, records), Estimated 1-Rep Max (lift picker, line chart that doesn't start at zero, records ringed), Weekly Sets per Muscle (muscle picker, 8 weekly bars, the usual MEV to MAV range as a band, the current week hollow), Recent Records (last 90 days). Session Complete names each record (`summaryRecords`, medal badge stamp) instead of only counting PRs.
- `charts.mjs`: `niceRange`, `lineChart` options `fromZero` and point `mark`, line colour now the accent token, new `weekBars`. `celebrate.mjs`: "record" tone and a gold confetti palette; `joy.mjs` plays them on Session Complete when records were set (still under 2.4 s). `views-train.mjs` computes `res.records` in `finishSession` before the session is saved. CSS block "Visible progress ... (7.57.0)" at the end of style.css; css hash updated in index.html and sw.js; both new modules in sw.js and build-web FILES.
- Tests: `tests/progress.test.mjs` (11). 626 pass. Not checked: a real phone and a real Mac, and the browser e2e suite (no Chromium in the container); cards were rendered in Node with sample, empty and broken saves.
- Next pathways: weekly recap as a Monday notification or Home card; per-lift rep-range records table; body-weight lifts (no load) charted by reps; cardio distance trends once cardio logs distance; letting the player pick which lift shows first.

## 2026-12-18: Forge look, the app's own icons, Appearance setting (7.56.0)
- Daniel: looks generic, no emoji, "All graphics should be custom made". Two directions were mocked (/mnt/project-files/design-preview/mock in the channel, preview artifact); he picked Forge. Full reference: `Docs/DESIGN_SYSTEM.md`.
- New files: `icons.mjs` (icon set, `icon`, `drawIcon`, `stripEmoji`, `iconizeHtml`, `LEGACY`), `theme.mjs` (Appearance), six woff2 fonts and `fonts-OFL.txt`, all in build-web FILES and sw.js. `style.css` token block replaced (dark and light) plus a Forge layer near the end.
- `app.mjs` full renders go through `iconizeHtml`; `note()` strips emoji. Data modules still hold emoji (mapped to icons); `program-generator.mjs` untouched so no MODEL_VERSION bump.
- Not checked: a real phone and a real Mac (screenshots were from a headless browser at 390 and 1280 wide, both themes); browser e2e suite not run here (two e2e steps updated for the removed emoji box and icon labels).

## 2026-12-17: Google profile picture when signed in (7.55.0)
- Daniel asked to show the Google user's profile picture when logged in. The website's Google sign-in (website repo, functions/api/auth) already stores `claims.picture` in `users.avatar_url` (only backfilled when empty, never refreshed). `Server/functions/api/endgame/[[path]].js` `accountPicture()` reads it for `GET me` only (separate try/catch query, so a missing column means "no picture", never a failed sign-in) and passes it on only if it matches `GOOGLE_PICTURE` (https, *.googleusercontent.com).
- Web: `local-game.mjs` `googlePictureFor(store, p, user)` (player linked via `store.membershipLinks`, `p.useGooglePic !== false`). `app.mjs` `badge()` overlays `<img class="badge-img gpic" referrerpolicy="no-referrer">` on the player's own picture; a capture `error` listener removes a failed one and remembers it in `ui.failedPictures`. Edit player has a "Use my Google picture" toggle (only the boolean is saved). launch-guard ignores IMG errors.
- Not tested: a real Google sign-in and real picture load in a browser (needs a person); browser e2e suite not run here. Friends never see the Google picture (it isn't sent to social). Possible follow-up in the website repo: refresh `avatar_url` on each Google sign-in so a changed picture updates.

## 2026-12-17: Bigger streak icon and edge-to-edge logo on a Mac (7.54.0)
- Daniel: streak icon still tiny; dragon should fill the sidebar column's width. app.mjs sidebar now uses `<img class="side-logo">` (not dragon()) and wraps the footer emoji in `.sf-ic`. New last desktop block in style.css crops the logo with object-fit cover to the dragon (aspect 390/508), cancels sidebar padding, shrinks via `min(260px, max(110px, 100vh - 640px))`, and enlarges the streak, timer, arrow and chip icons. Phones unchanged.
- Remaining small emoji on wide screens are inside small running text (achievement rewards, level lines); enlarge those only if he asks. tests/mac-streak-logo.test.mjs.

## 2026-12-17: Bigger text, buttons and logo on a Mac (7.53.0)
- Daniel: buttons still too small on a Mac, text one size bigger, logo to fill the sidebar. Desktop base text 15 to 16 px; new desktop-only block at the very end of style.css ("Mac / wide screen text, buttons and logo (7.53.0)") raises every button under ~32 px to 32-42 px; sidebar logo is dragon(180) in app.mjs, stacked above the name and capped to the sidebar width and window height. Phones unchanged.
- The block is last on purpose: earlier compact desktop rules (lines ~490-690) shrink controls, so new size rules for wide screens go in it. tests/mac-text-buttons-logo.test.mjs checks it. To re-measure, probe every clickable under 36 px tall at 1440 x 900.

## 2026-12-17: rest days write out the walk's target (7.52.0)
- Daniel: the rest-day walk's 20 minutes only showed after Start Walk. `rest-day.mjs` (new, pure): `REST_WALK` (Easy Walk, 20 min), `restWalkSession()` (what Start opens, type still "Steps Walk"), `restDayTarget()` / `restDayWhy` / `restWalkButton()`. `views-train.mjs` rest-day card and `startSteps` use it. Target is minutes because nothing programs a rest day beyond this fixed walk and the app tracks no calories or steps. `tests/rest-day.test.mjs`.
- Open: if a calorie-burn goal is wanted later, it needs a burn source first (a wearable connection); a real-phone look at the card wording.

## 2026-12-17: check-ins decide when hurt moves come back, hold by goal level, no "It's better" (7.51.0)
- Daniel asked why microcycle 2 had no chest and two shoulder sessions: not a bug. His logged elbow (8/10) and neck (9/10) pain held every press and overhead press out, so the shoulder slots filled with lateral raises. He then asked for check-ins to count before the next microcycle, no "It's better" button, and a hold length by goal.
- `pain-hold.mjs` (new, pure): `HOLD_DAYS` beginner 28 / intermediate 21 / advanced 14 / competitor 7 (`holdDaysFor`), `checkinReadings` + `checkinEvents` (sharp 7, mild 4, joints-sore-before 3; a day's copied "before" answers count once), `cycleStartSec` (rolling lap start, at most one cycle back; weekly Monday), `holdInputs` (early release: last report ≥ `earliestReleaseDays` = max(4, hold/2) before the cycle start and ≥ 2 clean check-ins after it), `injuriesToRelease` (ticked injury off after a full hold of clean check-ins).
- `pain-rules.mjs` `restrictionFor` / `restrictionsByKey` / `stopAreas` take `{ holdDays }` (default 28, server copy identical, server never passes it). `program-model.mjs` `painAvoidKeys(pain, now, { holdDays, extra, boundarySec })` holds whatever was held at the cycle start; `holdAvoidKeys(t)`; `releaseInjuries` in `ensureProgram`. `views-train.mjs` `finishWorkoutNow` refreshes so check-in pain counts at once. `local-game.mjs` `painRestrictions` and `views-programming.mjs` use the hold. `pain-plan.mjs` takes `holdDays` and `checkins`.
- Removed `injury-care.mjs` and the "Is your elbow better?" card (`views-pain.mjs`, Workouts, Program); `sw.js` and `scripts/build-web.mjs` list `pain-hold.mjs` instead. `tests/pain-hold.test.mjs`; the e2e test now checks no injury card or button shows.
- Open: `t.injurySince` is still per device; a player with check-ins off keeps a ticked injury until they un-tick it; browser suite not run (no Chromium in the container).

## 2026-12-17: cardio on Home shows time or distance, not pounds (7.50.0)
- Daniel: Home shouldn't show pounds next to cardio sessions, maybe distance. `tools.mjs` `sessionHeadline(s, unit)` picks the right-hand number of Home's Recent Workouts rows and the Session Complete sheet's first stat: cardio session (cardio done and nothing lifted, or cardio ≥ 60 % of `duration`) → distance if sets carry `distanceM`, else cardio minutes (logged `durationSecs`, else the block's planned `minutes`); nothing lifted → session length; otherwise pounds/kg as before. `tests/session-headline.test.mjs`.
- Open: cardio sets have no distance field in the workout screen, so distance never shows yet. Adding a distance box to cardio sets (miles for lb users, km for kg) would make it show. Other lists (History sheet, player profile) don't show pounds per session, so they were left alone. Browser suite not run (no Chromium in the container).

## 2026-12-17: Bigger icons on a Mac (7.49.0)
- Daniel found the icons still small on a Mac after 7.46.0. A new desktop-only block at the end of the 7.46.0 workout block in style.css ("Icons on a Mac / wide screen (7.49.0)") enlarges the sidebar emoji, the exercise "?", the exercise "⋯", the fold arrow, the delete-set "×" and the More button's "⋯". Phones unchanged.
- If more icons read small, add them to that block; tests/mac-icons.test.mjs checks sizes.

## 2026-12-17: launch guard, never stuck on "Loading…" (7.48.0)

- Daniel said the app was "not loading" on his Mac at 7:12 PM Dec 16 (PT), while 7.46.0 was live and 7.47.0 was deploying. From the cloud test browser both versions loaded for a new player; his saved data wasn't available to test, so the root cause is still unknown.
- `launch-guard.mjs` (no imports, script tag before `app.mjs`): until `window.__egfReady` is set, an error (including a module that fails to load) shows the "didn't start" screen after 1.5 s, and a slow start shows it after 15 s. Buttons: Load the newest version (`loadNewest`: delete `endgame-local-*` caches, unregister the service worker, reload with `?fresh=`), Try again. `app.mjs`: `paint` sets `__egfReady` once a non-start stage is drawn; `doRender` reports a paint error before that via `__egfLaunchProblem`; `afterLaunch` catches; the account-restore part of `doCheckAuth` is in a try/catch and opens with local data. Open: a real-browser look at the guard screen (no Playwright browser in the build container); find the real cause from the error text if Daniel sees the screen.

## 2026-12-17: Workouts can go on to the next microcycle (7.47.0)

- `rolling.mjs` (bottom): `cycleDays` (on + off, or 7 × weeks), `cyclesAhead` (to the end of one mesocycle, 4..12), `defaultCycle` (1 after the last day of a rolling cycle), `cycleStartMs` / `cycleDayMs` (dates of a future cycle; a missed day pushes it later), `stepDay` (◀ ▶ cross cycles), `cycleLabel`. `views-train.mjs` `workoutsView`: `ui.browseCycle` (0 = this one), `.wk-cycle-nav` bar above the pills, `plansFor(t, w, at)` plans a future day for its own mesocycle week, `startable()` hides Start/Skip/ticks on look-ahead pages except the next workout; `finishSession` and `skipConfirm` reset `ui.browseCycle`. CSS block "Workouts: microcycle bar (7.47.0)". `tests/workouts-microcycles.test.mjs`. Open: real-browser / real-phone look; looking back at past microcycles (with what was actually logged) is not built; Start on a look-ahead day (train ahead) is not offered.

## 2026-12-17: Mac workout menu and column width (7.46.0)

- `views-train.mjs` `activeWorkout`: the header ⋯ is now `<details class="menu wk-menu">` with a hidden-on-phones "More" label. `style.css` block "Active workout on a Mac / wide screen (7.46.0)" (after the 1240 px media query): framed summary at every width; at 900×560+ `.page.workout` max 960 px and `.workout:not(.condensed) .sets` max 720 px. Test: `tests/mac-workout-layout.test.mjs`.
- Skip This Workout (7.44.0) is on the Workouts card, not in this menu; if Daniel wants Skip in the workout ⋯ too, add it to the `wk-menu` list.

## 2026-12-17: Workouts shows one "Day X" header per day (7.45.0)

- `views-train.mjs` `workoutsView` browses days, not sessions: `schedulePages` = `rolling.mjs` `dayGroups`. One pill and one card header per day; each session is a block (exercises + its own Start, `startPage` with the schedule index) inside the day card. "Today's Extra Sessions" card removed. `ui.browseIdx` is a page (day) index; `finishSession` maps `nextWorkout().index` with `groupIndexOf`. CSS `.wk-session`, `.wk-sessions.multi` (side by side at 900px+ in condensed). `tests/workouts-day-groups.test.mjs`. Skip a Workout's Skip button and Skipped tag sit under / beside the day header. Open: real-browser and real-phone look.

## 2026-12-17: skip a workout, with a reason that reshapes the program (7.44.0, live on batesai.org since Dec 17, commit bc1a044)

- `skip-reasons.mjs` (rules), `skip-workout.mjs` (applies them), `views-skip.mjs` (reason sheet and dragon pop-up). `program-model.mjs` `volumeFactor` in `buildFromAnswers` and `refreshSkipVolume` in `ensureProgram`; `views-train.mjs` button, tag, `rollSkip` and `t.skipTrim` in `startScheduled`; `calendar.mjs`; `account-sync.mjs` syncs `workoutSkips` and `rollSkips`. See `Docs/SKIP_WORKOUT.md`. Not seen in a real browser yet: no Playwright in the build container.

## 2026-12-17: Close and Finish can end a workout (7.43.0)

- `workout-exit.mjs` (`exitChoices`, `endWithoutSaving`) and the `endWorkout` sheet in `views-train.mjs`: Close, Finish with nothing logged and the banner End button all ask "End this workout?" (save / end without saving / keep it for later). Before, Close and Finish only set `ui.workoutClosed`, so a workout with nothing logged could only be ended with ⋯ → Discard Workout. `tests/workout-exit.test.mjs`. Open: a real-phone check.

## 2026-12-17: one-set cooldown mobility (7.42.0)

- `smart-planner.mjs`: `drills(..., coreFirst, cooldown)` and `oneSet()`. Mobility drills that close a strength, mixed (not the flexibility "Strength + Mobility" block), zone 2, intervals or gentle intervals day, and the goal mobility block added to lifting days in `program-generator.mjs`, are one set ("1x10", "1x45s"). Mobility and recovery days keep the pool's 2 sets. Minutes per drill unchanged (2.5). `MODEL_VERSION` 11. `tests/cooldown-one-set.test.mjs`. Open: balance and core drills in cooldowns still use their pool schemes; ask Daniel if he wants those trimmed too.
## 2026-12-17: check-in asked once a day (7.41.0)

- The before-workout "Quick check-in" opens only for the day's first workout; later workouts that day reuse its answers (or stay quiet if it was skipped). `checkins.mjs` `dayCheckin` / `rememberDay`, `Docs/CHECKINS.md`.
- Not run: the browser suite (no Chromium in the container) and a real-phone check.

## 2026-12-16: phone-sized update prompt (7.40.0)

- `update-bar.mjs`: `updateBusy` (workout in progress or running Tabata), `showUpdateBar` (ready, not dismissed, not busy), `updateBarHtml` ("Update" on phones, "Reload" on the sidebar layout, "Not now"). `.updatebar` is `position: fixed` (it was a flex child of `.shell`, so it became a column): above the tab bar on phones, top right on big screens. The service worker's `controllerchange` no longer reloads during a workout; it sets `ui.updateReady` instead. `tests/update-bar.test.mjs`. Open: check on a real phone and as an installed home-screen app.
## 2026-12-16: time-left colours; EMOM minute ticks (7.39.0)

- `timeLeftLevel` (`tabata-timer.mjs`, shared): `final` ≤ 10 s on the clock, `low` ≤ half the part (max 60 s), else `plenty`. `readout().left` in `work-timer.mjs` (EMOM per minute, cap for time-capped stopwatches, `open` for plain stopwatches) and `tabata-timer.mjs` (WORK only); `data-left` on `.workbar` / `.tabata`, colours in `style.css`. EMOM: `cuesBetween` ticks 3-2-1 (`tick`) before every minute; `CUES.minute` is two notes. Tests in `work-timer.test.mjs`, `tabata-timer.test.mjs`. Music: `sound.mjs` now mixes by default (`type = "ambient"`, no silent clip) because WebKit deactivates the session without `NotifyOthersOnDeactivation`, so paused music can never be resumed by a page (`Docs/AUTO_FINISH.md` item 5); `settings.beepOnSilent` keeps the old hold-and-release way. Open: real-phone check of the colours in sunlight, of beeps over music, and of the silent switch; the rest timer between sets is not coloured (Daniel asked about timed workouts).

## 2026-12-16: an update never sends a rolling program back to Day 1 (7.38.0)

- `rolling.mjs`: `baseLabel`, `sameWorkout` (name without the trailing note in brackets), `stampDays` (writes `rollDay` on older sessions), `dayOfSession` falls back to `dayIndex` only when the first word matches, `rollingState.cycleDone`. Called from `installProgram` / `ensureProgram`. `views-train.mjs` "Next cycle · <weekday>" on the next cycle's Day 1; `auto-finish.mjs` `nextWorkout().opensAt`; `views-programming.mjs` main days tick from `lapDone`; `account-sync.mjs` syncs `dayIndex` / `rollDay`. `tests/progress-survives-updates.test.mjs`. Daniel's account data was complete; nothing written to D1. Open: real-phone check; a sync of `rollSkips` to the account.

## 2026-12-16: every programmed move can be swapped (7.37.0)

- `move-swap.mjs`: `moveOptions` (circuit-friendly families, same job first, gear from `PM.ownedGear`, injury flags), `swapMove` (same reps, block name rebuilt, `swappedMoves` kept), `searchNames`. Workout screen: "⇄ Swap a move" on EMOM / AMRAP / Tabata / chipper cards; Find Substitute on every exercise card (warm-ups too) with "Or pick any exercise" library search. This workout only. `tests/move-swap.test.mjs`. Open: a program-level swap for circuit moves; let the player change the rep count when swapping; not clicked through in a browser before release.

## 2026-12-16: head pain; no "when" question (7.36.0)

- `Head` in `PAIN_AREAS` (web + server copies) and `INJURY_AREAS`; `injuryFlags` Head rule (`HEAD_LIFTS`, `HEAD_WORDS`); `restrictionFor` ignores Head events; `pain-skip.mjs` handles Head; pain-plan tips/red flags; timing optional (default `during`). `tests/head-pain.test.mjs`. Open: the effect on a real migraine sufferer's training needs Daniel's feedback; migraine-specific check-ins (aura, triggers) not built.

## 2026-12-16: pain exclusions lift by themselves; injury check-in (7.35.0)

- `program-model.mjs`: `refreshPainExpiry`, `trackInjuries`, `clearInjury`; `injury-care.mjs` (`dueAreas`, `stillHurts`, `itsBetter`); `views-pain.mjs` `injuryCheckCards` on Workouts and Program. `tests/injury-care.test.mjs`. Open: the dates are per device (not synced); a "remind me in a week" answer; real-phone check.

## 2026-12-16: beeps give the music back (7.34.0)

- `sound.mjs`: `lease` / `release` hold the audio session only while tones play (`SESSION_TAIL_MS` 600, `SESSION_LEAD_S` 0.12), `endSession` on `pagehide`, the silent clip only while a beep plays. `tests/sound-session.test.mjs`. Open: real-phone check (silent switch still works? music resumes?); try `"transient-solo"`; a "keep music playing" setting.

## 2026-12-16: elbow injury drives the programming (7.33.0)

- `injuryFlags` (`program-generator.mjs`) now adds `Elbow` to every elbow-loading move (catalog by `joints.mjs` stress ≥ 0.75, others by words); `smart-planner.mjs` `flagsOf` reads `ctx.flagsFor`. `MODEL_VERSION` 10. `tests/elbow-programming.test.mjs`. Daniel's saved answers list no injury: Elbow has to be ticked under Injuries (or stop-level Elbow pain logged) for it to apply.
- Open: a one-line banner when an injury (not a goal lift) removes most of an upper-body day; Elbow is judged by one stress threshold, a physio-style review of it is welcome; real-phone check.

## 2026-12-15: auto-finish and timer sound (7.32.0)

- `auto-finish.mjs`: all exercises done or skipped → a 4-second bar (Not yet / Finish now) then `finishWorkout`; summary congratulates and names the next workout; `ui.browseIdx` is set to it. `sound.mjs`: `soundOn` (default on), iPhone playback session, `warnIfMuted`. `Docs/AUTO_FINISH.md`.
- Open: real-phone sound check with the silent switch on; an auto-finish off switch in Settings.

## 2026-12-15: workout polish (7.31.0)

- `ramp.mjs` (ramp-up sets with weights above their lift), `setup.mjs` (box height, assisted minus weight, notes; `t.setupMemory`), `pain-skip.mjs` (pain from an exercise swaps/skips later joint-loading exercises), `charts.mjs` + `calendar.mjs` (axes; done / partly / missed days with a legend), no ✓ box anywhere (effort boxes everywhere, RIR big), every set pops and sounds, Skip in menus, Awards → Achievements. `MODEL_VERSION` 9. Details: `Docs/WORKOUT_POLISH.md`.
- Open: real-phone check; rate a timer-finished set without undoing; sync `assistLb` / `setupMemory` to the account; EMOM/AMRAP rounds keep their own flow.

## 2026-12-15: effort boxes and feedback that changes the next workout (7.30.0)

- `effort.mjs` + `views-train.mjs`: effort boxes (RPE 5-10) finish a lifting set; stored as `rir = 10 − RPE`. `checkins.mjs` `nextAdvice`: the after-workout "easier / harder / brutal" answers trim or nudge the next programmed workout once. `Docs/EFFORT_BOXES.md` (with the feedback audit).
- Open: after-workout sharp pain → one-tap pain-plan entry; after-workout energy unused; real-phone check of the boxes.

## 2026-12-15: the cycle remembers where you are; missed days; each side; equipment on a phone (7.29.0)

- `rolling.mjs`: days-on / days-off programs follow what was done (next day = the day after the last done or skipped), lap-based done marks, missed-day card + Skip, `rollDay` saved on sessions. `installProgram` keeps `rollingStartDay`. `away.mjs`: empty weeks do not count toward the mesocycle, lighter first workout after 8+ days. `Docs/ROLLING_SCHEDULE.md`.
- `sides.mjs`: "each side/leg/arm" everywhere a one-sided move shows a count (display only, `MODEL_VERSION` stays 8).
- Phone: dragon on the Home tab; one-tap equipment setups + "Training with … Change" on Workouts.
- Open: RPE boxes replacing the ✓ DONE button (design: tap an RPE chip to log the set and finish it); the feedback audit (post-workout "next time harder/easier" and effort answers should change the next sessions); swap two days of the cycle; "just for today" equipment; real-phone check.

## 2026-12-14: exercise timers and purposeful cardio (7.28.0)

- `work-timer.mjs` + `views-work.mjs`: ▶ Start and a sticky bar for timed holds, cardio, intervals, AMRAP and EMOM; sets tick themselves; saved with the workout. `Docs/WORK_TIMER.md`.
- `cardio-modality.mjs`: every cardio block names one activity with a reason (goal, equipment, injuries, the week around it). `MODEL_VERSION` 8. `Docs/CARDIO_CHOICE.md`.
- Open: real-phone sound/screen-lock check; a "prefer the bike" preference that shows as an override; chaining a hold's sets automatically.

## 2026-12-14: results can never be blocked by a celebration (7.27.1)

- `joy.mjs`: every effect goes through `safely`; sound and buzz fail on their own; `countUp` has a back-up timer. `style.css`: `joyIn` and `joyPop` no longer start from opacity 0. Details in `Docs/CELEBRATIONS.md` ("Never in the way of a result").
- Open: the "How did that go?" sheet's ✕ returns to the open workout without saving; consider saying so on the button. Real-phone check.

## 2026-12-14: joyful, fast XP rewards (7.27.0)

- New `celebrate.mjs` (pure rules: tiers, notes, sparkle and confetti plans, count-up) and `joy.mjs` (draws it in a tap-proof `#joy` layer and runs after every render). Full write-up: `Docs/CELEBRATIONS.md`.
- `views-train.mjs`: `toggleSet` calls `JOY.cheerSet`; the header XP is `#xpChip .xpnum`; the summary tiles are `joy-in` with `#sumXP`. `app.mjs`: level-up text, `claimQuest`, the "Celebration sounds" switch (`settings.joySound`, on unless false).
- Open: real-phone check of smoothness, volume and buzz; a "last workout's XP" sparkline; per-goal celebration themes.

## 2026-12-14: Tabata timer and reps as a total (7.26.0)

- New `tabata-timer.mjs` (pure clock, beeps, reps rules), `views-tabata.mjs` (card, clock loop, logging) and `sound.mjs` (shared audio). Full write-up: `Docs/TABATA_TIMER.md`.
- `views-train.mjs`: `metconCard` hands Tabata to `tabataCard`; `ui.afterTabata` starts the break after it. The per-round reps rows are gone for Tabata only (EMOM and chipper keep theirs).
- Open: real-phone sound check; "last time" total on the card; other patterns (30/15, 40/20); reuse the clock for EMOM and intervals.

## 2026-12-14: bodyweight rows no longer start with a barbell weight (7.25.1)

- `program-model.mjs`: `estimateLoad` skips every catalog exercise with no weight-holding gear (`WEIGHT_GEAR`), name rules cover suspension, ring, TRX, inverted, Australian and body rows, and `isBodyweightMove` gives those moves their own coach note.
- `plan-text.mjs`: `inferTracking` matches "ups" plurals and puts `STRAP_PHRASES` ahead of the library entry. `normalizeName` was left alone because saved history is keyed on it.
- Open: band-only exercises ("Band Curls") are still tracked as weighted, so the next-session hint can still offer to add pounds to them; walking lunges are tracked as bodyweight whatever the player holds.

## 2026-12-13: built-in pain plan, faster set logging (7.25.0)

- `pain-plan.mjs` + `views-pain.mjs`: the Pain plan sheet replaces every injury email/coach referral (chip, Log pain sheet, Program notes, Settings guide). `coachFlags` flags now carry `lift` (and `areas`). See `Docs/PAIN_LOG.md`.
- `views-train.mjs`: the last set ticked folds the exercise (`e.closed`, not for AMRAP); `completeEx` and its button are gone; `setWeight` carries a new weight to the later unticked sets of the exercise; `setRir` ticks the set; `exEffort` ticks a cardio/interval block.
- Open: Community player reports still use an email draft (not injury related); a one-tap "add this area to my injuries" from the plan; real-phone check.

## 2026-12-13: the ✓ box is obvious (7.24.1)

- Faint ✓, DONE label, ringed next box, first-five-workouts hint (`settings.hintCheck`), and `RT.noteFor` pop-ups when a tick starts no timer. See `Docs/REST_TIMERS.md`. Open: real-phone check of the ring and hint.

## 2026-12-13: rest timers (7.24.0)

- `rest-timer.mjs` decides set rest, exercise break and superset hand-off (`afterSet`); `views-train.mjs` draws the bar, plays two different alerts and has the ⋯ "Rest timer" field (`restOverride`). New setting `exerciseRestSeconds`. `body { overflow-x: clip }` fixes sticky elements. Details: `Docs/REST_TIMERS.md`. `MODEL_VERSION` unchanged.
- Open: real-phone sound/vibration check; locked-screen alerts need notifications; remember per-exercise choice across workouts.

## 2026-12-13: quick check-ins before and after workouts (7.23.0)

- `checkins.mjs` (logic) + `views-checkin.mjs` (sheets). `startScheduled` opens `preCheck`; `finishWorkout` opens `postCheck` then `finishWorkoutNow`. `session.checkin = {pre, post}` syncs via `sessionsMeta.checkin`. Low readiness trims open lift loads 5/10% and adds RIR. Program notes, Progress card, summary block; Settings switch `checkins`. Full detail: `Docs/CHECKINS.md`.
- Not wired into program generation yet (so no `MODEL_VERSION` bump). Open: feed repeated too-hard/too-easy into the next mesocycle; real-phone check.

## 2026-12-13: goal overrides preferences, safety banner, CrossFit built out (7.22.0)

- `generateProgram` (wrapper) → `generateCore`: raises `daysPerWeek` to `plan.idealDays` and records `program.overrides`; `program.requested` keeps the player's own days for `installProgram`. `goalLimits` → `program.limits` (injury / pain / equipment). Banners: `goalBanners` in views-programming.mjs; actions `goalStepDown`, `goalChange` in views-goals.mjs.
- CrossFit pieces: `olympicBlock` (power items named "Clean and Jerk"/"Power Snatch", `olympic: true`), `goalMetcons`, `GY.goalSkillTargets`. They are not in `SP.CATALOG` (no volume credit, no Swift-parity churn).
- Open: Olympic lifts have no loading/progression tracking beyond the generic power item; muscle-up and HSPU progressions stop at the first ladder step per skill.

## 2026-12-13: goal drives the workout, limits stay walls (7.21.0)

- `goal-plan.mjs` (`goalPlan`, `mixFor`, `cardioMinutesOf`) reads the goal's benchmarks. `program-generator.mjs`: `goalConfig` → `featured`/`cardioShare` into the planner config, `target = mixFor(...)`, heavy strength days for cardio-led goals, one long zone 2 day (`day.longCardio`), `goalGaps` lines ("Goal: ...") in the audit. `smart-planner.mjs`: `ranked` puts featured lifts first (after gear, injury, pain, joint-week filters), `candidates` allows 1 lift day on a 4-day cardio-led week.
- Open: running volume from a race target is only as good as `marathonWeeklyMinutes`; featured lifts are limited to what `SP.CATALOG` holds (no Clean and Jerk or Snatch yet).

## 2026-12-13: goal decides the program (7.20.0)

- `normalizeAnswers` sets `priorities` from the goal when one is set. Program page/dashboard wording is goal-first. Mac sidebar: Goals under Program (`SIDE_SUB`), barbell SVG for Equipment (`BARBELL`).

## 2026-12-12: injuries replace body movements (7.19.0)

- ROM questions removed from onboarding/builder/goal sheet (archived `Docs/archive/BODY_MOVEMENTS.md`); injuries are the last onboarding question. "Trade-offs" wording → "Where this program falls short". `keepMenuOnScreen` in app.mjs positions ⋯ menus.

## 2026-12-12: no launch splash (7.18.1)

- `ui.stage` starts at "start" (plain "Loading…"), `afterLaunch()` runs at boot. No splash, no dragon during launch; the dragon remains on the sign-in screen only.

## 2026-12-12: confirm details, priorities retired (7.18.0)

- `answers.goalConfirmed` (goal id). Set by `GL.applyGoalSetup` (the Confirm button) and onboarding; cleared when a different goal is picked. `views-goal-setup.mjs` `needsConfirm`/`confirmCard`.
- "What matters most" ranking removed from Build Your Program; archived in `Docs/archive/WHAT_MATTERS_MOST.md`.
- Phone width: could not reproduce; CSS hardening only. Real-phone check needed.

## 2026-12-12: goal levels on the profile (7.17.0)

- `answers.goalLevels` = best level per goal (`GL.mergeGoalLevels`, applied in `normalizeAnswers`). Profile sheet lists them (`goalLevelsSection`); the player card has `gl` when the profile is public (`cardGoalLevels`), shown on the Rivals board (`cardGoalChips`). Tests 345 unit, 29 browser. No server change: the card is signed on the device.

## 2026-12-12: earn your level (7.16.0)

- Every goal starts at level 1. Meeting every benchmark of a level levels the player up with a celebration; the program steps up when the next mesocycle starts (`programLevel` holds the old level until then). One level per mesocycle.
- Replaces picking a level. Design and file map: `Docs/GOALS_TREE.md` ("Earn your level").
- Tests: `npm test` 342/342; browser suite 29/29 (new: the whole level-up story). Not tested: a real phone; a real signed-in sync of the new `programLevel` field (it is inside the existing goal object, so the saved shape only gains an optional key).
- Known limits: the program only reads the level as experience (exercise count, sets, volume, progression), not endurance minutes; a strong newcomer still starts at level 1 and climbs one level per mesocycle.

## 2026-12-12: the level builds the program; follow-up after a goal pick; splash fix (7.15.0)

- The goal's level now sets the experience the generator builds for (Beginner/Intermediate/Advanced/Competitor = 0/1/3/6 years). It replaces the "how long have you trained" answer whenever a goal is set. This is the "level change is automated" Daniel asked for. Limit: it shapes exercise count, sets, session length, volume and progression; it does not yet set endurance volume (running minutes) from the goal's weekly target.
- After picking a goal on the Goals page, a pre-filled follow-up sheet opens (age, weight, height, the goal's lifts and skills, stiff joints). Reopen it with "Review my details".
- Milestone lines now differ ("N more to go, closest first: …").
- Dragon flashing fixed: the launch splash was rebuilt by each background call on signed-in phones; now it is built once.
- Tests: `npm test` 339/339 plus the new ones; browser suite run by hand against `build/web`. Not tested: a real phone (the flashing was reproduced and fixed in a phone-sized emulation with a simulated signed-in account); automatic level-up when every benchmark is met (not built; asked Daniel).

## 2026-12-12: goal first (7.14.0)

- Onboarding now starts with the goal tree and replaces the old goals, experience and priorities questions. After the goal it asks for age/height/weight, then only the strength numbers and skills that goal measures, then equipment, schedule/injuries and stiff joints. Skipping the goal is allowed.
- Dashboard shows "Pick your goal" until one is chosen, then "Finish setting up" if the goal still needs lifts or skills. Same card on the Goals page.
- Why: Daniel said goals should take priority over preferences. Design and file map: `Docs/GOALS_TREE.md` ("Goal first").
- Tests: `npm test` 335/335. Browser suite (`tests/e2e/port.e2e.mjs`, run by hand against `build/web`) 26/26 after updating its onboarding and nav list. Looked at in desktop and iPhone-sized emulation: goal, level, race time, needs step, skip path, dashboard card. Not tested: a real phone, a real signed-in account (the stored shape is unchanged from 7.13.0).

## 2026-12-12: Goals are a tree with four levels (7.13.0)

- Goals tab: category → branch → goal → level (Beginner, Intermediate, Advanced, Competitor). 12 categories, 80 goals. How it works and how to add to it: `Docs/GOALS_TREE.md`.
- Pre-tree goals still load (mapped to a goal + level). Targets are the app's own rough numbers and have not been reviewed by a coach.
- Tests: `npm test` 328/328. Looked at in a desktop and an iPhone-sized emulated browser (walkthrough Running → Marathon → Intermediate → pick). Not tested: a real phone, a real signed-in sync of the new stored shape.

## 2026-12-11: quarantine pauses social actions; moderation digest (7.12.0)

- Quarantine now also refuses kudos on the account's workouts, new duels to or from it, and acceptance of pending duels. The refusals are generic, so other players can't see the flag.
- The account holder sees a notice on Community (`social/profile` `quarantined`). Other players never receive it.
- `npm run moderation:digest` reads aggregates from production D1 and writes decisions and suggested changes. It runs on demand, sends nothing, and never selects names or report text.
- Tests: `npm test` passes (see the PR). Not tested: a live two-account quarantine; the Community banner on a real phone.

## 2026-12-11: quarantine counts only reporters at least a week old (7.9.2)

- Three reports now quarantine an account only if each reporter's account is at least 7 days old (`MIN_REPORTER_AGE_DAYS`). Three brand-new sign-ins no longer hide anyone.
- The report sheet no longer says reports "go to the Endgame team"; they are saved, and review is by hand. Queries and open decisions: `Docs/MODERATION.md`.
- Closes Objective 10 in `Docs/WORLD_CLASS_GAPS.md`. Block, report, and the kudos/duel/report limits were already live; this release adds the sybil rule and makes the copy true.
- Tests: `npm test` 294/294. `npm run build:web` passes (8 migrations, 49 assets). Not tested: a real two-account report flow on the live site.

## 2026-12-10: box note shows the prescribed reps (7.9.1)

- The box note said the planned minimum (6) while the rows used the back-squat progression's reps (8). Fixed: the note uses the rows' reps.
- Found while checking the live bundle with the app's exercise shape (`makeExercise` + `baseName`). The repro scripts that read `dayPlan` items directly were not testing the app's rep path; the box test now builds the app shape.

## 2026-12-10: box squats from back-squat equivalence; accessories keep their rep range (7.9.0)

- Box squat load = back-squat prescription × 0.9, shown as "as hard as X lb back squat". Logged box squats count as back squats / 0.9. Assumption: 0.9 (`BOX_FACTOR`).
- Waves/block schemes only for heavy catalog lifts; accessories on a strength goal use their planned range (was: 2-rep block sets on accessories).
- Myo-reps (e.g. 15/5) are by design, not a bug.
- Tests: `npm test` 293/293. `npm run build:web` passes.
- Not changed: programs store no loads, so no MODEL_VERSION bump is needed; the new numbers appear on next prescription.
- Correction: the service worker fetches network-first (`no-store`), so a stale cache is not the reason for "not seeing it live". The cause is still open: the live site serves 7.8.1 (verified), so check the browser's app version against it.

## 2026-12-10: bodyweight skill drills never get a load (7.8.1)

- Symptom: the program showed "Box Pistol Squats" at 8 reps and 135 lb. Cause: the skill drill's "5 each leg" was not read (default 8 reps), and the name matched the squat rule (85% of squat estimate). The same bug loaded "Incline Push-ups" at 130 lb and "Nordic Curl Negatives" at 30 lb.
- Fixed in `program-model.mjs` (bodyweight rules first, catalog guard, skill names skipped), `gymnastics.mjs` (count + qualifier), `core.mjs` (bodyweight tracking). `MODEL_VERSION` 6 rebuilds saved programs on load.
- Tests: `npm test` 287/287. `npm run build:web` passes.
- Not done yet: box squats are not yet programmed as "as hard as X lb back squat" (next release), and rep schemes still ignore the planned rep range in some blocks (e.g. leg extensions showing 5-rep sets).

## 2026-12-10: week-to-week regulation from reps, sets and pain (7.8.0)

- Each lift's next prescription is adjusted from its last session in the last 14 days (`micro-cycle.mjs`): clean week → +1 set and a load step; missed set or pain → one set fewer; reps under range → load held. SmartCoach still picks the base load. Rules and limits: `Docs/MICRO_CYCLE.md`.
- Sessions store `plannedSets` and the rep range. Cross-device copies may lack them (fallbacks documented).
- Tests: `npm test` 281/281 at the time of writing. `npm run build:web` passes (8 migrations, 49 assets).

## 2026-12-10: per-exercise pain log (7.7.0)

- Players log pain on an exercise (area, severity 1–10, timing, note). Entries sync to `ef_pain_events` (migration 0008) through `/api/endgame/pain`. Restriction levels (clear / watch / stop) and the review flag come from `pain-rules.mjs`, identical on web and server.
- A stop-level lift is kept out of rebuilds and swap or substitute suggestions. Watch-level entries show a chip but do not change prescriptions yet. Details: `Docs/PAIN_LOG.md`.
- Tests: `npm test` 272/272 at the time of writing. `npm run build:web` passes (8 migrations, 48 assets).

## 2026-12-10: duel and social-achievement XP credited to the hero (7.6.0)

- `GET /api/endgame/social/xp` totals settled duels (win 150 / tie 75 / loss 25) and unlocked social achievements. The web app credits only the increase on sign-in (`creditSocialXp`), so devices converge and nothing pays twice.
- Tests: `Server/tests/social-xp.test.mjs`, `Web/local-app/tests/social-xp-credit.test.mjs`. `npm test` 258/258, `npm run build:web` ok. Browser e2e not run for this change.
- Not verified on a real phone or with two real accounts. Mid-session crediting is not done (sign-in only).

## 2026-12-04: releases need no Mac and no Cloudflare login

- Merging to `main` releases. Cloudflare Pages project `endgame-fitness-app` builds this repository,
  runs the tests and publishes app and API; branches get previews with a separate database.
- A proxy Worker (`Server/proxy/`) routes batesai.org to it. The old standalone Worker is archived in
  `_archive/standalone-worker-2026-12-04/`.
- The API applies additive `ef_*` migrations itself.
- Added `GET /api/endgame/version`, `scripts/check-live.mjs`, and `npm run dev` (signed-in test players).
- Sections below describing `wrangler deploy` or copying files into the website are history.

## 2026-12-03: v7.5.0 LIVE — Cloud Workout Sync, Online Social Game, 188 Exercise Guides & Muse Handoff

- **Bidirectional Workout & Progress Sync**: Web sessions serialize to `/api/endgame/state` (`web:<pattern>:<name>` IDs validated identically on client and server `endgame-engine.mjs`), merge across devices via `clientRev`, `updatedAt`, and `deletedSessions` tombstones, and sync `social/profile` bodyweight/sex for normalized DOTS & relative volume boards.
- **Full Online Social-Game Web UI**: Live Friends & Group Feed + 5-emoji Kudos, Weekly Online Friend Duels (with 1-tap `⚔️ Duel` and Dashboard HUD), Online Weekly Quests & Social Achievements, In-Workout Co-op Boss HUD, and upgraded 1080×1080 Share Cards.
- **Curated Exercise Guides + 1-Tap 2+ Sessions/Day**: Ported 173 guides from `ExerciseGuide.swift` + 15 gymnastics/equipment guides into `exercise-guides.mjs`; added `?` guides and `Start` buttons directly on Program day cards and extra sessions; added `skipToDeload` + SmartCoach fatigue alert banner; fixed `sw.js` `/api/` bypass, synchronous `onAfterRender` QR painting, and `learning.mjs` same-pattern muscle overlap.
- **Muse Phone-App Handoff**: Added root `package.json`, portable `scripts/verify-all.sh`, and `HANDOFF_MUSE.md` so Muse can develop, test (`npm test` / `npm run verify`), open PRs, and deploy web/Worker updates completely from a phone app without the Mac online.
- **Verified**: Unit + Server 187/187 pass; Playwright E2E 26/26 pass (headless Chrome across 1280/390/360/932×430); `build/web` (45 public assets); `wrangler deploy --dry-run` pass; macOS Release `.app` build + `-ef.selftest` 304/304 pass and installed in `/Applications/Endgame Fitness.app`.

## 2026-11-30 (evening): PRs #27–#29 LIVE

- Workout Close (stays open, Resume banner); Finish never pops up. In-workout ⋯: Find Substitute, Swap in My Program; implement chips.
- Dashboard: no Quick Actions; "Community" card. Selected segments have a purple border.
- Equipment options: box heights, rope types, slam ball, bands (`WEIGHT_SETS`, string or number lists). Bodyweight skills (`gymnastics.mjs`): once saved, skill lifts are gated (`skill`, `skillOnly` in the catalog) and lifting days get a 4-min skill block (next progression).
- Achievements: reward = XP + title + badge emoji (`ACH_BADGE`, usable as profile picture). Tap any player (feed, leaderboard, friends, dashboard strip) for the full profile sheet (`playerProfile`). Profile picture: any emoji or a photo shrunk to 128 px JPEG under 50 KB (`shrinkAvatar`).
- Online (server) leaderboard rows are not clickable yet: the server only returns name + score. Unit 130/130, Playwright 23/23.

## 2026-11-30 (later): web 7.4 features, all LIVE (PRs #19–#26)

| Feature | Where | Notes |
|---|---|---|
| Transparent larger logo; SW force-refresh | app.mjs, sw.js | skipWaiting + reload on controllerchange |
| Equipment tab | views-programming.mjs `equipmentView`, program-generator `GEAR_ITEMS`/`WEIGHT_SETS` | 27 items in 4 groups; weights pre-ticked to the likely max, untick missing; loads snap to owned weights (`PM.snapToOwned`) |
| Find substitute | views-train `activeSwaps`, `PM.substituteOptions` | same pattern, owned gear, injury-safe, other equipment first; this workout only |
| Quests + Achievements tabs | views-game.mjs, lifetime-quests.mjs | 8 lifetime quests × 10 ranks (rank 10 ≈ 10 years); 50×rank XP; existing players seeded without back-pay |
| Dashboard | app.mjs `dashboardView` | no workout/warm-up/program; latest achievement + daily quests |
| Implement-first names + implement chips | `PM.displayName`, `implementsFor`, `setImplement` | program items keep catalog `name`; `implement` optional; dayPlan gives `name` (display), `baseName`, `implement` |
| Safety gear bar | safety-gear.mjs | per exercise, remembered per lift, coach notes; never relaxes injury filters |
| Preference learning | learning.mjs | added+skipped basically-same (pattern + main muscle) → swap; same substitute ×2 → swap; extra sets ×2 → +1 set (≤ +2, ≤ MRV); learned swaps re-applied on rebuild (`PM.applyLearned`) |

Checks: unit 127/127, Playwright 22/22 (`node tests/e2e/serve.mjs .`). Not done: Mac app parity for any of this; safety gear does not yet change exercise selection (only notes + memory); library-only added exercises (no catalog match) are not learned into the program.

## 2026-11-30: 7.3.0 merged (PR #17) and LIVE

Deployed to batesai.org/endgamefitness (Pages 984b17c9). Live `views-programming.mjs` has no prebuilt-program strings.
Playwright `port.e2e.mjs` 20/20 locally with `tests/e2e/serve.mjs`. With python `http.server` 3-4 tests fail at random
(ERR_CONNECTION_RESET on module loads), so don't use it. Run against production (`BASE=https://batesai.org/endgamefitness/`):
16/20, the failures were navigation/network timeouts, not app errors. `smoke.e2e.mjs` archived (obsolete).

## Web 7.3.0, Program side (merged PR #17, deployed 2026-11-30)

Daniel's decisions (2026-11-29) are implemented: the web app has ONE **Program** tab, the player's single program generated
from their answers plus its mesocycle, and **Build Your Program** (the questions → "Rebuild my program"). Everything else
that was on the old Programs page (16 prebuilt programs, Quick Program Builder, Combine Programs, Create Your Own Workout,
the old Mac wizard, the template/phase editor and "Reset to Classic 12-Week") is archived in
`_archive/prebuilt-programs-2026-11-29/` with a README. It is not imported, not copied into `build/web`, not in the
`sw.js` precache, and `tests/program-model.test.mjs` ("guard") fails if a prebuilt program name or the library/combiner
UI comes back in any shipped file, the precache list or `build/web`; the e2e checks the rendered Program tab too.

What the player gets now:
- Program tab (desktop sidebar "Program"; phones: More → Program). Mesocycle tab merged into it (old `mesocycle` links
  open Program). Answers summary, "What changed" after a rebuild, the mesocycle table (weekly sets per muscle for every
  week, RIR, volume %, deload highlighted, current calendar week marked, "Repeat this week"), this week's sessions with
  sets × reps, RIR and rest per lift, engine-approved Swap, and "Why this program" (one plain line per answer).
- Workouts: each day is prescribed for the current mesocycle week (sets ramp, deload halves them), with a target-RIR chip,
  per-lift rest (the rest timer uses it) and loads from SmartCoach.prescribe (history), else from the optional 5RMs, else a
  calibration note. Mid-workout swap (this workout only). Plate math only for barbell lifts.
- Dashboard: "Current Microcycle" and the Your Training phase card come from the real mesocycle; Build Your Program hero;
  "View Program". Settings: Program card → Build Your Program; "Reset All Programming" removed (nothing to reset).
- Onboarding: goals pre-order the ranking; one experience question (also sets training years); 5RMs optional; preferred
  weekdays; "your top 3 matter most"; drag-to-rank on pointer events (touch works, Playwright CDP touch test) + arrow keys
  on the handle + ▲▼ buttons.
- Generator quality (audit 2026-11-29): MEV floors for the #1 priority's groups (E1), exhaustive placement + upper/lower
  repair so hard same-region days are never back to back in the 12,096-program sweep (E2), injury-filtered drills and
  warm-ups (E3), major groups 2×/week with 3+ lifting days (E4), muscle/strength-first 4-day weeks lift 4 days, the #3
  priority always changes the week, Elbow handling, week rounding that makes the volume ramp real.
- Migration: on load (and after a BatesAI account restore or a backup import) any onboarded player on a library,
  combined, wizard, quick, custom, pre-v3 generated or missing program is rebuilt from their saved answers (or derived
  answers flagged for review); history, XP, records, streaks and everything else are untouched; the Program tab says
  "(was: 5x5 Strength)". v7 `catalog:<name>` movement ids stay valid via `legacy-movement-ids.mjs` (web + server copy,
  build-web checks they match). No D1 migration needed (no table references a chosen program).

Checks on 2026-11-29 (commit at the end of this round): `npm test` 112/112, server tests 34/34, `node scripts/build-web.mjs`
OK (36 assets, now starts from a clean `build/web`), Playwright `port.e2e.mjs` 20/20 (headless Chromium, static server,
mocked `/api/*`), screenshots read at 390 and 1280. Local full stack (`wrangler dev --local`, local D1 from
`Server/migrations` plus a minimal users/sessions table and a test session; production never touched): a v7 cloud state
with `catalog:Bench Press` sessions PUTs with 200 (frozen movement list works server-side), the port answers (with
preferred weekdays) PUT on top at revision 2, and a fresh-device restore from that state is onboarded, gets "My Program"
built from the saved answers and imports the v7 history (Node client against the Worker, not a browser run).
Not run: `smoke.e2e.mjs` (it drives the pre-port v7 UI and is obsolete).

Known limits (honest):
- 2-day or 30-45-min weeks can audit 84-89 (time is a hard limit); bodyweight-only cannot reach biceps MEV (no curl
  without a band); "Prefer not to say" changes only volume caps; weight/height do not change the program.
- The 5RM load seeds are fixed fractions per exercise (judgement, not Swift data); the first logged session replaces them.
- science.mjs cross-check: ≥ 90 for 94% of muscle/strength-first 3+ day, 60+ min programs; the rest 79-89 (whole-body
  MEV and rep-range undulation rubric). Documented in the test.
- Rebuilding resets swaps and restarts the mesocycle at week 1. Rolling (days on/off) schedules are not generated.

Next paths: merge to main and deploy (orchestrator); a first-session calibration flow for lifts without a 5RM; let the
next mesocycle bump starting volume from logged RIR; an in-app "skip to deload" when SmartCoach flags fatigue.

## History: web port 7.2.0 verification (2026-11-28; superseded by 7.3.0 above)

Branch `web-port-of-mac-2026-11-28`, nothing pushed or deployed. Adds the
priority-weighted program generator, program combiner, Gym Party QR via BatesAI
sign-in, the missing Mac screens and server-backed community when signed in.

Adversarial check of the generator (8 hand-checked programs: muscle/strength/
longevity/fat-loss/conditioning/mobility/sport first; ages 25, 45, 62; male and
female; Knee, Low back, Shoulder, Wrist; bodyweight; one combined program):
- No muscle exceeds its age/sex-adjusted MRV in the base week or in the peak
  mesocycle week (`dayForWeek` caps the ramp).
- No injury-flagged lift appears in any case (also swept 7 areas x 3 gear sets x
  ages 25/62 with sport first, which adds the power block).
- Every mesocycle ramps volume (0.9 to 1.0-1.2), lowers RIR (3 to 1-2, never
  below 2 at 55+), caps loading at 3 weeks at 55+, and ends in a deload (0.5x
  sets, RIR 4).
- Priorities show: strength-first gets 4-6 heavy reps; fat-loss/conditioning
  get finishers, zone 2 and VO2max days; longevity/mobility get balance and
  mobility blocks and joint-safe picks; sport gets a power block.
- Bug fixed: wrist injury + bodyweight produced 0 chest/triceps sets and 0:6
  push:pull (every push-up is wrist-flagged). It now adds neutral-wrist
  push-ups (fists or handles); audit 80 -> 94; new unit test.
- Known weaknesses kept: weekly floors come from blended Swift goal ranges, so
  even muscle-first programs can sit slightly under the literature MEV for
  shoulders, biceps, calves and core (audit flags it); quads hit once a week on
  some 3-day longevity/fat-loss weeks; two lower-body days can land back to
  back on 4-6 day weeks; drills (side plank) are not injury-filtered.

Checks: `npm test` 60/60, server tests 34/34, `build-web` OK (33 assets),
`wrangler deploy --dry-run` OK (35 files, 94.9 KiB, D1 + Assets bindings).
Playwright e2e last run 11/11 (commit a29c6e7), not re-run for this change.

Migrations vs `origin/main`: `0005_social.sql` is byte-identical to main's;
`0006_gym_party.sql` is new and creates only `ef_parties`, `ef_party_members`,
`ef_party_hits` (no name clashes). No SQL conflict. The branch does NOT merge
cleanly with `origin/main` (5 commits ahead, from PR #13): text conflicts in
CHANGELOG, STATUS, README, `Server/functions/api/endgame/[[path]].js`,
`Server/tests/auth.test.mjs`, `Server/tests/social.test.mjs`, `app.mjs`,
`style.css`, `sw.js`, `scripts/build-web.mjs`.

Next-step pathways:
1. Merge `origin/main` into this branch and resolve the 10 conflicts (keep
   main's social endpoints; keep this branch's web UI), then re-run all checks.
2. Apply `0006_gym_party.sql` to D1, deploy, stage `build/web`, then test Gym
   Party on two real phones and one real Google sign-in.
3. Upload web workouts to the server so online leaderboards and raids count
   web training.
4. Port the Swift placement cost search and `adjustVolume` swap rules to end
   back-to-back lower-body days; raise muscle-first floors to MEV.
5. Recalculate XP when a past workout is edited.

## Web port 7.1.0 (2026-11-28)

Branch `web-port-of-mac-2026-11-28`; nothing pushed or deployed. The web app
is now a port of the Mac app (source of truth: `App/Sources/EndgameFitness`),
spec in `Docs/WEB_PORT_SPEC.md`. Apple Health and Game Center are removed;
Gym Party is kept (QR + join code, Worker/D1 polling, offline mode).

Verified on 2026-11-28: web unit tests 44/44, server tests 27/27,
`node scripts/build-web.mjs` (27 files), Playwright e2e 6/6 (headless
Chromium, Gym Party online test used a fake server built from the real
`party.mjs` + migration, not wrangler).

Adversarial check: 13 Swift areas compared with the JS by hand-computed
outputs (levels/session XP, quests, achievements, talents, seasons, streak
rules, raids, hero class, PR detection, session checks, Gym Party, Tools
calculators, double progression). Levels, XP, quests, achievements, talents,
seasons, raids and Gym Party matched. Fixed: PR detection, hero-class window,
season XP from rewards, zero-damage raid hits, session-check caps, Tools
rounding, last-performance merge (see CHANGELOG 7.1.0).

Added later on 2026-11-28: Gym Party QR now encodes BatesAI Google sign-in
with `return_to=/endgamefitness/?party=CODE`; the app auto-joins after sign-in
(or after onboarding), strips the param, and offers Share, Copy link and code
entry. QR is drawn by vendored qrcode-generator 1.4.4 (MIT, `qrcode.mjs`), so
it works offline; the Worker CSP no longer allows cdnjs. Also added: Your
Training card, warm-up card, live duel card, workout ⋯ menu with Discard
Workout, editing past workouts, avatar creator (AvatarSystem/BlobFigure
essentials), Feed report (opens a mail to help@batesai.org; there is no report
endpoint) and block (this device). Signed in, Leaderboard (friends/group),
Group and the raid card read the existing server endpoints; signed out they
use this device. Verified: web unit 59/59, server 34/34, build OK, Playwright
e2e 9/9 (mocked API, not wrangler).

Not done: real-device Gym Party, real sign-in, production migration/deploy,
online training sync (so server leaderboards/raids show zero for workouts
logged only in the web app; the UI says so), editing a past workout does not
recalculate XP already earned. Next paths are
listed in README "Known limits and next paths".

## Current login and deployment

- Endgame uses the existing BatesAI Google and Apple membership system. There
  is no separate Endgame or Facebook login.
- The web app is published at `https://batesai.org/endgamefitness/`. The Pages
  deployment completed at `https://f23ac02d.website-8lz.pages.dev`.
- Pages handles the `/membership` OAuth callback. The Endgame Worker now routes
  only `/api/endgame/*`; production version `2be68dff-d05a-48f7-a794-73762c6fd06a`.
- Public app source: `https://github.com/danielalanbates/endgame-fitness`.
  The private `endgame-fitness.batesai.org` repo has a `current-main` mirror
  branch; its older `main` history is preserved.
- The production Google and Apple start routes both returned 302 to their
  providers and used `https://batesai.org/membership` as the callback. Google
  state uses `SameSite=Lax`; Apple form POST uses `SameSite=None; Secure`.
- Production callback smoke checks rejected mismatched state for both GET and
  Apple form POST. The old `/api/endgame/auth/start` route now returns 404.
- Facebook App ID and App Secret were removed from the Endgame Worker after the
  new shared-session API was deployed. No secret values are stored in this repo.

## Data and session status

- The Endgame membership-link migration and website native-handoff migration
  were applied to the existing `batesai-db` database.
- Before the switch, production had zero rows in `ef_accounts`; there was no
  Facebook Endgame profile data to migrate.
- The Worker validates BatesAI session hashes against the shared `sessions`
  table and maps each BatesAI user to one stable Endgame profile.
- The app uses Secure, HttpOnly browser sessions. The Mac beta uses a
  one-use, PKCE-bound native handoff and stores its BatesAI session in Keychain.
- Google and Apple redirects and callback state rejection are verified. A full
  login using an actual Google or Apple account has not been completed in this
  run, so provider-console configuration and account access still need a real
  sign-in check.

## Verification

| Check | Result |
| --- | --- |
| BatesAI website callback tests | 6/6 pass: OAuth start, state validation, secure cookies, Apple form callback, session cookie, and one-use native PKCE exchange |
| Endgame web/backend tests | 39/39 pass: training engine, membership mapping, cookie/Bearer sessions, ownership, conflicts, friends, logout and deletion |
| Native engine self-test | 304/304 pass |
| Mac beta | Release build succeeded for Apple Silicon; a fresh local app copy is at the top level of Downloads |
| Website build | Astro static build succeeded; existing warnings remain for stale Browserslist data and an unrelated GET-only API route |
| Worker build | Wrangler dry-run passed; production deploy contains only the API custom route |
| Production smoke | App, privacy redirect, membership page, provider redirects, config and anonymous response verified |
| Browser automation | Not run to completion: Playwright's Chromium executable is not installed. No browser was installed or opened. |

## Data and product limits

- Native Mac and web training histories remain separate formats and do not sync.
- Endgame's first schema requires a `facebook_id` column. New rows use the
  internal synthetic `batesai:<user-id>` key, never a Facebook identifier.
- Program rules are conservative product choices, not proof of universal
  superiority over a qualified coach or every custom plan.
- The Mac `.app` is an unsigned local beta; signing and notarization remain
  necessary for a normal public download.

## Next work

1. Complete Google and Apple production sign-in with authorized accounts and
   verify Endgame web saves under the resulting BatesAI account.
2. Complete the Mac beta sign-in once for each provider and confirm the current
   local player and onboarding answers remain selected.
3. Install a local Playwright browser only if browser QA is needed and permitted;
   then rerun `scripts/verify/web_flow.py` against its local fixture.
4. Before introducing workout sync, define and test a versioned bridge between
   native and web training formats.

For architecture and migration details, read [`BATESAI_LOGIN.md`](BATESAI_LOGIN.md),
[`Server/README.md`](../Server/README.md), and the website repo's
`docs/ENDGAME_FITNESS_DEPLOYMENT.md`.

## 8.51.0 (2026-12-30)

Nutrition batch: time off to the Program bottom, phone amount-column fix, days start empty (Build only), per-meal Load replaces + Clear, snacks always planned with custom shares + per-meal macro goals, goal picks stick on every path (veto reasons route to the health check, picker also under the Goals tab), search at 10 results a page, no spotter cue for overhead pressing. Tests 1502 pass.

## 8.51.2 (2026-12-30)

Equipment lists bar weights (15/35/45 lb); the floor is the lightest owned bar; barbell loads under it fall back to dumbbells with the bar named. Tests 1514 pass.

## 8.51.4 (2026-12-30)

Food log on phones: the 200 px amount column no longer pushes the table wider than the screen (food names read horizontally again); meal header rows flex; search + and remove tap cleanly. Tests 1515 pass.
