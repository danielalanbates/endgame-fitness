# Endgame Fitness current status

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Updated November 28, 2026.

## Web port 7.2.0 verification (2026-11-28)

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
endpoint) and block (this device). Signed in, Leaderboard (friends/guild),
Guild and the raid card read the existing server endpoints; signed out they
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
