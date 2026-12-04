# Endgame Fitness: remote handoff (Muse and other agents)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Live app: https://batesai.org/endgamefitness/ · Support: help@batesai.org

Everything needed to change, test and ship the web app and its API with Daniel's Mac off.
GitHub `main` is the source of truth. Any Google Drive copy is a snapshot; do not build on it.

## 1. Check your access first

| Repository | You need | Why |
|---|---|---|
| `danielalanbates/endgame-fitness` (public) | write | all app and API code |
| `danielalanbates/website` (private) | write | `endgame.lock.json` is what releases a commit |

Create a branch called `access-check` in each, then delete it. If either fails, stop and ask Daniel to
give your GitHub connection write access to that repository. You need nothing else: no Cloudflare login,
no keys, no GitHub Actions (Daniel's rule: never use GitHub compute).

## 2. Ship a change

| Step | Where | Do |
|---|---|---|
| 1 | `endgame-fitness` | Branch, edit, open a PR. With a Linux container: `git clone`, then `npm test` (Node 22.13+, no `npm install`). |
| 2 | `endgame-fitness` | Merge to `main`. Nothing is live yet. Note the full 40-character commit SHA. |
| 3 | `website` | Branch. In `endgame.lock.json` set `commit` to that SHA and `version` to match. Open a PR. |
| 4 | `website` PR | The "Cloudflare Pages" check builds the site and runs every Endgame test. Red: nothing changed, fix it. Green: open the preview URL and look at `/endgamefitness/`. |
| 5 | `website` | Merge. Cloudflare publishes the app and the API together in a few minutes. |
| 6 | anywhere | `node scripts/check-live.mjs <sha>`, or read `https://batesai.org/api/endgame/version` and `https://batesai.org/endgamefitness/version.json`. Both must show your SHA. |

No container? Steps 1 to 5 are all ordinary file edits and PRs; the check in step 4 is your test run.

**Roll back:** put the previous SHA back in `endgame.lock.json` and merge.

Do not run `wrangler deploy` and do not add files under `website/public/endgamefitness/`. The old
standalone Worker is archived in `_archive/standalone-worker-2026-12-04/`.

Previews have no database on purpose, so they only show signed-out behaviour. Use section 4 for the rest.

## 3. Database changes

Add `Server/migrations/000N_name.sql` and release as above. The API applies it itself on the first
request. Then `/api/endgame/version` must show `schema.ok: true` and `schema.latest` naming your file.

- Allowed: `CREATE TABLE`, `CREATE INDEX`, `CREATE TRIGGER` with `ef_` names, and `ALTER TABLE ef_… ADD COLUMN`.
- Refused: everything else. `batesai-db` also holds every batesai.org account and session.
- Never edit a released migration; add a new one. Rolling back code does not undo schema.
- `npm test` refreshes `Server/functions/_lib/schema.generated.mjs`. The release build does too.

## 4. Test signed-in features without Google or Apple

```sh
npm run dev      # http://127.0.0.1:4318/dev  ·  players ada, bea, cy  ·  data is lost on exit
```

Real API code, real migrations, in-memory database. Use two browser contexts for friends, duels, guilds,
raids and Gym Party. `Server/tests/dev-server.test.mjs` is a two-player example over HTTP.

Browser end-to-end tests need Playwright and Chromium:

```sh
node Web/local-app/tests/e2e/serve.mjs Web/local-app &
PLAYWRIGHT_DIR=/dir/with/node_modules CHROMIUM=/path/to/chromium node --test Web/local-app/tests/e2e/port.e2e.mjs
```

## 5. What cannot be done remotely

| Item | Why | What to do |
|---|---|---|
| Build the Mac app | needs macOS and Xcode | Leave `App/Sources` alone unless Daniel asks; you cannot compile it. |
| iOS app, TestFlight, HealthKit | no Apple Developer membership; iOS target archived | Not available. Ship the web app. |
| A real Google or Apple sign-in, the look on a real iPhone | needs a person | Ask Daniel to open the site on their phone, sign in, and check their profile restores. Never claim this was tested otherwise. |
| Cloudflare settings, secrets, non-`ef_` tables | no credentials by design | Ask Daniel. |

## 6. Invariants (tests enforce most of them)

1. `program-generator.mjs` is the only program source. No prebuilt program library or combiner.
2. These pairs stay byte-identical (`Web/local-app/` ↔ `Server/functions/_lib/`): `engine.mjs` ↔
   `endgame-engine.mjs`, `social.mjs`, `gym-party.mjs`, `player-card.mjs`, `legacy-movement-ids.mjs`, `science.mjs`.
3. Every module imported by `app.mjs` is listed in `scripts/build-web.mjs` (`FILES`) and `Web/local-app/sw.js`.
4. When `style.css` changes, update `?v=css-<8 hex of sha256>` in `index.html` and `sw.js`.
5. `sw.js` never intercepts `/api/`.
6. No Apple Health, HealthKit, Game Center or "Endgame Engine" wording in the web UI.
7. The web app mirrors the Mac app's layout and names, and stays mobile friendly.
8. Copyright line in every code file; PolyForm Noncommercial 1.0.0 with the 10% commercial rider.
9. Never commit secrets, tokens, test accounts or anyone's training data. This repository is public.
10. The API receives only the database from the website. Do not make it depend on other secrets.

## 7. Product goal

A world-class fitness app that blurs the line between a social game and training, usable now at
batesai.org/endgamefitness and open on GitHub.

- Super-customized programming: questions build a custom program and mesocycle.
- Players rank priorities (muscle, longevity, range of motion and so on).
- Training is built around availability and session time limits, and by default asks for what is optimal,
  including two or more sessions a day.
- Social: friends, duels, guilds, raids, parties, feed.

## 8. Next pathways

1. Credit server-granted challenge and social achievement XP to the hero across devices (like `raidRewards`).
2. First-session weight calibration for lifts without a 5RM; scale the next mesocycle from logged RIR.
3. Block and report controls and rate limits before wider social promotion.
4. Scheduled cleanup of expired `ef_native_codes` and idle `ef_parties`.
5. Mac parity for web 7.3 to 7.5 (only on a Mac).

Optional: mirror `main` to the private `endgame-fitness.batesai.org` repository, branch `current-main`.
