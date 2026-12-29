# Endgame Fitness — AI Continuity, Architecture & Future Pathways

All rights reserved. Copyright (c) 2026 Bates LLC / Daniel Bates. · https://batesai.org · help@batesai.org

This document equips remote autonomous agents (including **Muse**, **Antigravity**, and future AI assistants) to continue building, testing, and deploying **Endgame Fitness** remotely without a Mac or interactive human hand-holding.

---

## 1. Deployment & Repository Topology

| Component | Target / Location | Notes |
| :--- | :--- | :--- |
| **Canonical Git Repo** | `https://github.com/danielalanbates/endgame-fitness` | Public repository (`main` branch auto-deploys to production). |
| **Primary Production URL** | `https://endgamefitness.app/` | Cloudflare Pages project `endgame-fitness-app`, built via `node scripts/cloud-build.mjs` (`dist/`). |
| **BatesAI Entry URL** | `https://batesai.org/endgamefitness` | 301-redirects via `Server/proxy/` to `https://endgamefitness.app/`; `dist/endgamefitness/` also mirrors root assets. |
| **Google Drive Base Folder** | `/Users/daniel/Library/CloudStorage/GoogleDrive-danielalanbates@gmail.com/My Drive/Code/` | Always keep Google Drive copies (`_work/endgame-fitness` / `GitHub/endgame-fitness`) synced after pushing to GitHub. |
| **Compute Policy** | **Zero GitHub Actions Compute** | `.github/workflows/ci.yml` is intentionally disabled (`if: ${{ false }}`). Cloudflare Pages runs all unit tests on PR previews and merges. |
| **License** | **PolyForm Noncommercial License 1.0.0 + 10% Commercial Revenue Rider** | Every source file carries `"Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved."` and directs inquiries to `batesai.org` / `help@batesai.org`. |

---

## 2. Core Architectural Subsystems (`v8.31.0`)

| Subsystem | Key Modules | Architectural Rules & Invariants |
| :--- | :--- | :--- |
| **Custom Program & Mesocycle Engine** | `program-generator.mjs`, `program-model.mjs`, `smart-planner.mjs`, `smart-coach.mjs`, `views-programming.mjs` | Single generator source (no static program library). Supports Goal-first or Custom priorities via **Focus Tiers**, **1–7 Rank Order** (`priorityUi: "rank"`), or **0–100% Expert Sliders**. Defaults to optimal scheduling (`sessionsPerDay: 2`, up to 4 on Maximum) while honoring weekly/rolling availability, daily minute caps, and exact owned weights. Bump `MODEL_VERSION` + `tests/model-version.test.mjs` whenever generator output changes. |
| **Self-Rehab & Pain Accommodation** | `rehab.mjs`, `views-rehab.mjs`, `pain-rules.mjs`, `pain-plan.mjs`, `pain-skip.mjs`, `pain-hold.mjs` | 8 joints, 4 progressive stages (`Stage 1..4`) with red-flag clinical screening, soreness 0–10 check-ins, and automatic joint-loading exclusions across all generated workouts. `Web/local-app/pain-rules.mjs` and `Server/functions/_lib/pain-rules.mjs` must stay byte-identical. |
| **Nutrition & Universal Meal Planning** | `diet.mjs`, `diet-safety.mjs`, `diet-targets.mjs`, `diet-constants.mjs`, `nutrition.mjs`, `food-swaps.mjs`, `views-nutrition.mjs`, `nutrition-sync.mjs` | Blocks align with training mesocycles. **Universal Meal Structure** (`resolveMealPlanTargets` + `friendlyPortion`): builds balanced meals (protein + USDA produce + carbs + healthy fat) even when onboarding/profile stats are incomplete, manual macros are missing, or supportive no-numbers (`edSafe` / `minor` / `hidden`) mode is active (rendering natural serving words with zero calories or gram weights in no-numbers modes). **High-BMI Non-Restriction**: high BMI (`BMI ≥ 30` / `40+`) is never treated as physical danger or clinician-blocked for adults under 65 without listed medical conditions; supports full `0.25–1.0%/wk` pace choice, wider `35%` TDEE / `1,250–1,500 kcal` deficit caps above D1 floors, all eating styles, and modest surplus when `gain` is explicitly chosen. **Medical Disclaimer**: `settings.medicalDisclaimerDismissed` permanently hides the Nutrition medical disclaimer across sessions and synced devices once `Dismiss` is clicked. |
| **Food Tables & Search** | `foods-simple.mjs`, `foods-usda.json`, `food-junk.mjs`, `diet-food-search.mjs`, `scripts/food-probe.mjs` | Two tables answer every search: Endgame's own basics and pantry (code, always there) and the 12,881-food USDA table (fetched on the first search, saved offline by `sw.js`). Never drop the big table: it was removed once and everyday searches found nothing. Junk food in the big table is decided by rule (`food-junk.mjs`), only on clear cases. Details and how to add a food: `Docs/NUTRITION.md`, "Food tables and search". |
| **Messages a Player Can Put Away** | `core.mjs` (`bannerOff`, `bannerDismiss`), `views-nutrition.mjs` (`nutDismissPrompt`, `nutHealthDone`), `tests/dismissible-notices.test.mjs` | Every standing banner or prompt offers Dismiss or Not now, except the few listed in the test (terms, moderation, in-progress workout). Dismissing hides the message, never the limit behind it. **Done** on the Health check sheet saves the answers. |
| **Arena Social Game Hub** | `app.mjs`, `views-community.mjs`, `views-game.mjs`, `shadow-rivals.mjs`, `lifetime-quests.mjs`, `seasons.mjs`, `local-game.mjs`, `game-rules.mjs` | Renamed from Community to **Arena** (`icon("arena")` custom shield-and-blades SVG + `arenaCrestSvg` hero rank crest). On mobile (`PHONE_GROUPS`), **Arena** groups `["community", "quests", "achievements"]`, **Train** groups `["workouts", "programs", "progress", "goals", "coach", "tools"]`, and **Nutrition** is dedicated `["nutrition"]`. Player cards, QR share, Gym Party, raid bosses, and rival duels remain retired per 7.60.0 decision. |
| **Forge Visual & Copy Guardrails** | `icons.mjs`, `style.css`, `landing.css`, `scripts/make-app-icons.py`, `tests/icons.test.mjs`, `tests/plain-words.test.mjs`, `tests/cache-busting.test.mjs` | **Zero emojis** in UI views (all graphics are custom SVGs in `icons.mjs` or custom pixel-art dragon `.webp` assets). Page & rival dragon sprites (`dragon-train.webp`, `dragon-plan.webp`, `dragon-progress.webp`, `dragon-nutrition.webp`, `dragon-community.webp`, `dragon-perfect.webp`, `dragon-drift.webp`) ship as native `1×` (`44–62 px` tall) lossless VP8L WebPs with `?v=` cache-busting so every viewport upscales via pure nearest-neighbor `image-rendering: pixelated` without downscale blur or stale 4-hour HTTP cache hits. Home-screen / PWA icons (`scripts/make-app-icons.py`) render the pixel-art dragon at `98%` of the `#0A0C0B` black square (`88%` maskable). **Zero dev notes or changelogs** on public-facing screens (`plain-words.test.mjs`). Any edit to `style.css` or `landing.css` requires updating `?v=css-<8-hex-sha256>` in `index.html` and `sw.js`. |
| **Liability & AI Escape Clause** | `terms.html`, `waiver.mjs`, `Legal/TERMS_OF_SERVICE.md`, `Legal/LEGAL_DISCLAIMER.md` | Upfront onboarding waiver + linked Terms explicitly state all programs, mesocycles, rehab progressions, coaching, and meal plans are AI/software-generated, do not represent a coach/doctor/PT/nutritionist, and carry full user assumption of risk and zero liability. |

---

## 3. Verification Checklist Before Opening / Merging Any PR

1. `npm test` — Runs `scripts/gen-schema.mjs` plus all 1,300+ web and server tests (`fail 0` required).
2. `npm run sweep` — Runs 3,000 randomized athlete profiles whenever `program-generator.mjs` or `smart-planner.mjs` is modified.
3. `npm run build:web` — Verifies client/server byte-identical shared libraries (`engine.mjs`, `legacy-movement-ids.mjs`, `science.mjs`, `coach-summary.mjs`) and builds `build/web/` + SEO goal pages.
4. Open PR against `main` → wait for **Cloudflare Pages** check (`SUCCESS`) → merge PR → run `node scripts/check-live.mjs <merge-sha>` to confirm `https://endgamefitness.app/version.json` and `/api/endgame/version` (`schema.ok: true`).

---

## 4. Next Pathways & Alternate Engineering Approaches

| Pathway | Recommended Approach | Alternate Pathway & Tradeoffs |
| :--- | :--- | :--- |
| **1. Multi-Day Weekly Meal Prep & Grocery Rollup** | Extend `N.planDay` into an optional `planWeek(targets, settings, foods)` that rotates protein/produce across 3–7 days and aggregates a consolidated shopping list by food role (`produce`, `protein`, `pantry`) in `views-nutrition.mjs`. | Keep single-day planning and add a "Batch cook ×3 days" multiplier on individual planned meals. Simpler UI for solo lifters who eat repeated prep meals. |
| **2. Arena Friends-First Weekly Highlights & Guild Goals** | Add an opt-in cooperative weekly group volume/consistency meter inside `Arena -> Group` (purely cooperative sum of member training days, no boss mechanics) using existing `group/status` member activity data. | Keep Groups lightweight and add friend-search by opt-in handle alongside friend codes (requires additive `ef_` index migration and rate-limited lookup endpoint). |
| **3. Rehab-to-Main-Lift Auto-Graduation Bridge** | When a joint reaches `Stage 4` with 3 consecutive soreness scores `≤ 2/10`, offer a one-tap "Graduate & re-introduce main lifts at 70% load" action on the Program rehab card that clears the injury flag and seeds conservative ramp weights. | Keep `End Rehab` manual (current behavior) and let `pain-hold.mjs` microcycle release handle gradual return automatically. Safer against premature heavy loading, though less ceremonial. |
| **4. Incremental Workout Row Delta Sync** | Optimize `PUT /api/endgame/state` (`state-store.mjs` `splitState` / `ef_workouts`) to accept `sinceRev` workout deltas so accounts with 500+ logged sessions transmit ~2 KB instead of full history arrays on mobile networks. | Keep full-state snapshot PUTs compressed by browser gzip while offloading leaderboard aggregation to indexed `ef_workouts.finished` queries. Zero client protocol change, slightly higher upload payload. |
| **5. AI Coach Nutrition & Rehab Context Awareness** | Pass sanitized summary fields (`block.kind`, `mealsPerDay`, active `rehab` stage, and `safety.mode`) into `coach-summary.mjs` (mirrored to `Server/functions/_lib/coach-summary.mjs`) so `POST /api/endgame/coach` (IBM Granite 4.0 H Micro on Workers AI) can answer meal-timing and rehab-stage questions while respecting `edSafe` rule `N7`. | Keep Coach strictly training-log-scoped and rely on deterministic `why.mjs` (`foodWhy` / `coachingFor`) inline explanations. Deterministic and zero latency, but less conversational. |
