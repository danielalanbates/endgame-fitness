# Endgame Fitness

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

Website: https://endgamefitness.app/ · From BatesAI: https://batesai.org · Support: help@batesai.org

Source: https://github.com/danielalanbates/endgame-fitness

Endgame turns strength training into a long-running game: adaptive plans,
workout history, earned levels and quests, and friend-code training parties.
The web app and its API are published from this repository. BatesAI's existing
Google and Apple membership system is the only login system.

## Current behavior

| Area | Behavior |
| --- | --- |
| Home page (signed out) | Pick a goal and the app starts programming it: one-tap goals, search, a live first-week preview from the real engine, app screenshots, a page per goal for search engines, share links. [`Docs/HOME_PAGE.md`](Docs/HOME_PAGE.md) |
| Web app (8.22.0, live at [endgamefitness.app](https://endgamefitness.app/) (batesai.org/endgamefitness redirects there)) | Super-customized adaptive programming + live social-game PWA: splash, Google/Apple BatesAI sign-in, household players with PINs, goal-first or percentage-based custom priority mix (dial exact % shares such as 90% hypertrophy and 1–2% others, with live mid-mesocycle reprogramming), a ROM screen, schedule modes (weekly or days on/off), daily time caps & optimal 2+ sessions/day by default, strict owned-weight enforcement (missing dumbbell sizes never prescribed in working sets, trims, or ramp-up sets), week-by-week mesocycle with SmartCoach fatigue deload detection, opt-in in-depth training ("What fatigued?" muscle/RIR/RPE limiters), Home endgame goal countdown, 188 curated exercise guides + 876-exercise library, live workout logging with preset RIR/RPE targets, auto-Done on final set rating, incline-angle presets for bodyweight squats, full partly-done draft restore, and bidirectional cloud workout + answer sync |
| Nutrition | The training goal and body markers choose a cut, gain, recomposition or maintenance block that runs in training mesocycles; full food rules, settings and 12,881 USDA foods, saved to the account when signed in ([Docs/NUTRITION.md](Docs/NUTRITION.md)) |
| Social | Friends first (who trained this week, friend requests by code, Remove/Report/Block), live online Feed + Kudos (`social/feed`, `social/kudos`), fair bodyweight-normalized Leaderboards (relative volume, DOTS, training days), Online Guilds, Seasons, and Weekly Quests & Social Achievements (`social/achievements`). Player cards, QR share, Gym Party, raid bosses and challenges were removed in 7.60.0. |
| Login | Existing BatesAI Google/Apple account. Web uses its secure HttpOnly `batesai_session`; Mac uses a Keychain token. The Worker verifies that token against the shared D1 `sessions` table |
| Mac beta | Existing native training engine and local profile. First BatesAI sign-in maps the account to the selected local player so answers and local workouts remain intact |
| Data | Web training sessions, answers, game progress, and deletion tombstones sync bidirectionally via `/api/endgame/state` (`clientRev`, `updatedAt`) when signed in, feeding online leaderboards and the social feed |

> **Working on this remotely?** [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md) covers testing, releasing and rollback with no Mac and no Cloudflare login.

## Source map

```text
App/Sources/EndgameFitness/    SwiftUI Mac app and native training/game engines
  MembershipSession.swift    Google/Apple browser sign-in, PKCE handoff, Keychain, local-profile mapping
  SmartPlanner.swift         native adaptive program generator and evaluation
  WorkoutStore.swift         atomic training storage and recovery
  EngineSelfTest.swift       native engine regression checks
Web/local-app/               dependency-free browser app and testable training engine
  diet.mjs, diet-*.mjs       nutrition: the block chooser and the diet engine (foods-usda.json is its food table)
  views-landing.mjs          the home page for visitors with no account (landing.css)
  share.mjs                  plan, app, goal and friend-invite links
  thinking.mjs               the one-second building animation
  keys.mjs                   keyboard handling (Docs/KEYBOARD.md)
  shot-*.jpg                 app screenshots on the home page (demo data)
Server/                      API, migrations, proxy, local dev database and tests
functions/                   Cloudflare Pages entry point for the API
Docs/                         current status, login handoff, privacy and future pathways
_archive/                     retired Facebook login source and older account approaches
```

## Build, test and release

Node 22.13+ only; no `npm install`. No GitHub-hosted compute is used anywhere.

```sh
npm test               # web + server tests
npm run dev            # full app with seeded test players at http://127.0.0.1:4318/dev
npm run build:web      # static artifact in build/web
npm run check:live     # is the current commit live on batesai.org, and does it answer?
npm run verify         # tests, plus Playwright and the macOS build where available
```

Merging to `main` releases: Cloudflare builds this repository, runs these tests, and publishes the app
and API at batesai.org. Branches get previews on a separate, shared preview database with no accounts. The API applies new
`Server/migrations` files itself. Full steps, rules and rollback: [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md).

The Mac app builds on macOS with Xcode and XcodeGen:

```sh
xcodegen generate --spec App/project.yml
xcodebuild -project App/EndgameFitness.xcodeproj -scheme EndgameFitness-macOS \
  -configuration Release -derivedDataPath "$PWD/.local/DerivedData" \
  SYMROOT="$PWD/build" CODE_SIGNING_ALLOWED=NO build
"build/Release/Endgame Fitness.app/Contents/MacOS/Endgame Fitness" -ef.selftest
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
1. (Retired in 7.60.0: Gym Party and the QR library were removed.)
2. Port `SmartPlanner.swift` and `SmartCoach.swift` function by function. The web uses the simpler split rule and double progression only; injury and bodyweight swaps are approximations.
3. Missing screens: avatar creator, "Your Training" message card, warm-up card, live duel card, editing past workouts, Feed report/block, the workout ⋯ menu (web has a plain Discard button).
4. Online sync of training data and server-backed leaderboard and guild (raids were removed in 7.60.0).
5. (Retired in 7.60.0: player cards and QR share were removed.)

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
