# Endgame Fitness

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Source: https://github.com/danielalanbates/endgame-fitness

Endgame turns strength training into a long-running game: adaptive plans,
workout history, earned levels and quests, and friend-code training parties.
The web app is published from the BatesAI website repo. BatesAI's existing
Google and Apple membership system is the only login system.

## Current behavior

| Area | Behavior |
| --- | --- |
| Web app (7.5.0, live at [batesai.org/endgamefitness](https://batesai.org/endgamefitness/)) | Super-customized adaptive programming + live social-game PWA: splash, Google/Apple BatesAI sign-in, household players with PINs, 9-step onboarding with ranked priorities, schedule modes (weekly or days on/off), daily time caps & optimal 2+ sessions/day by default, week-by-week mesocycle with SmartCoach fatigue deload detection, 188 curated exercise guides + 876-exercise library, live workout logging with 1-tap launch from Program & extra sessions, and full bidirectional cloud workout + answer sync |
| Social | Live online Feed + 5-emoji Kudos (`social/feed`, `social/kudos`), fair bodyweight-normalized Leaderboards (relative volume, DOTS, training days), Weekly Online Friend Duels + Dashboard Duel HUD (`social/challenges`), Online Guilds & Raids (`raid/status`, `raid/contributors`), Gym Party co-op boss with live in-workout Boss HUD (`party/*`, QR + 6-char code + offline mode), Online Weekly Quests & Social Achievements (`social/achievements`), Share cards, and HMAC Player Cards |
| Login | Existing BatesAI Google/Apple account. Web uses its secure HttpOnly `batesai_session`; Mac uses a Keychain token. The Worker verifies that token against the shared D1 `sessions` table |
| Mac beta | Existing native training engine and local profile. First BatesAI sign-in maps the account to the selected local player so answers and local workouts remain intact |
| Data | Web training sessions, answers, game progress, and deletion tombstones sync bidirectionally via `/api/endgame/state` (`clientRev`, `updatedAt`) when signed in, feeding online leaderboards, social feed, duels, and raids |

> **Muse / Mobile Cloud Handoff**: See [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md) for the complete zero-Mac-dependency workflow (`npm test`, `npm run build:web`, `npm run verify`, Cloudflare Pages/Worker deployment, and architectural invariants).

## Source map

```text
App/Sources/EndgameFitness/    SwiftUI Mac app and native training/game engines
  MembershipSession.swift    Google/Apple browser sign-in, PKCE handoff, Keychain, local-profile mapping
  SmartPlanner.swift         native adaptive program generator and evaluation
  WorkoutStore.swift         atomic training storage and recovery
  EngineSelfTest.swift       native engine regression checks
Web/local-app/               dependency-free browser app and testable training engine
Server/                      scoped Cloudflare Worker, shared membership session, saves and friends
Docs/                         current status, login handoff, privacy and future pathways
_archive/                     retired Facebook login source and older account approaches
```

## Build and verify locally

Node 22+ (`node:sqlite`), Python 3, Xcode and XcodeGen are used locally. No
GitHub-hosted compute is part of the build or deployment path.

```sh
npm test
npm run build:web
npm run verify
# or explicitly:
node --test Web/local-app/tests/*.test.mjs Server/tests/*.test.mjs
# browser e2e: serve Web/local-app on 127.0.0.1:4318, then
# PLAYWRIGHT_DIR=<dir with playwright> CHROMIUM=<headless shell> node --test Web/local-app/tests/e2e/port.e2e.mjs
node scripts/build-web.mjs
wrangler deploy --config Server/wrangler.toml --dry-run
xcodegen generate --spec App/project.yml
xcodebuild -project App/EndgameFitness.xcodeproj -scheme EndgameFitness-macOS \
  -configuration Release -derivedDataPath "$PWD/.local/DerivedData" \
  SYMROOT="$PWD/build" CODE_SIGNING_ALLOWED=NO build
"build/Release/Endgame Fitness.app/Contents/MacOS/Endgame Fitness" -ef.selftest
```

Use the generated local `.app` for beta testing. Signing and notarization are
still required for a normal downloadable Mac release. Browser regression
checks are in `scripts/verify/web_flow.py`; preview uses
`python3 scripts/preview_web.py` and a local fixture only.

## Website publishing

The website checkout is `../endgame-fitness-website`. Its local deployment
script stages the Endgame web artifact (`build/web`, 27 files for 7.1.0) at
`public/endgamefitness/`, applies its idempotent auth handoff migration, builds
Astro and deploys Cloudflare Pages. The Worker routes only
`batesai.org/api/endgame/*`. Read
[`Server/README.md`](Server/README.md) and the website repo's
`docs/ENDGAME_FITNESS_DEPLOYMENT.md` before changing this boundary.

Deploy the additive D1 profile-link table before the Worker code:

```sh
wrangler d1 execute batesai-db --remote --config Server/wrangler.toml --file Server/migrations/0002_batesai_membership.sql
# 7.1.0 Gym Party (not yet applied to production):
wrangler d1 execute batesai-db --remote --config Server/wrangler.toml --file Server/migrations/0006_gym_party.sql
wrangler deploy --config Server/wrangler.toml
```

## Identity and privacy

- BatesAI membership owns provider sign-in. Endgame receives neither Google nor Apple tokens.
- Web sessions are opaque 256-bit values; D1 stores only SHA-256 hashes. Web cookies are Secure and HttpOnly. Native tokens stay in Keychain.
- Native browser login returns a one-use, 60-second PKCE code; the reusable session token never appears in a custom URL.
- Endgame keeps a stable profile link to the BatesAI user ID. An internal synthetic `batesai:<user-id>` value fills the legacy required `facebook_id` column in the first Endgame schema; no Facebook identifier is stored.
- Deleting Endgame data removes its profile, training state and friendships and revokes the current shared session. BatesAI account deletion also removes the linked Endgame data.
- Keep credentials and personal training backups in ignored local storage or Cloudflare secret storage. Never commit them.

## Known limits and next paths

Web 7.3.0 (branch `worldclass-round3-2026-11-29`, not deployed): the Program tab is one program generated from the player's Build Your Program answers plus its mesocycle; the prebuilt programs, combiner and editors are archived in `_archive/prebuilt-programs-2026-11-29/`. Workouts follow the mesocycle week (sets, RIR, rest, SmartCoach loads). 112 web + 34 server unit tests and 20 e2e pass. Limits: short (2-day, 30-45 min) weeks audit 84-89, bodyweight-only cannot reach biceps MEV, 5RM load seeds are judgement fractions, rebuilding resets swaps and restarts the mesocycle. Next: merge and deploy, a first-session calibration flow, volume progression between mesocycles from logged RIR. Full detail: `Docs/STATUS.md` and `Docs/PROGRAMMING_MODEL.md`.

Older 7.1.0 gap list (items 2, 3 and 5 are now done in 7.2.0):
1. Deploy path: apply `0006_gym_party.sql`, deploy the Worker (its CSP is `script-src 'self'`; the QR library is vendored), stage `build/web`, then test Gym Party between two real phones and one real Google and Apple sign-in. None of this has been done.
2. Port `SmartPlanner.swift` and `SmartCoach.swift` function by function. The web uses the simpler split rule and double progression only; injury and bodyweight swaps are approximations.
3. Missing screens: avatar creator, "Your Training" message card, warm-up card, live duel card, editing past workouts, Feed report/block, the workout ⋯ menu (web has a plain Discard button).
4. Online sync of training data and server-backed leaderboard, guild and raids (web versions are same-device only).
5. Bundle the QR library so codes draw offline; test player-card exchange against the Mac app.

- Automated tests mock Google/Apple API responses. Complete one real production login with each provider before describing provider integration as end-to-end tested.
- Native and browser training models differ. Design and validate a versioned migration before enabling workout synchronization; never overwrite a native history with the smaller web schema.
- Current friend-code requests are self-reported. Add user controls, block/report flows, and rate limits before broad social promotion.
- The program audit is our own rubric (Docs/TRAINING_SCIENCE.md). Engine plans scoring higher than user plans on it is not proof of superiority over a qualified coach.
- v7 social endpoints have only run against in-memory SQLite and a mocked browser API. Apply `Server/migrations/0005_social.sql` to D1 before deploying the Worker, then smoke-test with a real account.
- See Docs/STATUS.md "v7 next steps / pathways" for the full open list.
- If Endgame's account table is rebuilt, replace the legacy `facebook_id` column with a provider-neutral schema and migrate only after confirming existing `ef_accounts` counts and backups.

## License

PolyForm Noncommercial 1.0.0 with the 10% commercial revenue rider. This is
source available, not an OSI-approved open-source license. See [`LICENSE`](LICENSE).
