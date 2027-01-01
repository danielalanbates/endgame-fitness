# Endgame Fitness: remote handoff (Muse and other agents)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Live app: https://endgamefitness.app/ (batesai.org/endgamefitness 301-redirects there) · Support: help@batesai.org

Everything needed to change, test and ship the web app and its API with Daniel's Mac off.
GitHub `main` is the source of truth. Any Google Drive copy is a snapshot; do not build on it.

## Read this once: what your access can reach

Merged code runs with the whole `batesai-db` database, which also holds **every batesai.org account and
sign-in session**. The migration rules below catch mistakes; they are not a security barrier. Touch only
`ef_` tables, never log or copy account data, and treat `main` as production.

## 1. Check your access first

You need **write access to `danielalanbates/endgame-fitness`** (create a branch, open and merge a PR).
Nothing else: no other repository, no Cloudflare login, no keys, no GitHub Actions (Daniel's rule:
never use GitHub compute).

Test it: create a branch called `muse/access-check`, then delete it. If that fails, stop and ask Daniel
to give your GitHub connection write access to this repository.

## Test mode on draft builds (8.53.0)

Open a branch's draft build at `https://<branch>.endgame-fitness-app.pages.dev/endgamefitness/?testmode=1` in a fresh browser
profile. It skips setup with a sample player, 12 workouts and 3 sample friends (device only), so every screen can be
checked without signing in. The safety terms stay unaccepted on purpose: accepting them is the person's own step.
`test-mode.mjs` refuses every other address, so it can't switch on at endgamefitness.app; `tests/gui-batch-4.test.mjs` pins that.

The floating Resume bar (`resumeBar` in `app.mjs`) shows on every page except Home and the Workout page, which carry their own End and Resume.

## Workout and chart helpers (8.54.0)

| Module | What it does | Wired in |
|---|---|---|
| `weight-chips.mjs` | −/+ chips above a focused weight box; `applyWeight` in `views-train.mjs` makes later unticked sets follow (not ramps) | `weightCell`, action `weightStep`, `installWeightChips` in `app.mjs` |
| `chart-tip.mjs` | Tall invisible `.ch-hit` columns in `lineChart` and `weekBars` carry `data-tip`; tap, Tab or focus shows a label | `installChartTips` in `app.mjs` |
| `wk-outline.mjs` | Sticky exercise list beside the cards at 1200 px and wider; `jumpEx` scrolls to a card | `activeWorkout` in `views-train.mjs` |

Keep the chart hit targets as rects: `tests/workout-polish.test.mjs` counts the circles in a chart.

## 2. Ship a change

| Step | Do |
|---|---|
| 1 | Branch from `main`, edit. With a Linux container: `git clone`, then `npm test` (Node 22.13+, no `npm install`). |
| 2 | Open a PR. Cloudflare builds the branch, checks that every shipped module loads and runs the unit tests; the "Cloudflare Pages" check shows the result. Browser end-to-end tests and the Mac self-test are not run there. No container needed. |
| 3 | Open the preview URL from that check, add `/endgamefitness/`. Also read `/api/endgame/version` there: `schema.ok` must be `true`. |
| 4 | Merge to `main`. **Merging releases to real users**, usually within a few minutes. |
| 5 | `node scripts/check-live.mjs <merge commit SHA>`. Without a container, read `https://endgamefitness.app/api/endgame/version` (that SHA, `schema.ok: true`) and `https://endgamefitness.app/version.json` (that SHA). |

A red check releases nothing: the previous version stays live.

**Big releases** (new look, new tab or flow, onboarding, workout screen, timers, sign-in, offline): after step 5, run `node scripts/release-screenshots.mjs` against the live app and hand Daniel the 12-line hands-on list in `Docs/REAL_DEVICE_CHECK.md`. An AI can't do the hands-on part; say so in the report.
This loop was rehearsed on 2026-12-04 using only the GitHub API: branch, edit, PR, check, merge, live.

**Roll back:** revert the merge on `main` (GitHub's "Revert" button makes the PR) and merge that.

If you change `package.json` `version`, update the README's version line too.

### How it fits together

| Part | What it is |
|---|---|
| `endgame-fitness-app` | Cloudflare Pages project built from this repository (`node scripts/cloud-build.mjs`, output `dist/`) |
| `functions/api/endgame/[[path]].js` | the API entry point; the code is under `Server/` |
| `Server/proxy/` | small Worker (deployed with wrangler when edited, not part of releases): `batesai.org/endgamefitness*` 301-redirects to endgamefitness.app, `/api/endgame/*` still proxies to that project so old installs sync. |
| `batesai-db` / `endgame-fitness-preview` | production database / separate empty database for previews |

Never run `wrangler deploy` from the archived `_archive/standalone-worker-2026-12-04/`.

## 2b. Changing what the program generator builds

Saved programs only rebuild when `MODEL_VERSION` (`Web/local-app/program-model.mjs`) goes up. Change the generator without a bump
and every existing player keeps the old program (this happened in 7.20.0 to 7.22.0). `tests/model-version.test.mjs` fingerprints the
generator's output and fails until you bump the version and update the expected values in that test.

## 3. Database changes

Add `Server/migrations/000N_name.sql` and release as above. The API applies it itself on the first
request, first on the preview database (step 3), then on production. `/api/endgame/version` must show
`schema.ok: true` and `schema.latest` naming your file.

- Allowed: `CREATE TABLE`, `CREATE INDEX`, `CREATE TRIGGER` with `ef_` names, and `ALTER TABLE ef_… ADD COLUMN`.
  No quoted names, no references to `users` or `sessions`.
- Refused: other statement types. The check is a guard against mistakes, not proof of safety.
- **Applied** migrations (`schema.ok: true`): never edit them, add a new file. Reverting code does not
  undo schema, and a bad trigger or index that applied cannot be dropped this way: ask Daniel.
- A migration that **failed** (`schema.failed` names it) was rolled back whole. Fix or delete that same
  file; later files wait for it.
- The preview database is one database shared by all branches. After editing a migration that a preview
  already applied, `schema.reason` says it changed. Rename the file **and** the objects it creates.
- Try it on a copy of real shapes in `npm run dev` or a test: a unique index can fail on production data
  that the empty preview does not have.
- `npm test` refreshes `Server/functions/_lib/schema.generated.mjs`. The release build does too.

## 4. Test signed-in features without Google or Apple

```sh
npm run dev      # http://127.0.0.1:4318/dev  ·  players ada, bea, cy  ·  data is lost on exit
```

Two more commands: `npm run sweep` builds 3,000 programs from random answers and fails on any rule a program must keep (run it after every change to the generator), and `npm run moderate` records a moderation decision on production (needs Daniel's Cloudflare login, `Docs/MODERATION.md`).

Real API code, real migrations, in-memory database. Previews have no accounts, so signed-in calls fail there. Use two browser contexts for friends, feed, leaderboards
and guilds. `Server/tests/dev-server.test.mjs` is a two-player example over HTTP.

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
| Cloudflare settings, the proxy Worker, sign-in itself (it lives in the website) | no credentials by design | Ask Daniel. |
| The AI coach's `AI` binding (Workers AI) | set in the Cloudflare dashboard, not in code | Ask Daniel to add it for `endgame-fitness-app` (Settings → Functions → AI binding, name `AI`); until then the coach answers 503. |
| Changing non-`ef_` tables | a rule, not a technical block (see top) | Ask Daniel. |

## 6. Invariants (tests enforce most of them)

1. `program-generator.mjs` is the only program source. No prebuilt program library or combiner.
2. These pairs stay byte-identical (`Web/local-app/` ↔ `Server/functions/_lib/`): `engine.mjs` ↔
   `endgame-engine.mjs`, `social.mjs`, `legacy-movement-ids.mjs`, `science.mjs`, `pain-rules.mjs`.
3. Every module imported by `app.mjs` is listed in `scripts/build-web.mjs` (`FILES`) and `Web/local-app/sw.js`.
4. When `style.css` changes, update `?v=css-<8 hex of sha256>` in `index.html` and `sw.js`.
4b. Look: Forge design system (`Docs/DESIGN_SYSTEM.md`). No emoji in screens, only icons from `icons.mjs` (no icon packs), colours only from tokens.
5. `sw.js` never intercepts `/api/`.
5b. Nutrition: every number and safety rule lives in `diet-*.mjs` and is backed by `Docs/NUTRITION_SCIENCE.md`. Change both, run
    `tests/diet.test.mjs` and `tests/nutrition-sync.test.mjs`. Nutrition data, health answers included, belongs to the signed-in
    account and is never shown to anyone else. `Docs/NUTRITION.md` lists what is not built yet.
6. No Apple Health, HealthKit, Game Center or "Endgame Engine" wording in the web UI.
7. The web app mirrors the Mac app's layout and names, and stays mobile friendly.
8. Copyright line in every code file; PolyForm Noncommercial 1.0.0 with the 10% commercial rider.
9. Never commit secrets, tokens, test accounts or anyone's training data. This repository is public.
10. The API has only the `DB` binding. Do not make it depend on secrets.
    Exception (2026-12-04, Daniel's choice): the chat-only AI coach adds an `AI` binding (Cloudflare Workers
    AI, IBM Granite 4.0 H Micro `@cf/ibm-granite/granite-4.0-h-micro`, 3.2B, $0.017/M input tokens,
    $0.112/M output, 10,000 free Neurons/day, ~5.4 Neurons per chat turn). The binding is set in the
    Cloudflare dashboard for `endgame-fitness-app` (Settings → Functions → AI binding, name `AI`); there is
    no Wrangler config in this repo to add it to, and a root `wrangler.toml` is forbidden by test. No secret
    is involved. The coach endpoint treats `env.AI` as optional and answers 503 when it is absent; the tab
    then falls back to SmartCoach notes. The coach is read-only: it recommends only and never changes the
    program. Llama 3.2 1B/3B are deprecated (410 Gone since 2026-11-20) — do not use them.
- A manual workout finishes a day only when its contents cover it (`Web/local-app/manual-credit.mjs`, tests/manual-credit.test.mjs). Never stamp a day on a manual session without measuring it.

## 7. Product goal

A world-class fitness app that blurs the line between a social game and training, usable now at
endgamefitness.app and open on GitHub.

- Super-customized programming: questions build a custom program and mesocycle.
- Players rank priorities (muscle, longevity, range of motion and so on).
- Training is built around availability and session time limits, and by default asks for what is optimal,
  including two or more sessions a day.
- Social: friends first, then feed, leaderboards, guilds, seasons and quests. Daniel (2026-12-17) had the player card, QR share,
  Gym Party, raid bosses and challenges removed (7.60.0); do not bring them back without asking him.

## 8. Next pathways

0. (Open, 8.1.0) Showing how a program was built without burying the player: `Docs/TRANSPARENCY_IDEAS.md` (13 ideas, a first slice, three questions for Daniel). Nutrition aims and the food-to-training note: `Web/local-app/diet-goals.mjs` and the 8.1.0 entry in `Docs/STATUS.md`.

0b. (Done 8.10.0) Every movement says why it was picked for the goal and ranked priorities, and how to move (pause, speed, stop or keep going): `why.mjs` `coachingFor`/`fitLine`, `tempo.mjs`, the 8.10.0 entry in `Docs/STATUS.md`. Done 8.11.0: `coachingFor` falls back to `speed-guide.mjs` `speedKey` so the How to move line matches the card's speed chip (guard in `tests/speed-guide.test.mjs`). Next: tune `AFFINITY` with a coach; show the fit line on the Program page too, not only Workouts. Rule to keep: the pause wording must come from the same `pause` flag or `pauseFor` that drives the "Pause each rep" chip.

1. (Done 7.6.0) Duel and social-achievement XP credited to the hero: `GET social/xp` + client `creditSocialXp` (credits only the increase on sign-in). Next: credit it mid-session too, and season XP if wanted.
2. First-session weight calibration for lifts without a 5RM; scale the next mesocycle from logged RIR.
3. (Done 7.9.2) Block, report, rate limits and quarantine exist; quarantine counts only reporters at least 7 days old. Reports are reviewed by hand (`Docs/MODERATION.md`). Next: an appeal path, if Daniel wants one.
4. Scheduled cleanup of expired `ef_native_codes` (Gym Party was removed in 7.60.0; `ef_parties` gets no new rows).
5. Mac parity for web 7.3 to 7.5 (only on a Mac).

6. (Done 7.13.0) Goals are a tree with four levels: `Docs/GOALS_TREE.md`. Next: level-shaped programming, distance/pace logging, a coach review of the target tables.
9. (Done 7.16.0) Earn your level: goals start at level 1, `earnedLevel` levels the player up when every benchmark is met, `goalProgressCheck` celebrates and steps the program up at the next mesocycle. Next: drive endurance minutes from the goal, tune the benchmark tables with a coach.
8. (Done 7.15.0) The goal level sets the generator's experience (`PG.yearsOf`); a pre-filled follow-up sheet opens after a goal pick; milestones differ per stage; the launch splash is no longer rebuilt by background calls. Next: drive endurance volume (running minutes) from the goal's weekly benchmark, and optionally auto-promote the level when every benchmark is met (asked Daniel; not built).
7. (Done 7.14.0) Goal first: onboarding starts with the goal tree and asks only what that goal needs; the dashboard asks for a goal and for missing details. See "Goal first" in `Docs/GOALS_TREE.md`. Next: let the dashboard card also ask for age/height if ever missing (today only onboarding does), and decide whether to ask equipment before the goal.
10. (Done 7.23.0) Quick check-ins before and after workouts: `Docs/CHECKINS.md`. Next: let repeated too-hard/too-easy answers shape the next mesocycle (bump `MODEL_VERSION` when the generator reads them).
11. (Done 7.24.0) Rest timers: no timer for warm-ups/stretches/cardio/walks, different alerts for set rest and exercise break, supersets, per-exercise control: `Docs/REST_TIMERS.md`. Next: real-phone sound check; remember per-exercise choices.
12. (Done 7.25.0) Built-in Pain plan (no emails for injuries: `Docs/PAIN_LOG.md`) and set logging shortcuts (last set folds the exercise, weight carries forward, reps in reserve ticks the set). Next: a one-tap "protect this area" from the plan; move player reports in-app if Daniel wants no email anywhere.
13. (Done 7.26.0) Tabata timer with a different beep per part and reps as a total or lowest/highest (`Docs/TABATA_TIMER.md`). Next: a real-phone sound check; reuse the clock for EMOM and intervals.
14. (Done 7.27.0) Joyful, fast XP rewards: bubble, sparkles and notes on every set, bigger for combos and finished exercises, confetti and a count-up on the summary, a bouncy level-up (`Docs/CELEBRATIONS.md`). Next: a real-phone check; keep the speed limits in `celebrate.mjs` if you add effects. 7.27.1: effects are wrapped so they can never block saving, and the finish screen is never invisible; keep both rules for any new effect.
15. (Done 7.28.0) Exercise timers for timed holds, cardio, intervals, AMRAP and EMOM (`Docs/WORK_TIMER.md`) and purposeful cardio: one named activity with a reason, never a list (`Docs/CARDIO_CHOICE.md`). Next: a real-phone sound and screen-lock check; a "prefer the bike" preference as a visible override; never put a "pick" or a list of options in a generated name (a test sweeps for it).
16. (Done 7.29.0) Rolling (days on / days off) programs follow what was done, not the calendar: `rolling.mjs`, missed-day card + Skip, `away.mjs` (empty weeks slide the mesocycle, lighter first workout back), `sides.mjs` (each side/leg/arm), one-tap equipment setups, dragon on the phone Home tab (`Docs/ROLLING_SCHEDULE.md`). Next: RPE boxes replacing ✓ DONE; use the post-workout answers (next harder/easier, effort) to adjust the next sessions; swap two days of the cycle; a real-phone check. Rules to keep: never derive "today" for a rolling program from the calendar; save `rollDay` on every session; add any new one-sided movement to `sides.mjs`.
17. (Done 7.30.0) Effort boxes replace the RIR menu and ✓ on lifting sets (`effort.mjs`, `Docs/EFFORT_BOXES.md`); the after-workout answers adjust the next workout once (`checkins.mjs` `nextAdvice`). Next: a one-tap pain-plan entry from a "sharp" answer; use after-workout energy; a real-phone check. Keep: a lift set's done state comes from an effort box (`data-act="rpe"`), warm-ups/timed sets keep `toggleSet`; new feedback must change something the player sees or be listed as unused in the audit table.
18. (Done 7.31.0) Workout polish: ramp-up sets with weights above their lift (`ramp.mjs`), box height and assisted minus weight with notes (`setup.mjs`), Log pain on every exercise that skips or swaps later joint-loading exercises (`pain-skip.mjs`), Skip in menus, no ✓ box anywhere, Progress chart axes and a coloured calendar (`charts.mjs`, `calendar.mjs`), Awards → Achievements: `Docs/WORKOUT_POLISH.md`. Next: a real-phone check; rate a timer-finished set; sync `assistLb`/`setupMemory` to the account.
19. (Done 7.32.0) The workout finishes itself when every exercise is done or skipped, congratulates and lines up the next workout (`auto-finish.mjs`); timer sounds default on, ask for the iPhone playback session and say so when muted (`sound.mjs`): `Docs/AUTO_FINISH.md`. Next: a real-phone sound check; an auto-finish switch in Settings.
20. (Done 7.33.0) A hurt elbow keeps every press, row, pull-up, curl and triceps move out (`injuryFlags` in `program-generator.mjs`, `ELBOW_STRESS_LIMIT`; `Docs/PROGRAMMING_MODEL.md`). Next: a banner when an injury removes most of an upper-body day.
21. (Done 7.34.0) Beeps hold the phone's audio session only while they play and hand it back so music resumes (`sound.mjs` `lease`/`release`; `Docs/AUTO_FINISH.md`). Next: a real-phone check.
22. (Done 7.35.0) Pain exclusions lift on their own after 4 weeks (`refreshPainExpiry` in `program-model.mjs`), and a ticked injury is re-checked every 4 weeks with "Is your elbow better?" (`injury-care.mjs`, `Docs/PAIN_LOG.md`).
22b. (Done 7.51.0) The check-ins decide when hurt moves come back, the hold follows the goal level (beginner 28 days down to 7 for CrossFit Games level), releases land at the start of a microcycle, and the "It's better" card is gone (`pain-hold.mjs`, `Docs/PAIN_LOG.md`). Rule to keep: `pain-rules.mjs` must stay byte-identical with the server copy; pass `holdDays` from the app, never change the 28-day default.
23. (Done 7.36.0) Head pain (migraines) can be logged and ticked, and never blames a single lift; the pain "when" question is gone (`Docs/PAIN_LOG.md`). Next: ask Daniel how the head-pain rules feel for training.
24. (Done 7.37.0) Every programmed exercise can be swapped: "⇄ Swap a move" on circuit blocks (EMOM, AMRAP, Tabata, chipper) keeps the reps (12 sit-ups → 12 hanging leg raises), and Find Substitute is on every exercise card, warm-ups included, with a search of the whole library (`move-swap.mjs`, `tests/move-swap.test.mjs`). This workout only. Next: "Swap in My Program" for circuit moves (store the swap with the program and re-apply it after a rebuild, like `learning.mjs` learned swaps); a rep field in the swap sheet; let `learning.mjs` learn repeated circuit swaps.
25. (Done 7.39.0) Time-left colours on every countdown timer (green, amber, red for the last 10 s) and 3-2-1 ticks plus a two-note beep at every EMOM minute (`Docs/WORK_TIMER.md`). Next: a real-phone check; ask Daniel whether the rest timer between sets should use the same colours. Also 7.39.0: beeps now mix with music by default because WebKit never lets paused music resume (`Docs/AUTO_FINISH.md` Timer sound item 5); `settings.beepOnSilent` brings back the loud, music-pausing way. Needs a real-iPhone check over Music/Spotify/podcasts, silent switch on and off.
25b. (Done 7.52.0) The rest-day card writes out the walk target ("an easy 20-minute walk") and the button says "Start 20-Min Walk" (`rest-day.mjs`). Rule to keep: the card and `startSteps` both read `REST_WALK`; minutes, not calories or steps, until the app has a burn source.
26. (Done 7.40.0) The "A new version is ready" prompt is a phone card above the tab bar with a 48 px "Update" button and "Not now", a top-right card on big screens, and never shows or auto-reloads during a workout (`update-bar.mjs`, `tests/update-bar.test.mjs`). Next: a real-phone check, including the installed home-screen app.
27. (Done 7.41.0) The before-workout check-in is asked once a day; later workouts reuse the answers (`Docs/CHECKINS.md`). Next: carry `dayCheckin` in the account save if Daniel trains on two devices the same day before the first workout syncs.
28. (Done 7.42.0) Cooldown mobility moves are one set ("Thoracic Rotations 1 × 10 each side"); mobility and recovery days keep 2 sets (`smart-planner.mjs` `drills` `cooldown`, `oneSet`; `MODEL_VERSION` 11).

25. (Done 7.38.0) Progress survives updates: sessions are pinned to their day (`stampDays`) before any rebuild, match a renamed day by name without the bracket note (`sameWorkout`), the next cycle's Day 1 says "Next cycle · <weekday>", and `rollDay` / `dayIndex` sync with the account (`Docs/ROLLING_SCHEDULE.md`, `tests/progress-survives-updates.test.mjs`). Rules to keep: a rebuild may rename days, so never place a session by name alone; any new rebuild path calls `stampDays(t)` before it replaces `t.schedule`; any new session field that places a workout goes into `sessionsMeta` both ways.
26. (Built, waiting for Daniel's yes) Skip a workout with a required reason from a list; each reason changes the program (lighter loads, earlier deload, pain exclusions, shorter days, less volume) and a dragon pop-up shows the change (`Docs/SKIP_WORKOUT.md`). Next: ask Daniel how the rules feel after real skips.
29. (Done 7.47.0) Workouts goes on to the next microcycle: a ◀ Previous / Next ▶ microcycle bar, day arrows that cross cycles, and look-ahead days planned for their own mesocycle week (`rolling.mjs` `cycleStartMs`, `stepDay`; `Docs/ROLLING_SCHEDULE.md`). Next: a real-phone look; looking back at what was logged in past microcycles; an optional "train ahead" Start on look-ahead days if Daniel wants it.
30. (Done 7.48.0) Launch guard: the app can no longer sit on "Loading…" forever (`launch-guard.mjs`, `window.__egfReady`, `__egfLaunchProblem`; see Docs/STATUS.md). Daniel's Dec 16 "not loading" cause is still unknown; if he reports the "didn't start" screen, its "What went wrong" line names the error.
31. (Done 7.56.0) Forge look: the app's own icons, no emoji, Appearance setting (`Docs/DESIGN_SYSTEM.md`). Next: move data-module emoji to icon names as modules are touched; sync Appearance with the account if wanted; port Forge to the Mac app.
32. (Done 7.59.0) Coach notes: one plain line on each Workouts day saying why it looks the way it does, and notes on stand-in and swapped exercises (`coach-notes.mjs`; Docs/STATUS.md). Next: reuse on the Program tab and in the active workout header; add new reasons to `dayCoach` whenever the engine learns a new way to change a plan.

32. (Done 7.60.0) Community is just friends: Friends opens first (who trained this week, requests, friend code, Remove/Report/Block),
    and the player card, QR share, Gym Party, raid bosses, rival challenges and duels are gone from the app and the API (unknown
    routes answer 404). Earned XP is kept: `raidRewards` still load from `ef_raid_rewards`, `socialXp` settles any duel still running
    (`settleChallenges` in `social-api.mjs`) and counts past duel XP, and retired achievements carry `retired: true` and show only
    to players who earned them (`visibleAchievements`). Old saves keep `rivals`, `household.raids` and `household.challenges` unused,
    and the tables `ef_challenges`, `ef_raids`, `ef_raid_hits`, `ef_raid_rewards` and the 0006 party tables stay (add-only
    migrations). Tests: `tests/community-friends.test.mjs`. Next: a later migration could drop the unused tables once Daniel agrees;
    friend search by name (today it is a code); a friends-only leaderboard view; a real-phone look at the Friends screen.
33. (Done 7.61.0) Cardio sets log distance (mi/km) and average heart rate; pace is worked out per activity (`cardio-log.mjs`). Next: goal benchmarks from distance (`goals.mjs`), distance/pace targets from the generator (bump `MODEL_VERSION`), fastest-mile/5k PRs, wearable fill-in.

34. (Done 7.62.0) First-run polish: animated exercise demos in How To (`exercise-demos.mjs`, `Docs/EXERCISE_DEMOS.md`), guided setup header with skip to a starter plan and "Finish your setup" / "Save your progress" Home cards, real-device check (`Docs/REAL_DEVICE_CHECK.md`, `scripts/release-screenshots.mjs`). Next: run the screenshot script and the hands-on list on Daniel's phone and Mac; draw demos for the two multi-move AMRAP circuits (one demo per move in a circuit list) and the bigger library groups; let "Finish your setup" also revisit age and weight; an optional "show the demo" toggle in Settings if anyone finds the motion busy.

35. (Done 8.9.0) Short on Time: a day on Workouts can be cut to a picked number of minutes for today only, keeping main lifts and their ramp-up sets, pairing the rest and shortening rests (`short-on-time.mjs`, `Docs/SHORT_ON_TIME.md`). Next: remember the last pick, offer it from the Program tab and the missed-day card, a real-phone check.

36. (Done 8.11.0) Progression ladders (`ladders.mjs`): a missed minimum steps a bodyweight or skill move to an easier rung on every day, two top-of-range workouts step it back up, Easier/Harder in the exercise menu. Power-movement variants (`variants.mjs`) give Find Substitute a straight list (no search). Heavy lifts get ramp-up sets (`ramp.mjs` `missingRamps`). Next: ladders for loaded lifts (weight already progresses them), a program-level swap for circuit moves, and asking Daniel whether two earned workouts is the right bar.

37. (Done 8.11.0) Speed guide on every exercise (`speed-guide.mjs`, also the speed behind the In-depth coaching "How to move" line in `tempo.mjs`) and angle column only where the angle matters (`body-angle.mjs`). Possible next: let the player tune the speed per lift, or show the speed on the Workouts preview list.

Optional: mirror `main` to the private `endgame-fitness.batesai.org` repository, branch `current-main`.

38. (Done 8.12.0) A skipped before-workout check-in asks again at the next workout start until a set has been done that day (`checkins.mjs` `exercisesDoneToday`). Supersedes PR #136.

39. (Done 8.13.0) Workouts as rows: each finished workout is its own `ef_workouts` row (migration 0015, `state-store.mjs` `splitState` / `joinState` / `rowStatements` / `joinRows`); the save keeps the rest. Rows count only while `ef_state.rows_write == write_id`. Built in the cloud on Daniel's word; his Mac branch `work/workout-rows` is superseded and should be dropped. Possible next: let the app send only new or changed workouts instead of the whole history on every save, and let boards read recent workouts by `finished` instead of the whole history.

40. (Done 8.14.0) Diet end date at 100% adherence and setback days after over-target logs (`diet-adherence.mjs`, rule A9, `Docs/NUTRITION.md`). Possible next: the date on the Home fuel card, a goal-weight date within the A8 horizon, the coach reading setbacks.

41. (Done 8.15.0 and 8.16.0, batches 1 and 2 of 5) 50 GUI ideas, `Docs/GUI_IDEAS.md`. Batch 1: Home Today card (`today-card.mjs`), Undo, workout progress bar, icons for text glyphs, tabular digits, PIN box, Workouts page order. Batch 2: Home order and one banner at a time, small greeting, sub-tab fade, scheme pills, workout header actions in More, display face on headings, warm player colours, message cards with marks, pressed look, new dumbbell drawing, bigger rep arrows. Next: batch 3 (ideas 3, 6, 9, 13, 17, 20, 22, 27, 28, 33, 34 [done in 8.22.0 via `theme-boot.js`], 35/36 [sheet handle + sticky footer done in 8.22.0]).

42. (Done 8.22.0, `MODEL_VERSION` 28) Percentage-based custom priority mix (`priorityPercents`, `rebalancePercents`, `PRIORITY_PRESETS`, `allocationBar`, `reprogramMix`, `explainMixDiff`) replaces drag-to-rank in custom mode; goal mode remains unchanged (`priorityPercents: null`). Strict owned-weight enforcement prevents unowned dumbbell/kettlebell/ball sizes (e.g., missing 35 lb pair) across `ramp.mjs`, `program-model.mjs` (`estimateLoad`, `prescribeSetsRaw`, `markWeightMissing`), `views-train.mjs`, `views-checkin.mjs`, and onboarding (`dbMissing`). Landmine removed from `gearList` auto-add and `SP.GEAR["Full Gym"]` so landmine presses require explicit Equipment ticking. Strategic day-of autoregulation (`checkins.mjs` `strategicAdjust`, `strategicTrim`, `stepOwnedWeight`, `isHorizontalMove`, `headSafeMove`) replaces blind percentage weight reductions with per-exercise decisions (keep owned weights, cut sets, strip intensifiers, skip low-ROI/metcon/joint-loading work, discrete owned-weight steps) and blocks inverted + flat/horizontal moves on headache/migraine across both adjustment and active-workout swaps (`headacheLight` allows flat moves only for mild headache; inverted stays strictly blocked). Persistent Resume Workout bar (`app.mjs` `resumeBar`) renders on every page while a workout is open. Per-exercise metadata chips and coach notes are color-differentiated in both themes via Forge tokens (`views-train.mjs`, `style.css`). Next: optionally add a custom percentage preset saver synced to the account; surface a quick inline "missing weight" chip directly beside a prescribed dumbbell weight if users miss it inside the `⋯` menu.

43. (Done 8.31.0) **Arena** social-game hub, universal meal planning, high-BMI non-restriction, Nutrition medical disclaimer dismiss, and 1–7 priority rank ordering (`Docs/AI_CONTINUITY.md`, `tests/arena-nutrition-overhaul.test.mjs`):
    - **Arena (`views-community.mjs`, `app.mjs`, `icons.mjs`):** Community renamed to **Arena** with custom Forge `arena` shield-and-blades icon and `arenaCrestSvg` hero rank crest. On mobile (`PHONE_GROUPS`), **Arena** groups `["community", "quests", "achievements"]`, **Train** groups `["workouts", "programs", "progress", "goals", "coach", "tools"]`, and **Nutrition** is dedicated `["nutrition"]`. Lifetime Quests, Weekly 7-day consistency, rich Achievements, and Season Rewards Track are unified across Arena and Quests; live streak (`L.streakNow`) and SVG kudos replace raw emoji.
    - **Universal Meal Planning (`nutrition.mjs`, `views-nutrition.mjs`):** `resolveMealPlanTargets` + `friendlyPortion` + `planDay(..., { structureOnly })` make balanced meal planning available to everyone — including skipped/incomplete setup profiles, manual calories with missing macros, hidden-numbers/habits users, and `edSafe` (`SCOFF >= 2`) users (showing natural portion descriptions with zero calorie columns, zero totals, and zero raw gram weights in no-numbers modes).
    - **High-BMI Non-Restriction (`diet-safety.mjs`, `diet-targets.mjs`, `diet-constants.mjs`, `Docs/NUTRITION_SCIENCE.md`):** High BMI alone (`BMI_CLINICIAN: null`) is never treated as physical danger or clinician-blocked for adults under 65 without listed conditions; unlocks `0.25–1.0%/wk` pace choice, wider `35%` TDEE / `1,250–1,500 kcal` deficit caps above D1 calorie floors, all eating styles/week shapes, weigh-ins up to `450 kg`, and conservative surplus when `gain` is explicitly chosen.
    - **Nutrition Medical Disclaimer (`views-nutrition.mjs`):** Upfront dismissible `nut-medical` banner persists `settings.medicalDisclaimerDismissed = true` (synced across devices) and removes all medical disclaimer text from the Nutrition page once `Dismiss` is clicked.
    - **Priority Rank Ordering (`views-programming.mjs`, `program-generator.mjs`):** Added `priorityUi: "rank"` (1–7 ordered ranking with Up/Down controls) alongside Focus Tiers and Expert 0–100% Sliders.

44. (Done 8.47.0) The food search answers from two tables: Endgame's own basics and pantry (`foods-simple.mjs`) and the 12,881-food USDA table (`foods-usda.json`, restored after being dropped on 12-28). Read `Docs/NUTRITION.md`, "Food tables and search", before touching either; check any search with `node scripts/food-probe.mjs "<query>"`. Every standing banner or prompt offers Dismiss or Not now (`core.mjs` `bannerOff` / `bannerDismiss`; the Health check prompt uses `settings.healthPromptDismissed`), and Done on the Health check sheet saves. Possible next: barcode lookup for packaged brands, a "report a missing food" button, the same Dismiss rule in the Mac app.
