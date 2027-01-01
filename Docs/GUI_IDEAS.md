# 50 GUI ideas: the plan and where each stands

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org · Support: help@batesai.org

Daniel, Dec 26 2026: "make a list of 50 gui adjustment ideas that would improve the usability, simplicity, and beauty of the app, to make it truly world class", then "when you're done i want you to start working on that list".
Built in batches, highest impact and lowest risk first. Each batch is released once `npm test` passes (his standing rules).

Fixed by earlier decisions, so no idea may undo them: custom icons only and no emoji (Forge, `Docs/DESIGN_SYSTEM.md`); Community is friends only (no party, boss, challenges, player card or QR); RIR plus/minus stepper on every rep exercise, no drop-downs; one Done per exercise and Log on each set; 1-set cooldown; pre-session questions only before the day's first session; one "Day X" header per day; no "It's better" button; the Mac stays usable.

Size: S = an hour or two, M = a day, L = several days. Status: done in a release, or the batch it is planned for.

| # | Idea | Size | Status |
|---|------|------|--------|
| 1 | Today card at the top of Home: today's workout, minutes, first exercises, one Start button; rest day = walk; mid-workout = Resume/End | M | Done 8.15.0 (`today-card.mjs`) |
| 2 | Fixed Home card order by what matters today: Today, streak, food, then quests, achievements, community | S | Done 8.16.0 |
| 3 | Water, check-in, sleep and weight as one row of four tap tiles | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 4 | One setup banner at a time (terms, setup, save progress, invite, review answers) | S | Done 8.16.0 (`setupBanner`) |
| 5 | Small date line instead of the big "Welcome back" title | S | Done 8.16.0 (greeting line; the date is on the Today card) |
| 6 | Phone tabs: Progress under Train; Quests and Achievements under Community | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 7 | One name per page ("Workout" vs "Workouts") | S | Done 8.16.0 |
| 8 | Fade the sub-tab strip edge so it reads as scrollable | S | Done 8.16.0 (`.subtabs-in`, `stripFades`) |
| 9 | Mac sidebar under small headings: Train, Fuel, Game, You | S | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 10 | Mac Settings: a side index that jumps to each section | M | Done 8.53.0 (`withSettingsIndex`; Mac/wide screens only) |
| 11 | Workouts page: the day card first, "Log a Manual Workout" below it | S | Done 8.15.0 (now in the footer row with Start Recovery Session and the gear line) |
| 12 | One meta line on the day header; drop the repeated mesocycle caption | S | Done 8.15.0 |
| 13 | Microcycle bar and day pills in one header row; icon-only arrows on phone | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 14 | Swipe between days on a phone (arrows stay) | M | Done 8.53.0 (`day-swipe.mjs`; presses the same arrow) |
| 15 | Sets x reps as a right-aligned pill on every exercise row | S | Done 8.16.0 |
| 16 | Thin progress bar under the live workout name | S | Done 8.15.0 (`.wk-progress`) |
| 17 | Compact sticky workout header: name, time, progress | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 18 | App icons instead of text glyphs (three dots, fold arrow, rep arrows, delete cross, side arrows) | S | Done 8.15.0 in the live workout and goal cards; captions now say "menu (the three dots)" |
| 19 | One of each control on the exercise card (drop the duplicate Find substitute link) | S | Done 8.16.0 |
| 20 | Merge the small chips under an exercise title into one line; pain and safety keep their own | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 21 | Undo for Delete set, Remove exercise, Skip exercise | M | Done 8.15.0 (`core.mjs` `noteUndo` / `runUndo`, `actions.undoLast`, `views-train.mjs` `putBack`) |
| 22 | Keep a set's delete cross away from Log (edit mode or long press) | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 23 | Workout header actions (Warm-ups done, Fold done, layout) into one menu | S | Done 8.16.0 |
| 24 | Rest timer as a pill pinned above the tab bar | M | Done 8.53.0 (phone layout: fixed pill above the tab bar) |
| 25 | Quick weight chips (−5, −2.5, +2.5, +5) on a focused weight box | L | Done 8.54.0 (`weight-chips.mjs`; kg steps −2.5, −1, +1, +2.5; later sets follow) |
| 26 | Cleaner finish summary on one card with one Done | M | Done 8.53.0 (`.fin-card`, one Done) |
| 27 | Type scale: 63 font sizes down to 7 tokens | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 28 | Corner radius tokens (about 12 radii down to 4) | S | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 29 | Spacing tokens on a 4/8 px grid | M | Done 8.53.0 (`--sp-1`…`--sp-8`; new rules and `.card`, `.row-between`, `.stats3` use them) |
| 30 | Forge display face on sheet and setup headings | S | Done 8.16.0 |
| 31 | Even-width digits for weights, reps, timers, XP | S | Done 8.15.0 (`font-variant-numeric: tabular-nums`) |
| 32 | Player colours start with ember, not purple | S | Done 8.16.0 (new players and picker order; existing colours kept) |
| 33 | One ember glow per screen at most | S | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 34 | Set Light or Dark before the first paint | S | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 35 | Phone sheets slide up with a handle, swipe down to close | M | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 36 | Sheet title and Close stay on screen; main buttons pinned at the bottom | S | Covered on main by 8.46.0 (batch 3 PR #218 closed as superseded) |
| 37 | Messages as small cards with a done or warning icon | S | Done 8.16.0 (`noticeTone`) |
| 38 | Pressed look on every button, buzz on Log where allowed | S | Done 8.16.0 (Log already buzzed) |
| 39 | Shimmer placeholders instead of "Loading…" | M | Done 8.53.0 (`shimmer()` in `core.mjs`; still under Reduce Motion) |
| 40 | One empty-state pattern: icon, one line, one button | M | Done 8.53.0 (`emptyState()` in `core.mjs`: Home recent, feed, board, friends) |
| 41 | Hide the PIN box until "Lock with a PIN" is ticked | S | Done 8.15.0 (CSS `:has()`; the Current PIN box still shows so a PIN can be removed) |
| 42 | Redraw the barbell or dumbbell avatar symbol so they differ | S | Done 8.16.0 |
| 43 | Segmented buttons instead of drop-downs for short choices (RIR keeps its stepper) | M | Done 8.53.0 (programming and nutrition settings with 2 to 4 short options) |
| 44 | Friends rows: badge, last workout, a ring when they trained today | M | Done 8.53.0 (`friend-row.mjs`; server sends `lastAt`) |
| 45 | Progress: records and strength rate first, one takeaway line per chart | M | Done 8.53.0 (records and rate first; takeaway lines on max, muscle, volume, rate, consistency) |
| 46 | Tap a chart point to see value and date | M | Done 8.54.0 (`chart-tip.mjs`; max, volume and weekly sets charts; Tab and Esc too) |
| 47 | Rep up/down arrows as 44 px targets | S | Done 8.16.0 (24 px wide with a taller touch area; 44 px does not fit the reps box) |
| 48 | Every new motion respects Reduce Motion | S | Each batch (8.15.0: the progress bars; 8.16.0: the pressed look; 8.53.0: shimmer, Settings jump and flash) |
| 49 | Names for every icon-only button; rest timer announces its end | S | Done 8.16.0 (rest end already spoken) |
| 50 | Mac workout in two columns: list left, current exercise large right | L | Done 8.54.0 (`wk-outline.mjs`; 1200 px and wider; current exercise marked in both) |

## How it was checked

- 8.53.0 (batch 4): 13 new tests in `Web/local-app/tests/gui-batch-4.test.mjs`, then the Cloudflare draft build opened with `?testmode=1` in a cloud browser at 1440×900 (Mac), 500×992 (phone portrait, approximate: the browser can't go narrower than 500 px) and 844×600 (phone landscape, approximate: it can't go shorter than 600 px). Not a physical phone.
- **Test mode** (`test-mode.mjs`): only on a `*.endgame-fitness-app.pages.dev` draft address opened with `?testmode=1`, and only on an empty device. It adds a sample player, 12 sample workouts and 3 sample friends, device only. It never accepts the safety terms: Home keeps the I Agree banner. On endgamefitness.app, the bare Pages address and main/production/www aliases it can't switch on (tests pin this).
Read from the code and the live sign-up screens. The live app's training screens sit behind the safety terms, which only the player can accept, so screens after that were judged from code and tests. No batch has been checked on a real phone yet; `Docs/REAL_DEVICE_CHECK.md` lists what to look at.

## Next steps for whoever continues
1. Batch 3 (ideas 3, 6, 9, 13, 17, 20, 22, 27, 28, 33, 34, 35, 36), then 4, 5, in that order. Batches 1 and 2 are done (8.15.0, 8.16.0).
2. Each batch: tests in `Web/local-app/tests/`, the next free version (other threads share the repo: rebase first), CHANGELOG, `Docs/STATUS.md`, this table, the css hash in `index.html` and `sw.js`.
3. Text glyphs still left outside the live workout: `›` in goal breadcrumbs (typographic, kept), `×` inside sets x reps text (typographic, kept).
