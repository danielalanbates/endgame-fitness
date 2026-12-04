# Endgame Fitness — Muse & Autonomous Cloud Handoff Guide

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.  
Live Web App: https://batesai.org/endgamefitness/ · Support: help@batesai.org  
Public Repo: https://github.com/danielalanbates/endgame-fitness  
Private Mirror: https://github.com/danielalanbates/endgame-fitness.batesai.org (`current-main`)  
Website / Pages Repo (Private): https://github.com/danielalanbates/website

---

## 1. Purpose of This Document

This repository is structured so **Muse** (working from a mobile phone app in a cloud Linux container, with Daniel's Mac completely offline) and any future AI assistant can develop, test, verify, open PRs, and prepare releases across the entire Endgame Fitness scope.

---

## 2. What Runs Without a Mac Online

Everything in the **Web PWA**, **adaptive programming & mesocycle engine**, **social-game layer**, **Cloudflare Worker API**, and **D1 SQLite database** runs with **zero external npm dependencies** on **Node 22+** (`node:test`, `node:sqlite`):

| Layer | Location | How to work & verify without a Mac |
|---|---|---|
| **Web PWA UI & Game** | `Web/local-app/` | Vanilla ES modules + CSS. Zero bundler required. Edit files directly and run `npm test`. |
| **Adaptive Program & Mesocycle Engine** | `Web/local-app/program-generator.mjs`, `program-model.mjs`, `smart-planner.mjs`, `smart-coach.mjs`, `joints.mjs`, `gymnastics.mjs`, `learning.mjs` | Pure JS ES modules. Tested across thousands of priority/age/sex/equipment/injury/time/two-a-day permutations in `Web/local-app/tests/`. |
| **Exercise Guides** | `Web/local-app/exercise-guides.mjs` | 188 curated guides (ported from `ExerciseGuide.swift` + gymnastics/equipment skills) + `exercise_library.json` fallback. |
| **Cloud Sync & Social Layer** | `Web/local-app/account-sync.mjs`, `social.mjs`, `views-community.mjs` | Bidirectional workout + answer sync (`clientRev`, `updatedAt`, tombstones), DOTS/relative-volume leaderboards, feed + kudos, online duels, guilds, raids, Gym Party. |
| **Cloudflare Worker API** | `Server/functions/`, `Server/worker.mjs`, `Server/migrations/` | Tested against in-memory `node:sqlite` in `Server/tests/*.test.mjs`. |
| **Web Artifact Staging** | `scripts/build-web.mjs` -> `build/web/` | Validates client/server shared module parity and outputs the exact allowlisted static PWA files. |
| **Headless Browser E2E** | `Web/local-app/tests/e2e/port.e2e.mjs` | Runs in any container with `playwright` + Chromium (`PLAYWRIGHT_DIR=... CHROMIUM=... npm run verify`). |

### What Requires macOS (When Mac Is Online)
- Compiling `App/` (`EndgameFitness-macOS`) into `Endgame Fitness.app` requires Xcode + `xcodegen`.
- Swift source files (`App/Sources/EndgameFitness/*.swift`) can still be read, edited, and PR'd by Muse from a phone, then built on Daniel's Mac (`xcodegen generate --spec App/project.yml && xcodebuild ...`) and copied to `/Applications/Endgame Fitness.app`.

---

## 3. Zero-Mac-Dependency Verification Commands

From the repository root:

```sh
# 1. Build web artifact & verify byte-identical server mirrors
npm run build:web

# 2. Run all web + server unit tests (~15s, requires only Node 22+)
npm test

# 3. Full verification pipeline (build + unit/server tests + optional wrangler/Playwright/Xcode)
npm run verify
```

To run the full Playwright E2E suite in a cloud container:
```sh
node Web/local-app/tests/e2e/serve.mjs Web/local-app &
SRV_PID=$!
PLAYWRIGHT_DIR=/path/to/node_modules CHROMIUM=/path/to/chromium node --test Web/local-app/tests/e2e/port.e2e.mjs
kill $SRV_PID
```

---

## 4. Non-Negotiable Architectural Invariants (Enforced by Tests)

1. **No GitHub Compute**: `.github/workflows/ci.yml` has `if: ${{ false }}`. Never enable GitHub-hosted Actions runners. Always verify locally/in your sandbox.
2. **Single-Program Model**: `program-generator.mjs` is the **only** program source (`tests/program-model.test.mjs` guard fails if any archived prebuilt program names or library/combiner UI strings return).
3. **Byte-Identical Shared Modules**: These files MUST be byte-identical between `Web/local-app/` and `Server/functions/_lib/` (`scripts/build-web.mjs` and `social.test.mjs` fail on drift):
   - `engine.mjs` ↔ `Server/functions/_lib/endgame-engine.mjs`
   - `social.mjs` ↔ `Server/functions/_lib/social.mjs`
   - `gym-party.mjs` ↔ `Server/functions/_lib/gym-party.mjs`
   - `player-card.mjs` ↔ `Server/functions/_lib/player-card.mjs`
   - `legacy-movement-ids.mjs` ↔ `Server/functions/_lib/legacy-movement-ids.mjs`
   - `science.mjs` ↔ `Server/functions/_lib/science.mjs`
4. **Ship List & Service Worker Precache**: Every `.mjs` module imported by `app.mjs` MUST be listed in both `scripts/build-web.mjs` (`FILES`) and `Web/local-app/sw.js` (`FILES`) (`tests/ship-list.test.mjs`).
5. **CSS Cache-Busting Hash**: Whenever `Web/local-app/style.css` changes, update `?v=css-<8-hex-sha256>` in BOTH `Web/local-app/index.html` and `Web/local-app/sw.js` (`tests/cache-busting.test.mjs`).
6. **Service Worker API Exclusion**: `Web/local-app/sw.js` MUST keep `u.pathname.startsWith('/api/')` excluded from fetch interception so OAuth and `/api/endgame/*` always hit the Worker.
7. **No Apple Health / Game Center on Web**: `tests/engine.test.mjs` fails if `Apple Health`, `HealthKit`, `Game Center`, or `Endgame Engine` appears in web UI.
8. **Licensing & Copyright**: Every code file carries `Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.` under **PolyForm Noncommercial License 1.0.0** (10% commercial rider; `LICENSE`). Refer to `https://batesai.org` and `help@batesai.org`.
9. **Privacy & Secrets**: Never commit `.env`, API keys, tokens, cookies, `.local/`, `.wrangler/`, `build/`, or personal training backups.

---

## 5. Deployment Workflow Without Daniel's Mac

Endgame Fitness deploys across two Cloudflare surfaces (D1 database `batesai-db` is shared):

### A. Backend API Worker (`batesai.org/api/endgame/*`)
- Config: `Server/wrangler.toml`
- Migrations: `Server/migrations/0001_endgame.sql` through `0006_gym_party.sql` (all 0001–0006 are applied in production `batesai-db`).
- **Rule**: Always apply any new `Server/migrations/000N_*.sql` with `wrangler d1 execute batesai-db --remote --config Server/wrangler.toml --file ...` **before** deploying Worker code that queries the new tables/columns.
- Deploy Worker (from any environment with `CLOUDFLARE_API_TOKEN` or Wrangler OAuth):
  ```sh
  node scripts/build-web.mjs
  wrangler deploy --config Server/wrangler.toml
  ```

### B. Frontend Static App (`batesai.org/endgamefitness/`)
- Served by Cloudflare Pages from the private **`danielalanbates/website`** repository (`public/endgamefitness/`).
- Cloudflare Pages automatically builds and publishes `danielalanbates/website` when `main` is updated on GitHub (or manually via `wrangler pages deploy dist --project-name=website --branch=main`).
- **From a phone / cloud agent (Mac offline)**:
  1. Make changes & verify in `danielalanbates/endgame-fitness` -> open PR -> merge to `main`.
  2. Run `node scripts/build-web.mjs` to produce `build/web/`.
  3. Copy `build/web/*` into `danielalanbates/website` at `public/endgamefitness/`, verify `npm run build && npm test` in `website`, and push/PR to `danielalanbates/website` `main`. Cloudflare Pages publishes `batesai.org/endgamefitness/` automatically!
  4. Mirror `danielalanbates/endgame-fitness` `main` to `danielalanbates/endgame-fitness.batesai.org` (`current-main`) so the private repo stays current.

---

## 6. Key Pathways for Future Development

1. **Challenge & Social Achievement XP Credit**: Server `social-api.mjs` computes challenge win XP (150/75/25) and social achievements (`Hype Machine`, `Duelist`, `Boss Slayer`, etc.); wire server-granted `socialRewards` into `ef_state` (mirroring `raidRewards`) so online XP awards level up the player's hero across devices.
2. **Real OAuth Smoke Test**: Automated tests mock Google/Apple OAuth; verify one real Google + Apple login flow on `https://batesai.org/endgamefitness/` after auth-boundary edits.
3. **iOS App Restoration**: Native iOS target is archived in `_archive/accounts-and-ios-2026-11-16/`; `#if os(...)` guards remain in `App/Sources/EndgameFitness/Platform.swift`.
4. **Native Mac Parity for Web v7.3–7.5**: Port ranked-priorities builder, `joints.mjs` repeat limits, `gymnastics.mjs` skill ladder, and bidirectional cloud workout sync into `App/Sources/EndgameFitness/` (`SmartPlanner.swift`, `TrainingSync.swift`).
5. **First-Session Calibration & Auto-Mesocycle Progression**: Add guided weight calibration on the first logged set for lifts without a 5RM, and automatically scale Cycle N+1 starting volume from Cycle N logged RIR and readiness trends.
6. **Scheduled D1 Retention Job**: Clean up expired `sessions`, `ef_native_codes`, and stale `ef_parties` (>24h inactive) via a scheduled Cron Trigger in `Server/worker.mjs`.
