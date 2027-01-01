# Changelog

All notable changes to WorkoutTracker Enhanced will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [8.55.0] - 2027-01-01: Limited Equipment (one day remade from the gear you have today)

### Added
- **Limited Equipment** (`limited-equipment.mjs`, `Docs/LIMITED_EQUIPMENT.md`): a single session on Workouts has a button that opens a checklist of equipment. Tick what you can use today and the day is remade from those pieces only, with bodyweight moves always allowed (nothing ticked means bodyweight only). Only that day changes; the rest of the program, its week and `MODEL_VERSION` are untouched. The choice is for today, and Undo puts the full workout back. Short on Time works on top of a remade day.

## [8.54.1] - 2026-12-31: RIR on every exercise with reps, a set after reopening, PIN wording

### Fixed
- **RIR everywhere reps are counted**: myo-rep and rest-pause accessories (such as Cable Pushdowns) now rate each set in reps in reserve instead of RPE, and their column reads RIR. Only EMOM, AMRAP, Tabata and chipper blocks keep their own flow.
- **Warm-up drills that count reps** (Leg Swings 10 each leg, Wall Slides 10, Band Pull-Aparts 15 and the rest) are one set of those reps with a reps box and the RIR control, instead of a one-minute timer rated in RPE. Drills by the clock (easy cardio, build-up efforts) keep their timer and RPE.
- **Anything planned in reps is logged in reps**: a move whose name reads like a hold or a stretch but is planned as reps (World's Greatest Stretch 1 x 5) gets a reps box and RIR. Mobility, stability, balance and rehab moves with reps rate RIR too; holds by the clock still finish with Log.
- **Reopening an exercise whose last set was deleted** gives it one set at the planned reps, instead of a row of column headers with nothing under them.
- **Player PIN**: with no PIN set, the box reads "4-digit PIN", and turning the lock on asks for a PIN instead of saving without one.

## [8.54.0] - 2026-12-31: GUI batch 5 (quick weight chips, chart point labels, two-column workout on a Mac)

### Added
- **Quick weight chips** (idea 25, `weight-chips.mjs`): while a set's weight box has focus, four chips sit above it (−5, −2.5, +2.5, +5 lb, or −2.5, −1, +1, +2.5 kg). A press starts from what is in the box, typed or not, keeps the box focused, and the later unticked sets follow as when typing. Ramp-up sets keep their own weights. A box near the top of the screen scrolls just enough that its chips clear the sticky page bar.
- **Tap a chart point** (idea 46, `chart-tip.mjs`): each point on the estimated max and volume charts, and each week on the weekly sets chart, has a tall tap column. A tap, click or Tab shows the date and value in a label above it; a second tap, a tap elsewhere or Esc closes it. The max chart's label shows the best set.
- **Two-column workout on a Mac** (idea 50, `wk-outline.mjs`): at 1200 px and wider, the live workout shows a sticky list of every exercise with sets done on the left and the cards on the right. The exercise you are on is marked in both. A name scrolls to its card. Phones keep one column.

### Checked
- Layout checks on the draft build are listed in `Docs/STATUS.md`.

## [8.53.0] - 2026-12-31: GUI batch 4 (ten look-and-feel ideas) and a test mode for draft builds

### Added
- **Settings side index on a Mac** (idea 10): `withSettingsIndex` in `app.mjs` lists the sections in a sticky side column at 1100 px and wider; a tap scrolls there and flashes the card (no smooth scroll or flash under Reduce Motion).
- **Swipe between days** (idea 14, `day-swipe.mjs`): a quick sideways swipe on the day card presses the same ◀ ▶ arrow; short, slow or mostly vertical swipes and touches on fields or buttons do nothing.
- **Friend rows** (idea 44, `friend-row.mjs`): letter badge, a green ring when they trained today, and "Trained 2 h ago" / "Last workout 9 days ago". The server's friends list now carries `lastAt` (additive; old cached rows give null).
- **Takeaway lines on Progress** (idea 45): one sentence under the max chart, muscle weeks, workouts, volume, strength rate and consistency.
- **Test mode for draft builds** (`test-mode.mjs`): a `*.endgame-fitness-app.pages.dev` draft address opened with `?testmode=1` on an empty device gets a sample player, 12 workouts and 3 friends, device only. It never accepts the safety terms and can't switch on in the live app.
- **Spacing tokens** (idea 29): `--sp-1` to `--sp-8` on a 4/8 px grid.

### Changed
- **Rest timer pill** (idea 24): on a phone the running timer is fixed just above the tab bar.
- **Finish summary** (idea 26): one card and one Done; the "Next time" filler line is gone and "What we learned" folds.
- **Shimmer instead of Loading…** (idea 39) and **one empty-state pattern** (idea 40) in `core.mjs`.
- **Segmented buttons** (idea 43) for short choices in programming and nutrition settings.
- **Progress order** (idea 45): records and strength rate come right after the total, before the weekly recap.
- **Resume bar**: the floating Active workout bar stays off Home and the Workout page, which already carry End and Resume. On a landscape phone it had covered the Today card's buttons.

### Checked
- 1551 tests pass (14 new in `tests/gui-batch-4.test.mjs`). Layout checks on the draft build are listed in `Docs/STATUS.md`.

## [8.21.0] - 2026-12-26: Home screen endgame goal countdown and historical athlete percentile standing

### Added
- Home screen countdown notice (`Web/local-app/endgame-countdown.mjs`, wired right below the Today card in `app.mjs`, shipped in `scripts/build-web.mjs` and `sw.js`): shows **"X days until your goal of Y"** (or **"Endgame day: Y"** on day 0) with a motivating endgame message matched to how close the deadline is and a direct button to Goals, Nutrition, or Program.
- Deadline priority: explicit `peakDate`, active fat-loss/recomposition block end date (`views-nutrition.mjs` read-only `dietCountdown()`, respecting health safety rules), then current training block end date (`mesoPosition`).
- Historical athlete percentile standing (`Web/local-app/athlete-percentiles.mjs` + `Docs/ATHLETE_PERCENTILES.md`): saves published offline distributions (OpenPowerlifting raw full-power DOTS, RunRepeat 5K/10K/Half/Marathon, HYROX 2024–2025 Open, Strength Level 1RM BW ratios & bodyweight rep norms, and CDC/ACSM weekly aerobic minutes) and shows **"Top X% of \<goal\> athletes"** with the metric used and an unofficial-guide note whenever the player has real matching data.

## [8.20.0] - 2026-12-26: Opt-in in-depth training fatigue limiters and pause-position wording

### Added
- Opt-in **In-depth training** setting (`t.settings.inDepthTraining`, default off) right under **In-depth coaching** in Settings, synced across devices in `account-sync.mjs`.
- New pure module `Web/local-app/fatigue-limiters.mjs` (`canTrackFatigue`, `limiterOptions`, `classifyLimiter`, `exerciseRating`, `normalizeFatigue`, `formatFatigue`, `formatFatigueChip`, `analyzeFatigue`, `limiterPenalty`, `prescriptionAdjustment`, `fatigueChanges`), registered in `scripts/build-web.mjs` and `sw.js`.
- Post-exercise **"What fatigued?"** quick-select pills on folded `Done` cards (plus upgraded `limitForm` sheet with grouped muscle choices and RIR/RPE effort selector) so opted-in players record which muscle or systemic bottleneck fatigued to the logged RIR or RPE.

### Changed
- Backend programming adaptation: `smart-planner.mjs` `ranked` deprioritizes lifts repeatedly limited by non-target bottlenecks and favors low-back-friendly / lower-grip variations when flagged; `program-generator.mjs` `volumeTargets` gently scales weekly sets (down `0.9x` for over-fatigued target groups, up `1.1x` for bottlenecking synergists, strictly inside MRV caps; default output with no fatigue data stays unchanged); `program-model.mjs` `prescribeFull` adapts rest, RIR, reps, set trims, and hold-set-bump rules immediately while preserving existing strap/belt/breathing tips; `refreshFatigue` rebuilds on workout completion with the mesocycle week kept (`continueMeso: true`).
- Persistence & sync: `calendar.mjs` `partialDraft` and `account-sync.mjs` (`sessionsMeta.lifts` `lim`/`lf`, `port.settings.inDepthTraining`, `mergeCloudSessions`) preserve limiter and rating data; History detail displays `Fatigued: <muscle> (<rating>)`.
- Pause wording: removed pause-second numbers from `tempo.mjs`, `speed-guide.mjs`, `views-train.mjs` (`pauseChip`), and `exercise-guides.mjs` dip/toes-to-bar cues so lifts simply say **"Pause at the bottom"** or **"Pause at the top"**.

## [8.19.0] - 2026-12-26: Auto-Done on final rating, prescribed RIR/RPE presets, no Close button, partly-done draft restore, bodyweight squat incline angles

### Changed
- Live workout: clicking the RIR or RPE rating on the last remaining set of a movement also presses Done (folds the card into Done with Edit to reopen; `#excard-<id>` stays anchored; AMRAP stays open).
- Preset effort: every RIR/RPE button and exercise effort stepper now starts at the movement's prescribed number (`effort.mjs` `prescribedRpe`, `startRpe`, `stepEffort`, `syncSetEffort`; `program-model.mjs` `prescribeSetsRaw`, `boxSquatSets`, `dayPlan`; `ramp.mjs` RIR 5; `tools.mjs` `plannedSets`; `views-train.mjs` `startScheduled`, `effortStepper`, `compact-warm`, `addSet`; `views-checkin.mjs` `usePre`).
- Ending a workout: removed the Close button from the live workout header and the "Keep it for later" option from `exitChoices`, leaving Save (or Save as partly done), End without saving (or End workout), and Keep going.
- Save as partly done: saves uncompleted sets, weights, reps, ratings, notes, box height, assist tension, metric, limiter, and safety gear via `calendar.mjs` (`snapshotPartialDraft`, `cleanPartialDraft`, `applyPartialDraft`) and syncs them with `rpe`/`eff`/`note`/`box`/`as` in `account-sync.mjs`. Resuming via "Finish the Rest" restores saved values and shows an "Already logged earlier today" summary; History/Edit displays and preserves RIR/RPE ratings plus any "Saved for later" draft.
- Bodyweight & box squats: unloaded `Box Squats`, `Box Pistol Squats`, and `Chair Squat` replace the load column with a `BOX IN`/`BOX CM` box height column on each set row (`setSetBox`, synced forward and saved in `partialDraft`). `Bodyweight Squats`, `Pistol Squats`, `Sissy Squats`, `Freehand Jump Squat`, and bodyweight `Split Squats` / `Bulgarian Split Squats` replace the load column with a preset incline `ANGLE°` selector (`0° (flat)`, `5°`, `10°`, `15°`, `20°`, `25°`, `30°`, `35°`, `45°`, `60°`, preserving custom logged angles). Loaded barbell/dumbbell/kettlebell squats keep their load column. All angled bodyweight movements use the same preset incline dropdown.
- Swap button: exercise cards (and circuit blocks with swappable moves) now show a dedicated `Swap` button beside the menu instead of burying swaps in `More`. The Swap sheet includes **Easier or harder** ladder options (`stepRung`) at the top alongside substitutes and program swaps.
- Rest timer alert: set rests now end with a modest-volume 3-2-1 ding-ding-dong sound effect (`rest-timer.mjs` `REST_TICK_TONE`, `REST_DONE_TONE`, and 3-tone `ALERTS.set` fallback when a backgrounded tab jumps to 0).
- Previous performance matching: `tools.mjs` `lastPerformance` and `suggestion` now filter `Previous` sets to a similar rep range (`repBand`) when a target rep range is known, so heavy days only compare against similar low-rep sets and higher-rep days only compare against similar higher-rep sets.
- Legal, landing, and Community polish: refreshed `Legal/TERMS_OF_SERVICE.md` and `Legal/LEGAL_DISCLAIMER.md` for Endgame Fitness / Bates LLC (December 2026, explicit AI escape clause, self-rehab boundaries, zero emojis); added an upfront AI/Terms link in the landing hero; replaced raw `⋯` glyphs in `views-community.mjs` with `icons.mjs` `more` and aligned the bodyweight-sync banner text with the displayed leaderboard metrics.

## [8.16.0] - 2026-12-26: GUI batch 2: a calmer Home, one menu in the workout, warmer colours

Batch 2 of Daniel's 50 GUI ideas (`Docs/GUI_IDEAS.md`): ideas 2, 4, 5, 7, 8, 15, 19, 23, 30, 32, 37, 38, 42, 47, 49.

### Changed
- Home: a small "Welcome back" line replaces the big title, so the Today card leads. Only one setup banner shows at a time (terms, finish setup, save progress, a friend's invite, check your answers, pick a goal), the next once that one is done or dismissed. Cards follow one order on phones and a Mac: streak, food, water, check-in, sleep, weight, quests, recent workouts, achievements, community.
- The phone sub-tab strip fades at an edge that has more pages past it, and the Workouts page is "Workouts" in the strip as well as in its title.
- Every exercise row shows its sets x reps as a soft pill on the right (Workouts page, warm-ups, Today card).
- Live workout: Warm-ups done, Fold done and the layout switch moved into the More menu, so the header holds More, Close and Finish. The exercise card no longer repeats Find substitute and Swap a move beside the name; both stay in its menu.
- Sheet, alert and setup headings use the Forge display face.
- New players start on the warm orange colour and the colour picker lists the warm colours first. Existing players keep the colour they picked.
- Messages show as small cards with a green tick, or an amber warning sign when something didn't or can't happen.
- Every button and menu row shows a press (a slight shrink, or a darker shade under Reduce Motion).
- The dumbbell drawing is tilted with two chunky heads, so it no longer looks like the barbell.
- The rep up and down arrows are wider, and each one's touch area reaches past the reps box.
- The close buttons on three sheets now have a spoken name.

### Checked
- `npm test` passes, including the new `tests/gui-batch-2.test.mjs` (15). Not checked on a real phone or a Mac browser.

## [8.15.0] - 2026-12-26: A Today card on Home, and GUI batch 1

Daniel, Dec 26: "make a list of 50 gui adjustment ideas that would improve the usability, simplicity, and beauty of the app, to make it truly world class", then "when you're done i want you to start working on that list". The list and where each idea stands: `Docs/GUI_IDEAS.md`. This is batch 1 (ideas 1, 11, 12, 16, 18, 21, 31, 41).

### Added
- Home opens with a Today card: today's workout, its minutes, the first three exercises (warm-up drills left out) and one Start Workout button. On a rest day it shows the easy walk; when today is done it says so; when part is done it offers Finish the Rest; during a workout it shows Resume and End with a progress bar. It replaces the old "Workout in progress" banner.
- Undo: deleting a set, removing an exercise or skipping one shows a message with Undo for 6 seconds.
- A thin progress bar under the live workout's name (sets done of planned).

### Changed
- Workouts page: the day and its Start button come first. Log a Manual Workout, Start Recovery Session and the "Training with" line moved into one row under the day.
- The day header says the mesocycle week and RIR once; the repeated "Mesocycle week ... reps in reserve" caption under it is gone (the coach note still shows when there is one).
- The live workout uses the app's own icons for the exercise menu, the More menu, the fold arrow, the rep arrows, the delete crosses and the each-side hint, instead of text symbols that look different on every phone. Help text now says "menu (the three dots)".
- Weights, reps, timers, chips and tags use even-width digits, so numbers don't shift as they change.
- The player form shows the PIN box only once "Lock with a PIN" is ticked.

### Checked
- `npm test` passes, including the new `tests/today-card.test.mjs` (10). Not checked on a real phone or a Mac browser.

## [8.14.0] - 2026-12-26: The diet's end date, and what days over target cost

Daniel, Dec 26: "I want the end date to be visible for the diet on the nutrition screen and it needs to say based on 100% adherence and it needs to say to the user after every time they log excessive calories, this will set you back x days to the new date of y".

### Added
- In a fat-loss or recomposition block, the Nutrition tab's goal card shows when the block ends ("Ends Tue, Mar 23, 2027"), with the line "Based on 100% adherence: every day from here at your calorie target."
- Every log that takes the day over its calorie target says what it cost: "This will set you back 1.5 days, to the new date of Sat, Mar 20, 2027." It applies to logging a food, a planned food, a saved meal, the whole plan, a meal copied from yesterday, and a swap in the day's log. When a small overage leaves the rounded date where it was, it says so.
- The goal card also says how many days the days over target have added so far, and what today's overage costs.

### How it is worked out
- The block's planned deficit is days × the daily deficit (energy use minus the week's average target). Calories over a day's target cancel part of it, so the block needs that many more days: calories over ÷ daily deficit. The end date is the block's planned last day plus those days, rounded to whole days. Each day counts against the target and deficit it had on that day, kept with the day.
- Nothing changes for gain or maintenance blocks, in diet-break and time-off weeks, or when numbers are hidden. People whose health answers turn off numbers or streaks never see setbacks.



Item 2 of the 8.4.0 backend list ("workouts as rows"). Daniel, Dec 25: "you can't do it here?", when asked whether to build it here or leave it to his Mac session.

### Changed
- Each finished workout in an account's save is now kept as its own database row (`ef_workouts`, migration 0015), together with its check-in and timed-exercise notes. The rest of the save stays in `ef_state.data`. The app gets back exactly the save it sent, so nothing changes on screen.
- A save no longer grows with every workout, so years of history no longer run into the database's 2 MB limit on one value. A save only writes the workouts that are new or changed.
- Saves from before this release are read as they are, and the next save moves their workouts into rows. A save written by an older build after this release is also read whole, and the rows are brought in line at the next save. Deleting an account deletes its workout rows.

## [8.12.0] - 2026-12-25: Skipping the check-in asks again until you've trained

Daniel (Dec 18): "I pressed skip and now it's not popping up when I go to start my workout. if the user had not done any exercises of a workout the questionnaire should come up again." Built then as PR #136 (7.67.0) but never merged; rebuilt on 8.11.0.

### Changed
- A skipped before-workout check-in only counts for the day once exercises have been done. Skip it with nothing logged yet and the Quick check-in sheet comes up again at the next workout start. Answer it, or log a set, and it stops asking that day (later workouts still reuse the answers, as since 7.41.0). The Settings switch and the light-session exemption (Recovery Session, Steps Walk, Rehab) are unchanged. See `Docs/CHECKINS.md`.

## [8.11.0] - 2026-12-24: Easier and harder versions, warm-ups before heavy lifts, more variants, a speed for every lift

### Added
- Bodyweight and skill moves have easier and harder versions. Handstand push-up runs from wall push-ups through incline pike, pike and feet-elevated pike push-ups to wall and then freestanding handstand push-ups; push-ups, pull-ups, bodyweight rows, squats, split squats, hanging core, hamstring curls and glute bridges have their own steps.
- When most sets of a move end below the bottom of its rep range, the next workouts use the easier version until you hit the range. Two workouts in a row at the top of the range step it back up toward the move your program was built with.
- The exercise menu has Easier and Harder, which change this workout and every one after it. An easier version shows which move it is building back to.
- Power movements have other versions to pick from: dumbbell and kettlebell clean and jerks, single-arm and double dumbbell or kettlebell push presses, dumbbell and kettlebell snatches, sandbag clean and press, and more for the log, stones and carries. Each has a How To.
- Heavy lifts never start cold. Clean and jerks, snatches, strongman events and any loaded lift of 5 reps or fewer get warm-up sets above them; sets of 1 to 3 build up in five small jumps.
- Every exercise shows how fast to move: Slow, Medium, Fast, Explosive or Hold, with one plain line ("Lower under control, then drive up as fast as you can"). Power work is explosive, curls and raises are slow, holds are held, and the big lifts follow your top goal (strength and sport drive up fast; muscle, longevity and age 55+ stay controlled). It shows on the exercise card, the circuit card and in How To. The In-depth coaching "How to move" line uses the same speed.

### Changed
- Find Substitute and the circuit move swap show one straight list of the moves that fit. Searching every exercise is gone.
- The angle column shows only where the angle changes the exercise: incline, decline, wall and pike push-ups, rows under a bar or straps, incline and decline bench work and back extensions. Pull-ups, squats, dips and other moves no longer ask for one.

## [8.10.0] - 2026-12-24: Why each exercise is in your plan, and how to move

### Added
- With In-depth coaching on, every movement says why it was picked for your goal and your ranked priorities, for example "Picked for your #1 priority, building muscle, and your #2, getting stronger", with a plain line on what it does for them. Swapped-in and added movements get one too.
- Work that serves a lower-ranked priority says so and why it stays short. A movement that trains one of your focus areas names it.
- Warm-ups name the lift or main work they prepare you for.
- Every lift, hold, carry and circuit has a "How to move" line: whether to pause each rep and where, how fast to move, and whether to stop the set or keep going if you can't hold the pause or the pace.

## [8.9.1] - 2026-12-24: One Done button per exercise

### Changed
- The button that finishes a set now says Log (Log · 2 RIR, Log · RPE 7, or Log on the sets further down). Done is only the exercise's own button, which turns green once every set is logged.

## [8.9.0] - 2026-12-24: Short on Time

### Added
- **Short on Time** on the Workouts page, before you start a day. Pick how many minutes you have (15, 20, 30 or 45) and that day's workout is rebuilt to fit: the main lifts and their ramp-up sets stay, other lifts are paired so they share a rest, rests are shorter, the warm-up is shorter, and extras come back only if there is time. It shows what changed, and **Undo** puts the full workout back. Only that day changes, and only for today.

## [8.8.2] - 2026-12-24: Band lifts name a band, not your bodyweight

### Fixed
- Band lat pulldowns, rows, curls, pushdowns, raises, face pulls and any other band lift say to pick a band you could do the target reps left with, instead of saying your bodyweight is the load. Band-assisted pull-ups still count your bodyweight.

## [8.8.1] - 2026-12-24: Changing a set's rating keeps the timer running

### Fixed
- Taking a finished set back to change its RIR or RPE, then tapping Done again, leaves the rest timer running where it was instead of starting it over.
- A set rated a second time is not counted twice toward reps, volume or XP.

## [8.8.0] - 2026-12-24: Reps left on every lift, plus and minus effort buttons, weights you own

### Changed
- Every exercise that has reps is finished with reps left (RIR), including accessories, warm-up and mobility drills counted in reps, rehab moves and exercises you add yourself. Timed work, cardio and conditioning blocks keep RPE.
- How hard a set was is always picked with minus and plus buttons and a Done button between them. There are no drop-down menus.
- An exercise's Done button turns green and pulses gently once every set is finished. It stays still when reduced motion is on.
- Setup asks for your heaviest dumbbells.

### Fixed
- Dumbbell, kettlebell and ball weights never go above the heaviest you own, including lifts you swapped in from the full library. When the heaviest is too light, the set gets more reps and a slow lowering.
- Finishing a set with the Done button keeps the page where it was.

## [8.7.0] - 2026-12-24: Ease an injury back in, and RPE keeps your place

### Added
- Each protected body area in the injury and pain guide has **Ease Back In** beside **Cancel Protection**. Its usual lifts come back lighter and build up each week: beginners start at 60% and add 10% a week (about 4 weeks), intermediate 70% and 10% (about 3), advanced 70% and 15% (about 2), competitors 80% and 20% (about 1). A check-in or pain log of 5 out of 10 or more steps back to lighter work.

### Fixed
- Picking how hard a set was (RPE) keeps the set where it was on screen instead of moving the page.

## [8.6.0] - 2026-12-24: Cancel injury protection

### Added
- The injury and pain guide lists what your program is protecting (a marked injury, a rehab plan, a lift held or eased after pain) and lets you cancel any of it, or all of it, after a confirmation. Pain you log afterwards counts again.

## [8.5.0] - 2026-12-24: Short sessions built as pairs, and what a lift was picked over

### Added
- Sessions of 30 minutes or less are built as paired sets: two lifts that do not compete are done back to back, then you rest. Every lift has two sets or more, and a whole lift is left out before any lift drops to one set.
- A short session warms up with what it is about to lift: two drills for the first pair's joints, ramp-up sets of its first lift and a shorter ramp for that lift's partner. The easy cardio stays from 55 and when something is sore, unless rehab moves already open the day.
- In-depth coaching says what a lift was picked over and why (an injury, a pain stop, your joints, today's reps, the week's joint limits), who a lift is paired with, and which lifts a day left out to fit its time.
- The Program screen names each paired lift's partner.

### Changed
- A lift that was picked for a day and then left out for time no longer counts against the week's joint limits, so another day can use it.
- A reason above a movement is three sentences at most.
- Saved programs rebuild once with these rules.

### Fixed
- A 20-minute day could hold three lifts of one set each.

## [8.4.0] - 2026-12-24: A faster Community, a word check on names and groups, limits on writes, a sturdier server

### Added
- A word check on the name other players see, on a group's name and on its motto. A first name from the sign-in that fails it shows as "Player" and four characters. A group already listed with such a word leaves the open list.
- Limits on how often one account can change its name, send friend requests, start or change groups, block, update its profile and save. They sit far above ordinary use.
- A report keeps the name the reporter saw. The name is removed from the report when that account is deleted.
- `npm run moderate`: pause an account, set aside its reports, or reset and hold its name (`Docs/MODERATION.md`).
- `npm run sweep`: the 3,000-program check of the program generator. A 400-program run is part of `npm test`.
- A fault on the server comes with a reference the player can quote. The same reference is in the server log.

### Changed
- Friends, the feed and the leaderboards read one stored row for each player instead of every player's whole training history. The row is worked out again when that player's save, bodyweight or week changes.
- The server refuses a device's old copy of a deleted account, whichever version of the app sends it.
- The food diary's size is kept as rows change, not added up on every save.
- Accounts with no raid reward no longer read the raid tables, and old duels are looked for once.
- A group refusal reads in plain words ("Pick a different name.").

### Fixed
- Two accounts using the same pain entry id: the second entry was dropped without a word.
- A fault inside the server whose message contained "Invalid" was shown to the player as their mistake, and nothing was logged.

## [8.3.0] - 2026-12-22: First names only, a deleted account stays deleted, limits on every day of training, In-depth coaching

### Added
- "Name other players see" on Community and in Settings. Leaderboards, the feed, friends and groups show your first name, or a name you choose (2 to 24 characters). Your full account name and your account picture are never shown to other players.
- In-depth coaching (Settings, off by default): the reason above each movement in your workouts and above each food in your meal plan.
- Every day of a program has a ceiling: total sets, sets for one muscle, and number of lifts. One lift has a ceiling of sets in every week of the mesocycle. The main session never passes two hours.
- Under 18 is its own tier: lifts with weight on them stay at 6 reps or more (8 under 16), two reps in reserve, no all-out builds.
- A sore rib that is being held keeps out what loads it (presses, push-ups, dips, pull-ups, pulldowns, twisting and hard intervals) and leaves leg work, easy cardio and light arm work.

### Changed
- A deleted account is never restored. Its player leaves this device at once and every other device the next time it opens. Signing in again starts from nothing.
- Players who blocked or reported a member still have them blocked, and the reports still count, when that member deletes their account and comes back.
- Pain rules read the kind of pain and the set it came on. Bone or nerve pain at 4 or more stops a lift the first time. Muscle pain, or pain that only came on in the third set or later, stops it the third time instead of the second.
- Sessions under half an hour hold no add-on blocks, so the minutes go to lifting. A lift left with one set is built back to two or folded into another lift.
- From 55, when no joint-friendly lift exists for a muscle, the gentlest allowed lift is used at 8 reps or more instead of leaving the muscle out.
- "Not covered this week" says when no lift fits your injuries and equipment, and no longer reports a shortfall of less than half a set.
- Gold marks on the light theme are darker so they can be seen. The symbol on a peach player badge is dark.
- Saved programs rebuild once with these rules.

### Fixed
- Community showed the account picture and the full account name.
- Report in a friend's menu did nothing.
- Text typed into a box that is read when you press its button (a name, a friend code, DELETE) was wiped when the screen redrew by itself, and the button then sent the old value.
- A program could hold a day of 90 sets or a session of four hours when every limit was switched off.
- A ramp week could give a lift more sets than its ceiling.

## [8.2.0] - 2026-12-22: Done, partly done and not done; pain by kind and by set

### Added
- A workout saved with planned sets left is partly done, with the count ("Partly done · 9 of 14 sets"), on Workouts, Program, Home, the calendar and History.
- "Finish the Rest" on a workout partly done today loads only the sets still to do. Finishing them makes the workout done.
- Pain entries can say what kind of pain it was (muscle, joint, bone, nerve) and which set it came on. The pain plan adds a paragraph for the kind.
- "Ribs or chest wall" is its own pain area, apart from "Chest (pressure or tightness)".

### Changed
- Finish with planned sets still open asks first and says the workout will be saved as partly done. Keep going is one tap.
- The summary says "Saved as partly done" instead of "Workout complete" when sets were left.
- Logging pain in a workout no longer skips anything unless you say so. You choose: keep going, stop this exercise here, or stop it and swap or skip what loads the same area. A twinge starts on keep going; severe pain and chest pressure start on stop.

### Fixed
- Every screen except the calendar showed a workout as Done when it was finished early.
- The pain sheet opened on "Chest" for pressing lifts, which gave the stop-everything advice for a sore chest muscle or rib.
- An exercise the app folded away for a pain stop no longer makes the workout read as partly done.
- Pain logged on an exercise with a very long name now shows under that exercise.

## [8.1.0] - 2026-12-22: Weekly minimums first, nutrition aims, a safer Community

### Added
- Nutrition: rank other aims beside your main goal (fuel my training, heart health, steady energy, easier digestion, healthy ageing). Each one adjusts your targets and your goal card says how.
- When food and training pull in different directions, such as cutting while training to build muscle, the goal card says so and how it was settled.
- Name what comes after a cut. It takes over by itself when you reach your goal weight.
- While you are logging a cut, your training holds its sets steady instead of adding more. Weights stay heavy. You can turn this off under Nutrition settings, Goal.
- Group owners can remove a member and make a new invite code. Open groups can be reported.

### Changed
- Programs put every muscle's weekly minimum first. A week that would leave one short is rebuilt, using the day's spare minutes before anything is cut.
- All-out and Max time sessions use the whole day you give them when you train twice a day.
- Colours were checked for contrast in light and dark, and the ones that were hard to read were fixed.

### Fixed
- Ticking a set no longer sends the page back up to an exercise you left undone.
- You can change reps in reserve on the first set of every exercise.
- Only you see the weight you moved in a workout. Friends see sets and records.
- A workout dated in the future no longer sits at the top of the feed, and one person can no longer fill it.
- A week's leaderboard score counts at most seven days.
- The AI coach limit holds however the request is routed.
- A full food diary can still be trimmed, and a refused pain entry no longer blocks the ones after it.

## [8.0.0] - 2026-12-22: New look, rehab you can run yourself, smarter programs

### Added
- Rehab: pick a sore joint, answer four questions, and get a four-stage plan with its own short sessions. Your program trains everything else and brings your lifts back as the joint settles. Severe new pain or a danger sign means "see a clinician first", with no exercises.
- New terms, in plain words: Endgame is built with AI. It is not a coach, doctor, physical therapist or nutritionist, and you train at your own risk. Everyone is asked to agree again.
- Recent weigh-ins, with a way to remove a mistyped one, and a question before a weigh-in that is far off your last.
- A place to record that a clinician reviewed your eating plan, when a calorie cut needs one.
- "None of these yet" for bodyweight skills, and one save bar on Equipment that appears only when you changed something.

### Changed
- A redesign of every page. The tabs and menus are where they were.
- Screens say less, in plainer words.
- Weights move at a steady pace. Finishing every set no longer leads to repeated 10% cuts, and short-rest sets add reps before weight.
- Max time and All-out programs fill the time you give them.
- Your calorie target moves in small steps, at most 250 calories at a weekly review, and long diets get planned breaks.
- The meal planner hits your targets on every eating style and leaves out portions too small to serve.
- Your age moves on by itself each year.

### Fixed
- Programs only use a bench, rack, landmine or pull-up bar you have.
- Warm-ups match the lifts in the session, big lifts come first, and nothing is listed twice.
- Schedules such as 2 days on, 1 off stay inside weekly limits.
- Ordinary oats are kept out when you avoid gluten. Gluten-free oats are fine.
- Food logged on two devices on the same day is kept from both.
- Hero progress, talents and the household PIN are saved with your account. Imported workouts earn no XP. People you blocked, or who blocked you, no longer see each other.
- Clock changes no longer shift rest days, mark days as missed or skip a deload.
- "62,5" is read as 62.5, and times over an hour are read correctly.

## [7.101.0] - 2026-12-22: Swap any food

### Added
- Swap, next to every food in your meal plan and your food diary. Pick protein, carbs or fat; the foods people usually eat at that meal come first, then the ones you log there yourself. The amount is worked out for you, in eggs, slices and cups where that makes sense.

### Changed
- One nutrition goal card in place of two, and "How this was worked out" says each thing once.

### Fixed
- Food rules now catch foods whose name does not say what is in them. With a milk allergy: mozzarella, parmesan, queso, alfredo and pizza. Also more fish and shellfish for vegetarian and vegan, flour for gluten, and dishes such as pancakes (egg), paella (shellfish) and Snickers (peanut, milk). Always read the label.

## [7.100.2] - 2026-12-22: Your account saves again

### Fixed
- Signed in on endgamefitness.app, nothing was saved to your account: workouts, answers, food and friends stayed on the device. Everything waiting on your device is saved the next time you open the app.
- A phone that was offline takes newer changes from your account before it uploads its own, so it no longer brings back old answers or deleted workouts.
- On a shared device, only the account's own player is saved to the account. Settings has a button to choose a different player.
- An account without a name is shown as "Player" and four characters, never as an email address.
- The leaderboard shows other players' scores and records only. Turning off Public profile now takes you off the public leaderboard.

### Added
- Delete My Endgame Account, in Settings under Player.

## [7.100.1] - 2026-12-22: One nutrition goal, not two

### Fixed
- The goal card shows the block your food is actually set for. When the app's fresh pick disagrees, it is offered as a switch with its reason, never as a second headline.

## [7.100.0] - 2026-12-22: Your nutrition goal, off-plan flags, plans that work around eating

### Added
- Your nutrition goal is its own goal on the Nutrition page, separate from your training goal: train for strength while cutting, or any mix. The pick explains itself and shows what comes next; changing it rebuilds the block and targets.
- Logging a food that pushes calories, fat or carbs over the plan says so on the spot, with an amount that fits or another meal that has room.
- The meal plan works around what is already eaten: logged meals stay, and the rest of the day re-plans from what is left, automatically after an off-plan log too.

## [7.99.0] - 2026-12-22: Home check-in and sleep, app-chosen food goal, dressed-up Consistency

### Added
- Home has the daily check-in (steps, hunger, energy, mood) and the sleep log with its estimate. Water offers 12 and 16 fl oz (350 and 500 ml) quick-adds.
- The Consistency weekly quest shows seven day-dots for the week plus its claim row.

### Changed
- Nutrition goals are chosen by the app: the recommendation names the training and body figures behind it, and the old "no goal picked yet" line is gone. The block page already showed the long-term roadmap.
- The effort menu uses effort words (RPE 8 — hard) where there are no reps to count: holds, carries and timed lifts. Weighted lifts keep the RIR stepper.
- A priorities-built program is called a Custom program, with a clear Intensity label.
- Equipment lives under Settings, on desktop and phone.

## [7.98.0] - 2026-12-22: Guided rehab plans for sore joints

### Added
- A sore joint (shoulder, elbow, wrist, neck, low back, hip, knee or ankle) can now become a guided rehab plan: three questions, then four stages of gentle moves that open lifting days, with the usual lifts coming back lighter at the last stage. Start from Settings > Injury and pain guide, the pain plan sheet, or the Program page banner.
- The Program page has a Rehab section per plan: today's moves with doses, what moves the plan on, a 0-to-10 soreness log after rehab, and ending the plan. Red flags stop the intake and say to see a clinician first; nothing rebuilds until a plan starts.

### Changed
- Skill drills carry exactly their LADDER blocked areas; word matching stays off drill names.
- Saved programs rebuild once for the new training (model 22).

## [7.97.6] - 2026-12-22: Home tab, weekly check-in moves to Home, save-a-meal moves to Log food

### Changed
- The Dashboard tab and page are now called Home everywhere.
- The weekly body check-in (waist tape or photo) moved out of the Nutrition page onto Home: one card, once a week from Sunday midnight. A saved waist measurement or photo check-in clears it; the body-fat estimate shows on the Nutrition page.
- Naming and re-logging a saved meal moved into the Log food card; the Meals today card is just the diary.
- The phone tab bar no longer puts an orange bar over the dragon Home logo.

## [7.97.6] - 2026-12-22: Home tab, weekly check-in moves to Home, save-a-meal moves to Log food

### Changed
- The Dashboard tab and page are now called Home everywhere.
- The weekly body check-in (waist tape or photo) moved out of the Nutrition page onto Home: one card, once a week from Sunday midnight. A saved waist measurement or photo check-in clears it; the body-fat estimate shows on the Nutrition page. With no Health check answered, the card says so and opens it instead of hiding silently.
- Naming and re-logging a saved meal moved into the Log food card; the Meals today card is just the diary.
- The phone tab bar no longer puts an orange bar over the dragon Home logo.

## [7.97.5] - 2026-12-21: Days before the diary began are never misses

### Fixed
- The 7-day strip showed red miss dots for days before the user ever logged, and a new diary could read as over target. Days before the first logged day are hollow dots now: never a miss, never counted as over target.
- The Terms page is included in the web build (it returned a 404 because the build allowlist did not ship it).

## [7.97.4] - 2026-12-21: Terms of use with the AI and no-liability clauses

### Added
- A Terms of use page (Settings, the footer, the privacy page): training, coaching notes and nutrition are generated by software, not a human coach, doctor or nutritionist; no professional relationship; training risks are yours; liability released; under 18s use it with a parent or guardian.
- The first onboarding screen now says the same up front and links the full Terms.

## [7.97.3] - 2026-12-21: Safety modes hide numbers everywhere; photo check-in rebuilt

### Fixed
- People whose health answers turn numbers off (an eating-disorder history, or under 18) still saw calories in the food diary table, search results and day totals, a photo check-in that saved a body-fat estimate, and a weigh-in card on the dashboard. Every number, the photo check-in, body measurements and weigh-ins now follow the safety verdict on every screen, including the Weight Trend tool. Adults outside those modes keep the full screens.
- The in-use safety monitors never ran: logging far below the calorie floor all week, losing weight too fast, and a crash in the first days of a cut now warn or pause the deficit at maintenance for at least 14 days, then lift on their own when the trigger clears.
- The gluten (and wheat) food filter let ordinary wheat foods through because their names never say "wheat": white bread, bagels, pizza, pasta and beer now match. Gluten-free foods still pass.
- A brand-new food diary showed a "365-day miss streak". The streak now counts only back to the first day logged.
- Waist measurements entered in Nutrition settings are saved as dated check-ins, so the waist trend has a history.

### Changed
- The photo check-in moved to the bottom of the Nutrition page, with specific instructions for the front and side photos (framing, distance, clothing, posture). Marking opens full screen so taps land where you mean them, with Undo and Start over.
- From Sunday midnight, the dashboard shows a weekly check-in card asking for a waist measurement or a photo check-in (photos every 3 weeks). Logging either one that week clears the card; it returns the next Sunday.

- Opening one Nutrition settings group now closes the other at once. Two groups could stay open until the next save, and that save collapsed one and threw the page to a different spot.
- Tapping a settings control keeps it under your finger: the redraw no longer lets the page jump after a save (Eating pattern, extra trackers, drinks unit and the rest).
- A custom program shows all seven of your priorities, most important first, everywhere the program is described (Settings summary, Program page, Why this program, dashboard). The builder already weighted all seven; only the top-three display was wrong.
- The two meal-plan toggles now say what they do: Preview shows a suggested day without logging anything, Log automatically fills empty days at sign-in.
- "Show me" calories-and-protein or no-numbers hides the extra-things-to-track list, and the Today card shows no fiber, limit or alcohol extras then.
## [7.97.2] - 2026-12-21: The Health check saves every answer

### Fixed
- Ticking a condition or medicine in the Health check (insulin, kidney disease, blood-pressure medicine, GLP-1 and the rest) was dropped, so calorie and protein targets were set as if it had not been ticked. It is saved now and the matching safety rules apply. Anyone who ticked one before needs to tick it again.
- Time off dates in Nutrition settings are saved.
- The sodium limit is hidden for people whose conditions or medicines make a general limit unsafe.

## [7.97.1] - 2026-12-21: Rating a set works again

### Fixed
- The minus and plus buttons that rate a set, and the arrows on the reps box, did nothing when tapped. They were registered as form-change handlers instead of click handlers.
- Minus and plus now only change the number. The button between them ("Done · 2 RIR") finishes the set.
- On a Mac or tablet every set sits on one line. The rating no longer drops under the set number, on bodyweight and cardio exercises included.
- Timed work no longer asks for reps in reserve. Planks and carries show a target RPE; cardio and stretches show none.

### Added
- `tests/live-controls.test.mjs`: every button and field drawn anywhere in the app must have a working handler.

## [7.97.0] - 2026-12-21: Swap a planned food

Daniel: when the plan recommends a food you don't have, each planned row gets a Swap button beside its Log button.

### Added
- Every meal-plan row has Swap to its right: one tap replaces it with something else that fits the same slot (same protein/carb/fat role, closest calories, sized to the row), never a food already in the plan and never a blocked food. Says what it swapped; auto-plan rows promote to a manual plan so the swap sticks.

## [7.96.0] - 2026-12-21: Self-saving settings, grams or servings, ounces, subscription fill

Daniel: nutrition settings should save themselves with buttons instead of dropdowns; amounts should list in grams when picked and servings otherwise; water in ounces; every macro its own color; and the meal plan should fill the log itself each day.

### Added
- Nutrition settings save as each control changes: no save button anywhere. Every dropdown is a segmented button group now, and an opened settings group stays open across renders and tab visits.
- Amounts shown as: Servings (default, with standard measures) or Grams (with the serving beside it). Serving labels attach at log time; the plan labels exact serving matches.
- Water defaults to fluid ounces with 8 fl oz steps; protein, fat, carbs and fiber each have their own bar color.
- Meal-plan subscription (opt in, Meals group): each untouched day fills itself from the current targets at sign-in. Started days are never overwritten, and a second sign-in never duplicates.

## [7.95.0] - 2026-12-21: Intensity-led builder, 10-year achievements, photo check-in, home water

Daniel: training intensity belongs at the top of Build Your Program and should lock what it takes over; achievements should take ~10 years to max out with goal-specific branches; the photo body-fat estimate needs to exist on Mac and never store photos; water belongs on Home with a goal-based prescription; the planner must say why it comes back empty.

### Added
- Training intensity opens Build Your Program (and onboarding's schedule step): Maximum locks its two schedule fields (4 sessions a day, no daily cap — the engine already enforced this), and the Program tab heading names the intensity. All-out (hardest sessions in your days and time) vs Maximum (fastest progress) is spelled out.
- Achievements run to ten years: tiered families for sessions (to 2,500), volume (to 5M kg), records, friends, kudos and weeks trained (to 520), plus Contender/Challenger/Master branches for all twelve goal kinds. Legacy ids carry over; DOTS achievements are retired for earners and gone for everyone else.
- Photo check-in on Nutrition: front + side photos, tap four marks on each, get a waist-to-height and a photo-range body-fat estimate. Photos show once for marking and are never stored, uploaded or synced — only the numbers are kept, and only when saved.
- Water lives on Home only: a filling cup with +250 ml buttons and a prescription (training days run 500 ml higher, active fat-loss or building phases 250 ml higher). The Nutrition tab points to it.
- Meal plans can pre-build themselves: opt in under Settings → Nutrition → Meals and each day plans from the current targets until a manual build replaces it, with a Log-the-whole-day button.
- Copy yesterday per meal: each empty meal offers the same meal from the day before, logged exactly as it was.
- Miss streak: days missing any named meal count as over target for fat and carbs, shown as a 7-day strip with a running count.
- The Today card shows protein, fat and carbs beside the calorie ring; Progress has a Total section, the 12-month calendar under the recap, and cards with nothing to show sink to the bottom; fitness tools each have their own color; band loads read as LB/KG tension; the current set glows across its whole row.

### Fixed
- Building a plan with calories but no protein target says so instead of blaming food rules; an empty plan names the rules blocking the most foods.
- The builder selection freeze does not reproduce: every control in Build Your Program answers, locked or open as the intensity dictates.

## [7.94.0] - 2026-12-21: App-pick nutrition defaults, full-ranking programming, groups, public board

Daniel: nutrition settings show a grey footer glitch and should use the app's recommended defaults with a goal-specific eating pattern; the whole custom goal ordering should shape programming, not just the top 3; take the word guild out everywhere; the leaderboard needs a public tab and no this-device tab.

### Added
- Eating pattern defaults to "App's pick for my goal": higher protein while building muscle or dieting, a balanced split otherwise. Fresh installs start on the app's recommended settings throughout.
- Every ranked goal now shapes the program: all seven priorities propose week templates, rank 4 earns a finisher or power block, metcon flavor considers the whole conditioning trio, and coverage flags call out any goal with a real share of the ranking that the week covers lightly.
- The leaderboard has a Public tab: the week's top 50 trainers plus your own rank wherever it lands. The on-device board is gone; signed-out visitors get a sign-in prompt.
- Groups replace guilds everywhere: section, tabs, feed, achievements, talents, invites, API routes (`group/*`), and the database tables (migration 0010 renames them in place, keeping members, codes and roles). Old saves map guild ids to group ids on load.

### Fixed
- The nutrition settings footer no longer renders a large grey block: a global rule keeps `hidden` inputs out of layout.
- The migration runner now supports table/column renames and drop-if-exists (guarded to `ef_` objects like every other statement) with same-file rename awareness, and the server test shims prepare queries lazily like D1 does.

## [7.93.13] - 2026-12-21: Stretch timers, rehab-first days, cardio metric

Daniel: World's Greatest Stretch needs a timer per side and no RPE; rehab should outrank goals and open the day; cardio needs an editable done state and one logged variable.

### Added
- World's Greatest Stretch is now two 30-second timed holds (one per side) with a Done button instead of an RPE menu. All stretches and holds (mobility, stability, balance) finish with Done — never a rating — while pain logging stays available.
- Coming back from an injury, gentle rehab drills open every lifting day ahead of the programming: they are picked for the injured area, never trimmed for goal fit, and never load the injury.
- Every cardio block logs one variable — distance, steps, calories, or average heart rate — picked with the Track menu. The pick carries to next time and is stored on the session as the signal future programming reads.

### Fixed
- Finishing a cardio block says so ("done — tap any value to fix it"), and editing any value stops the save countdown so a late BPM or mileage never gets locked out.

## [7.93.12] - 2026-12-21: Per-exercise notes, general pain, superset rest + scroll

Daniel: every exercise needs a notes box that carries over; headaches, abdomen pain and chest pain need their own programming; finishing a superset exercise should scroll onward; a folded card with sets left still needs its rest timer.

### Added
- Every exercise card has a notes box. Typing a note remembers it; the next session starts with last time's note already filled in.
- General pain: Abdomen and Chest join Head as loggable areas with different programming. Abdomen keeps out bracing lifts (squats, deadlifts, pressing, rows, pull-ups, carries, direct core) and keeps supported machines. Chest keeps out everything above a light effort (light arms, calves, gentle core, easy walks stay) and the pain plan says to stop and get checked. Both surface in check-ins, the pain log, and the injuries question.
- The next box scrolls into view when it sits in another exercise, so finishing a superset movement brings the partner up.

### Fixed
- Rest timers no longer skip a folded-away exercise: collapsing a card is not finishing it, so added sets and unfinished sets still get their breaks. Only skipped exercises are left out.

## [7.93.11] - 2026-12-21: Done button, responsive loads, limiter log, stiff-legged naming

Daniel: exercises should not auto-close (a Done button instead); missing reps should reprogram the lift lighter and overshooting should push it heavier; log what muscle gave out first for a next-time equipment fix; the Romanian deadlift should read as the stiff-legged deadlift.

### Added
- Each exercise now ends with a Done button (enabled once every set is logged) instead of folding itself away when the last set is ticked.
- Missed reps reprogram the lift: a set under the range drops the load a step so the range is hittable (bodyweight holds, nothing lighter to go to), missed sets also trim a set, and blowing past the top of the range on every set loads two steps up. The coach note spells out each change.
- "What gave out…" in the exercise menu logs the limiting muscle. Nothing changes that day; the next time the lift is programmed the coach note suggests the fix (forearms → straps, lower back → belt, breathing → longer rests). A fresh log without a limiter clears the old one.

### Fixed
- Romanian deadlifts display as stiff-legged deadlifts (barbell and dumbbell) everywhere — workout, program, swaps — while programming, history, and How-To guides keep working under the old keys via aliases.

## [7.93.10] - 2026-12-21: Pause or no pause on every lift

Daniel: speeds and pauses should be programmed for each exercise, kept simple — just pause or no pause.

### Added
- Every rep-based lift is now programmed pause or no pause (`pauseFor`): dead-stop work (deadlifts, trap bar, box and paused squats) always pauses, Olympic and ballistic work (snatch, clean, jerk, push press, swings, slams, jumps) never does, and everything else pauses only when the goal is building muscle. A "Pause each rep" chip shows in the exercise header; swaps re-program it with the new lift.

## [7.93.9] - 2026-12-21: Lighter swaps get higher reps

Daniel: switching Romanian deadlifts from the 125 lb barbell to the 50s kept the same reps, so the lighter set did far less work.

### Fixed
- Substitute, program-swap, and implement-switch paths now prescribe through `prescribeSwap`: when the new total load (dumbbells count per hand) lands 5%+ lighter, the rep range scales up to hold the work constant (8–12 becomes 10–15 for 125 → 2×50), capped at 30 reps and 2× scaling, with the change spelled out in the coach note. High-rep schemes are left alone.

## [7.93.8] - 2026-12-21: Log the angle on bodyweight sets

Daniel: the coach note says to "make the angle harder" on bodyweight squats, but there was nowhere to enter it.

### Added
- Bodyweight sets have an ANGLE° box next to reps (0–90, optional). It saves with the set, shows on the previous-set chip (`45×10 @20°`), carries forward like weight does, survives program rebuilds, and syncs to the account. Later unticked sets follow one edit, same as weight.

## [7.93.7] - 2026-12-21: Psyllium husk seed; your spelling outranks the spell-checker

Daniel: searching "psyllium husk" showed hush puppies and nothing else.

### Fixed
- Added the missing Psyllium husk seed (1 tbsp, 9 g), so the exact food ranks first instead of only the fuzzier table hits.
- The full-table search now leads with the typed words and lets the spelling correction fill in after them, instead of searching the corrected words ("hush") alone. No typed hits reads exactly as before.

## [7.93.6] - 2026-12-21: Olympic lifts get first-session load estimates

Daniel, mid-workout: "Power Snatch started at 45 pounds and it wants me to continue using 45 pounds for the whole five sets."

### Fixed
- No load rule matched snatches, cleans, jerks or push presses, so there was never an estimate behind them. They now estimate from the deadlift e1RM (snatch 0.55, clean 0.7, jerk 0.75; push press 0.75 of bench), placed ahead of the generic squat/press rules so "Squat Snatch" reads as a snatch. Classic lifts read exactly as before.

## [7.93.5] - 2026-12-21: Practice set programs its reps; one RIR control; Mac-sized menus

Daniel: "Warm-up: Practice Set of Bodyweight Squats (1 easy set at half your reps) this doesn't actually program a number of reps for me" + "exercises that have reps don't need a timer" + "it doesn't need a separate RPE and RIR input" + "on the mac the RPE button is massive".

### Fixed
- The practice set now programs "1 easy set of N reps" — half the first lift's working reps, minimum 3 — as one rep-based set, so it shows reps and no timer. (It used to inherit the warm-up's timed tracking, which is also why a timer button appeared on a rep exercise.)
- Rep-based lifts and power work rate with a single RIR stepper (− / + finishes the set, first tap starts at 2) instead of a separate drop-down; the RPE menu stays only where reps don't exist (cardio, distance, calories). The finished pill still takes a rating back.
- The effort menus no longer sprawl full-width on desktop: capped at 300 px on fine-pointer screens.

## [7.93.4] - 2026-12-21: Finished sets show the RPE they were rated with

Daniel: "using RIR in RPE ratings doesn't make sense for cardio or distance or cals."

### Fixed
- A set rated on the RPE menu (cardio, distance, calorie work) now reads "RPE 8" on its finished pill instead of "2 RIR". The rating is stored both ways — the picked RPE for display, reps in reserve for the readiness and coaching math — so older saves and every downstream calculation read exactly as before. Rep-based lifts still rate and read RIR.

## [7.93.3] - 2026-12-21: Launch logo without the ember underline

Daniel: "when the logo loads upon first launch on mobile, it has a orange underline that i don't want".

### Fixed
- `scripts/make-app-icons.py` no longer draws the ember rule bar under the dragon; all home-screen icons and iPhone launch screens regenerated without it (glow stays). Verified by scanning the new PNGs for ember-colored runs.

## [7.93.2] - 2026-12-21: Minimum and light training intensities; all-out vs maximum spelled out

Daniel: "we need to make a few different minimum and balanced options. and what's the difference between all out and maximum?"

### Added
- Two low rungs on the intensity ladder: Minimum (smallest dose that still progresses — MEV-floor volume, a set off per move, a rep easier) and Light (three-fifths of the way to balanced volume, balanced effort and caps) for easy and busy weeks. Balanced, max time and all-out read exactly as before, so saved programs do not rebuild (fingerprint unchanged, no model bump).
- Labels now say the difference plainly: All-out is the hardest single sessions within your schedule; Maximum runs all-out sessions as often as recovery allows (up to 4 a day, no time cap) — the fastest progress. 4 new tests; the modes form a full ladder: minimum <= light <= balanced <= max time <= all-out <= maximum.

## [7.93.1] - 2026-12-20: Food search ranks by relevance; diary file imports add without wiping settings

Daniel: "it doesn't seem to rank results by relevance, like it did in portion daily" — "kirkland protein bar" matched nothing, because search needed one contiguous substring ("Protein Bar, Kirkland Signature" never contains it).

### Fixed
- `N.foodScore`/`N.searchFoods`: every query word must hit, in any order; exact-phrase beats words-in-order beats scattered words, whole-word beats mid-word, shorter names win ties. "kirkland protein bar" now opens with the Kirkland seed. Same `{ food, check }` rows plus `score`, best first.
- Diary file imports (`Import food diary file`) add log rows and keep your settings here; previously the file's settings replaced them, so importing a small breakfast file would have wiped targets. Fresh diaries still take the file's settings.

### Added
- `Docs/NUTRITION.md` follow-ups note the next step: serving labels on diary rows.

## [7.93.0] - 2026-12-20: Servings first in food search, with Daniel's breakfast seeds

Daniel: "trying to log it in endgamefitness.app … it should default to serving sizes as the primary quantity as well. not grams." Plus the Kirkland protein bar had no entry at all.

### Added
- Search results with a labeled serving now lead with it: the row shows "1 bar (60 g)" with serving macros and the primary button logs one serving. The grams box stays for custom amounts, and weight-only foods read exactly as before. `N.servingOf`/`N.defaultAmount` (both exported for tests) pick the serving; entries still store grams so cloud sync, saved meals and the Portion Daily import read unchanged.
- Five seed foods: Kirkland Signature protein bar (1 bar, 190 kcal, 21 g protein), Quest protein bar, canned coconut milk (1/4 cup servings, so 150 g is 2.5 servings), homemade peanut-butter cookie and hazelnut chocolate treat (values are common figures, not label data).

### Fixed
- "kirkland" and "quest" previously matched no food — only the search vocabulary knew those words.

## [7.92.0] - 2026-12-19: A manual workout counts for what is in it

Before this, any manual workout ticked off the whole day, whatever it was.

### Changed
- Manual and off-plan work is measured (cardio, intervals, mobility, sets per muscle group) and matched to each of today's sessions. The Workouts page and the finish screen show what is done and what is left.
- A day is finished only when its main work is covered: 70% of the lifting sets and the cardio. A walk or hike covers easy cardio, never lifting or intervals.
- Starting a session loads only what is left: covered cardio and lifts are left out, part-done lifts load the remaining sets.
- A day ticked off by the old rule today is opened again if the work does not cover it.

### Added
- Hiking, outdoor walking, running and cycling, and swimming in the exercise search. Cardio logged without a time can be given one.

### Fixed
- A custom "Hike" or "Walk" asked for weight and reps instead of time.
- Rows and farmer's walks with weight were counted as cardio.

## [7.91.0] - 2026-12-19: Your food data follows your account

Before this, only training synced; food data stayed on one device.

### Added
- Signed in, the food diary, rules, settings, health answers, weigh-ins, saved meals and nutrition plan are saved to the Google or Apple account and follow it between devices. Edits merge item by item; a new device never overwrites the account. Offline edits go up later.
- Settings and the Nutrition tab say where the data is.
- Deleting the Endgame profile deletes it from the account. The privacy page says what is stored.

## [7.90.1] - 2026-12-19: A way to bring a Portion Daily diary across

### Fixed
- Portion Daily's old address redirected away, so a diary saved in the browser could not be read. batesai.org/portion-daily now offers it as a file, and Settings → Nutrition says where to get it and imports it.

## [7.90.0] - 2026-12-19: Your goal drives your food

Requested: the training goal should drive nutrition, Portion Daily's settings should come back, and the app should use body fat and other markers to choose what to pursue, one mesocycle at a time.

### Added
- A nutrition block chosen from the training goal and body markers (body fat, or a waist estimate, or BMI): cut, lean gain, recomposition or maintenance, with the reasons, the other options and the next two blocks. Blocks run in whole training mesocycles; diet breaks land on deload weeks. A "Fuel for your goal" card on the dashboard.
- Portion Daily's full engine and settings: goal and pace, body details, own targets, eating pattern, protein, fat and water overrides, shape of the week, time off, meal names, new-day hour, all allergen, diet, faith and medical rules, exceptions and per-meal rules, health check, tracking level, extra trackers, units (kJ, fl oz), saved meals, check-ins, CSV export.
- Food search over 12,881 USDA foods (was 16), with household servings.

### Changed
- Targets adapt to your own intake and weight trend, and hold between weekly reviews. Protein follows Portion Daily's rules (lower than before for some people). Until the health check is answered, the pace is gentle and the calorie minimum higher.
- Import from Portion Daily now brings every setting and the food history, not one day. People imported by earlier versions are topped up once; settings changed here are kept.
- The Weight Trend tool no longer has its own calorie calculator; there is one target, on the Nutrition tab.
- On phones the food diary comes before the block explanation.

## [7.89.0] - 2026-12-19: Keyboard handling, a search that works, learn more and support

Daniel: "when i go to add exercise, i type run and press enter and it selects the top item instead of filtering the results. the website overall isn't handling keyboard shortcuts very well", and "if someone wants to learn more about batesai.org i would like to have a link at the bottom of the settings tab. as well as a support link to help@batesai.org".

### Fixed
- Add Exercise and both "swap exercise" searches never filtered: the screen used `iconizeHtml` without importing it, so every keystroke failed. A test now checks every module for a missing import.
- Searching "run" matched "Crunch". Words now match from their start; letters inside a word count only when nothing else matches.
- Enter in a search box no longer jumps to the first result. It keeps the list (and runs the food search, which needed a mouse before).
- Tab and Enter no longer lose your place when a box saves and the screen redraws. A tap on a button right after typing no longer gets swallowed by that redraw.
- The local dev server served no exercise library.

### Added
- Arrow keys move through search results; Esc clears a search, then closes the panel.
- Enter saves or continues the form you are typing in; in a workout it goes to the next box.
- Open panels take the keyboard, keep Tab inside, and give focus back when they close. Every control shows a focus ring.
- Settings ends with "About and support": batesai.org and help@batesai.org.

## [7.88.0] - 2026-12-19: Pick a goal and it starts programming

Daniel: "instead of a demo, we should just have the visiter select their goal and then it should start programming for them ... there should be a 1s thinking animation too", "there needs to be standardized calorie, and macro columns for each food item inside of each meal", "its not taking advantage of teh space in a landscape view".

### Added
- Home page goal picker: eight one-tap goals and a search over all of them. One tap opens setup with the goal already chosen.
- A one-second building animation whenever a goal is chosen or a program or meal plan is built.
- A page for every goal (`/goals/<id>`), an index of them and a generated sitemap, so people can find a goal in a search engine.
- Real app screenshots on the home page (demo data).

### Changed
- Nutrition: one table for the day with Calories, Protein, Fat and Carbs columns for every food, subtotals per meal, day total and target. Search results and the meal plan use the same columns. Wide and landscape screens use two columns.
- The meal planner builds each meal from a protein, a carb and a fat sized to the targets. It had planned more than twice the protein target and almost no carbs.
- Setup started from the home page skips the goal step; "Change" brings it back.

### Fixed
- The home page offered a level choice although every goal starts at level 1. Removed.

## [7.87.0] - 2026-12-19: A home page that sells it, and Mac layouts

Daniel: "the home page looks really lame for people who don't have an account. it needs to SELL the site as a service ... show off what makes ours different and its goal-centered approach." Also: some pages look bad on a Mac.

### Added
- A full home page for visitors with no account: "What's your endgame?", the 12 goal areas, a live first-week preview built by the real program engine (goal, level, days, time, equipment), how it works, what adapts, the game, food and recovery, everything included, price, questions. "Start with this plan" carries the picks into setup. Details: [`Docs/HOME_PAGE.md`](Docs/HOME_PAGE.md).
- Share links: a plan from the preview, the app itself, and a friend invite from Community (the invite waits on the friend's device until they sign in).
- Title, description, social preview picture, structured data, `robots.txt` and `sitemap.xml` for endgamefitness.app.

### Changed
- On wide screens the dashboard, quests, progress and settings use two columns; coach, community, tools and goals keep a readable width; wide buttons stay a sensible size. Phones are unchanged.
- The dashboard's Community card shows rank, level and XP, with a link to friends and the leaderboard.
- Locked achievements are readable (dashed and muted, no longer faded).

### Fixed
- Four style rules were silently ignored because of a literal `\n` in the stylesheet; Nutrition is now the narrow column it was meant to be.
- The sleep field no longer cuts off its own placeholder; the sidebar's streak and week count stay on screen on a 900 px tall window.

## [7.86.0] - 2026-12-19: The app moves to endgamefitness.app

Daniel: bought endgamefitness.app — migrate everything and launch it.

### Changed
- The app lives at endgamefitness.app (served from the domain root; still reachable under /endgamefitness/ while the move completes). batesai.org/endgamefitness 301-redirects to the new home; the API keeps proxying so old installs sync until they move.
- Google sign-in works on the new domain with zero console changes: the dance stays on batesai.org (already registered) and comes back with a one-use handoff code that mints this domain's own session. Apple sign-in stays on batesai.org only.
- One build installs everywhere: the manifest uses relative identity, install advice follows the address, and a banner on the old address points movers over.
- Settings → Backup gains a move file: download everything saved on one address (program, players, logs, nutrition, Portion Daily data) and import it on the other. Signing in syncs the account side separately.

## [7.85.0] - 2026-12-19: Track a goal inside a custom program

Daniel: integrate goals even when building your own program.

### Added
- Custom-priority players can track a goal for measurement: benchmarks, level-ups with celebrations, goal-level experience shaping and level history — while their own ranking keeps ruling the program. Track from the Goals page ("Track for benchmarks") or while setting priorities in onboarding; stop any time without touching priorities. Saved custom programs pick up tracking on rebuild (model 18); following a goal works exactly as before.

## [7.84.0] - 2026-12-19: Enter adds the exercise

Daniel: in a manual workout, pressing Enter in Add Exercise went nowhere.

### Fixed
- Enter in the Add Exercise search (and the swap sheets' search) adds the top match and opens it in the workout: the first library exercise, else "Add as custom". An empty search does nothing.

## [7.83.0] - 2026-12-19: Focus areas — body parts and anaerobic systems

Daniel: add focus areas that shape programming a lot: body parts or anaerobic systems.

### Added
- Build Your Program gains "Focus areas? (optional, up to 3)": ten body parts plus Explosive power (ATP-PC) and Lactate power (glycolytic). A focused part trains ~1.5x volume within its recoverable cap with priority in scoring; explosive power turns a strength day heavy, lactate power turns one into a circuit. Caps, injuries, equipment and age rules still hold. Shown in the program summary and the What-changed list; saved programs rebuild once (model 17).

## [7.82.0] - 2026-12-19: Manual workout button, Clean Fuel quest

Daniel: log a manual workout instead of the day's programming; incentivise not picking junk food.

### Added
- Workouts page leads with "Log a Manual Workout" (was "Start Empty Workout", buried at the bottom) — a blank session with the full exercise picker, no program required.
- "Clean Fuel" daily quest: logging a protein or fiber all-star advances it for XP. Clean picks are tagged where the choice happens (food search). Rewards only — nothing is deducted and no food is ever called junk.

## [7.81.0] - 2026-12-19: Mobile Nutrition tab, today's food actually shows

Daniel: mobile should have Nutrition in place of the Progress tab; today's Portion Daily food still missing; Breakfast/Lunch/Dinner must all list.

### Fixed
- Phones now have a Nutrition bottom tab where Progress was (Nutrition, Progress, Quests, Achievements under it); Train no longer lists Nutrition twice.
- The diary day is the LOCAL calendar day, like Portion Daily (the UTC key filed evening meals under tomorrow, so today looked empty). Same fix for the sleep quest date.
- Targets fall back to the Portion Daily body stats (latest weigh-in, height, age, sex) when the training profile lacks them — read-only, training answers untouched. Import also reads Portion Daily's IndexedDB copy when the localStorage mirror is missing, and says plainly to open Portion Daily in the same browser when neither has it.

## [7.80.0] - 2026-12-19: Streak hero, meal-grouped diary, Tools order, wording

Daniel: streak still undersized and wrongly inside Community; Nutrition should list meals like Portion Daily; Tools below Equipment; "nothing changed" never said; "max sessions per day".

### Changed
- The Dashboard streak is its own hero card above Community (64 px flame on desktop, 52 px elsewhere) — never inside the Community section again.
- The Nutrition diary lists every meal (Breakfast, Lunch, Dinner, Snack, Other) with per-meal totals, like Portion Daily. Logging picks a meal (defaulted from the time of day); the Portion Daily import keeps each food's meal; the planner names its slots after the meals.
- Sidebar order is now Program, Equipment, Tools, Settings. The Build Your Program question and the change list read "Max sessions per day".
- Rebuilding with identical answers shows no change card at all instead of announcing that nothing changed.
- New "Maximum — fastest progress" training intensity: all-out work run as often as the schedule allows (4 sessions a day, no daily time cap) while days, equipment, injuries and age rules stay untouched.

## [7.79.0] - 2026-12-19: Meal plan says what is missing; Settings shows your picture

Daniel: meal plan was still empty; Google picture missing from Settings.

### Fixed
- Settings → Account now shows the player's picture (Google photo when signed in and linked), not a generic person icon.
- The meal planner no longer fails silently: without age/weight/height it says to finish setup or import from Portion Daily, and the Meal plan card says the same before anything is built. Import button wording kept.
- Fresh Endgame Fitness nutrition auto-imports Portion Daily once (same browser): settings, weigh-ins, logged sleep and today's food — so the copy and the settings fill happen on first open, not only on tap. Never overwrites later edits.

## [7.78.0] - 2026-12-19: Sleep quest, Portion Daily import, weight on the Dashboard

Daniel: sleep as a daily quest whose silence teaches the estimate; copy today's Portion Daily food and fill all settings from it; weight logging moves to the Dashboard and follows the lb/kg setting; Nutrition sits under Workouts; Goals no longer indented.

### Added
- "Sleep 8 Hours" daily quest every day (Quests + Dashboard): log last night's sleep under Quests to complete it; `sleepEstimate` in `nutrition.mjs` averages claimed nights at face value and counts unclaimed nights as short, so the estimate learns the user's real pattern. Nutrition's sleep card is gone.
- Settings → Nutrition → "Import from Portion Daily": reads Portion Daily's on-device data (same batesai.org origin) and fills every nutrition setting (goal, style, meals, rule presets, banned list, his committed 3190 kcal), copies today's food log and weigh-ins. Portion Daily rule ids map over (wheat folds into gluten; almond/coconut flour no longer blocked).
- Dashboard gains the Weight card (trend + log a weigh-in). Nutrition has no weight section.

### Changed
- Nutrition moves under Workouts (Train group on phones, indented sub-item on desktop); Goals is a top-level sidebar item again. All weight displays and the weigh-in field use the player's lb/kg unit.

## [7.77.0] - 2026-12-19: Wearables move to Settings

Daniel: wearables belong under Settings; live heart rate only inside an active workout when connected.

### Changed
- Settings gains a Wearables card (connect/disconnect a BLE heart-rate device, import a health export). The Nutrition tab no longer carries it. During an active workout — and only then, and only while a device is connected — the workout header shows live bpm (`live-hr`, updated in place, never re-rendering the workout).

## [7.76.0] - 2026-12-19: Nutrition — Portion Daily merged in

Daniel: combine Portion Daily into Endgame Fitness as a total health app; add its settings; one sleep line, not a sleep section; wearables if the web allows.

### Added
- Nutrition tab (Progress group on phones): exact targets from the training profile (protein as a floor), hard-rule food logging (a blocked food cannot be searched, planned or logged), a meal planner using allowed foods only, weight trend, custom foods — ported from Portion Daily (`nutrition.mjs`, `views-nutrition.mjs`, `Docs/NUTRITION.md`). Settings → Nutrition holds every Portion Daily setting. Sleep is one card (8 h default target). Wearables: live BLE heart rate where Web Bluetooth exists, plus Apple Health/CSV export import; HealthKit has no web API and is documented, not faked (`wearable.mjs`). Brand-domain findings in `Docs/NUTRITION.md`.

## [7.75.0] - 2026-12-19: Import past training logs with the AI coach's model

Daniel: "i want to build in the ability to import exercise logs. the ai we use should be able to sift it and build a data base for the user which then can be used for more accurate programming".

### Added
- The Coach tab gains Import past training logs: paste old logs, the same Workers AI model (IBM Granite 4.0 H Micro, cloud-only, no new binding) parses them into a review — one row per workout with every set — and confirming adds them to the player's log (`POST /api/endgame/log-import`, 10/hour, read-only like the coach). Names map to the exercise library so imported history keys match future workouts; unstated units read as the player's, kg converts to lb. Imports feed prescriptions, calibration and the coach, and never mint XP; confirming twice adds nothing (deterministic ids).
- `AS.mapImportSessions` + server `validateImportRows` (both exported for tests); 8 server + 3 client tests.

## [7.74.0] - 2026-12-19: Sliding leg curl demo rides the knee high

Daniel: "bodyweight sliding leg curl animation is borked".

### Fixed
- The heel travels 28 units along the floor while the hips rise, so a straight two-frame blend buckled the knee mid-rep (it sagged 5+ units below where the bones say it must be) instead of sliding. The demo now loops out and back through an IK-solved mid pose, and reduced-motion stills show the start and curled finish (`finish: 2`). A regression test samples every loop segment and fails if the drawn knee strays more than half a head-width from its IK truth; `Docs/EXERCISE_DEMOS.md` records the mid-keyframe rule for long-travel joints.

## [7.73.0] - 2026-12-19: Training intensity — max time and all-out modes

Daniel: "i would like an option in the program builder for the user to maximize their programming within their time restraints. and also to do an all-out mode that programs the maximum possible work load for the given individual and their goals".

### Added
- Build Your Program's sessions section gains a Training intensity selector: **Balanced** (recommended, builds exactly as before), **Max time** (fills the whole session — raised per-move set caps, one extra move, leftover time spent on survivors' sets) and **All-out** (maximum recoverable workload — MRV volume targets, a harder RIR wave, +2 sets per move). The choice is stored on the program config and shown in the Program header; old saves read as balanced.
- `MODEL_VERSION` 16: saved programs rebuild once (mesocycle week kept) so the intensity choice takes effect.

## [7.72.0] - 2026-12-19: Injured days use the allotted time instead of banking it

Daniel: a 2-hour limit produced about an hour of programming — "if the user is injured, shouldn't the program be implementing more beneficial training to get the best possible training in the user's allotted time?"

### Added
- When injuries or pain stops empty whole patterns, the session no longer ends short: surviving lifts grow up to two sets past their normal caps (their weekly groups are under volume from the lost lifts anyway), then a joint-safe Zone 2 block tops the day up to the time budget (capped at 20 min; pain-stop areas count as injuries when picking the modality). Healthy programs build exactly as before.
- `MODEL_VERSION` 15: saved programs rebuild once (mesocycle week kept) so injured players get the fuller days.

## [7.71.0] - 2026-12-19: Finishing workout 1 lines up workout 2, not day 2

Daniel: "when i clicked finish for workout 1 it auto advanced me to day 2 programming but i had another day 1 session to do".

### Fixed
- The session summary's next-workout link now prefers a still-undone session of the same day (`auto-finish.mjs` `undoneSameDay`): finishing the first of two day-1 sessions lines up the second. Once the cycle is done the boundary still wins — rest day(s), then Day 1 of the next cycle — and the weekly fallback now advances past the session actually finished instead of the first entry of its day.

## [7.70.0] - 2026-12-18: RIR numbers on lifts, RPE everywhere else

Daniel: "i would like the rir button to have just rir numbers for appropriate exercises. and it should be replaced by rpe for appropriate exercises like running or jumping jacks etc".

### Changed
- The per-set finisher splits by exercise: rep-based lifts and power work get an **RIR menu** ("RIR — reps left?", `RIR 5` … `RIR 0`, stored as-is via the `setRir` handler); holds, drills, warm-ups, cardio and blocks keep the **RPE menu**. The finished pill still reads RIR for both, and the first-workout hint names both menus (`effort.mjs` `isRirExercise`, `views-train.mjs` `effortCell`; `Docs/EFFORT_BOXES.md` updated).

## [7.69.0] - 2026-12-18: Warm-ups adapt to age, injury history and pain stops

Daniel: "the number of warmups as well as duration and reps and sets of warmup movements should be influenced by injury history, age, and a variety of other factors".

### Added
- Strength days warm up longer and gentler with age and when anything is hurt: 55+ gets an extra drill and a longer pulse raise when the session is long enough to absorb it (75+ minutes), anyone with a ticked injury or a pain stop gets an extra drill, and drill reps scale down from 40+ (10s become 8s, timed build-ups untouched). Short sessions stay tight — they keep the gentler reps and the injury-aware routing instead of extra minutes.
- Warm-up drills now route around pain stops, not just ticked injuries: a stopped joint gets no drill (the stop areas travel with the program like the stop keys do), and skill drills already carry their LADDER blocked areas.
- `MODEL_VERSION` 14: saved programs rebuild once (mesocycle week kept) so the new warm-ups reach existing players.

## [7.68.0] - 2026-12-18: One Log pain button per exercise card

Daniel: "the ... menu doesn't need log pain when it's a button already displayed".

### Fixed
- Every exercise card offered Log pain twice: the visible 🩹 footer button and a duplicate entry in the ⋯ menu. The menu entry is gone (`views-train.mjs`); the footer button is the one (`Docs/WORKOUT_POLISH.md` updated). The sheet, the pain chip and the pain plan are untouched.

## [7.67.0] - 2026-12-18: Stale injury-blocked moves fold away, deltoid raises get loads, pain before effort, empty discards re-ask

Daniel: four things from today's training — a programmed deltoid raise with no weight and "2" next to it; an L-sit drill the app said to skip for an injury still showing live inputs; the injury box sitting below RPE; and no questionnaire after closing an empty workout and starting over.

### Fixed
- Front and deltoid raises now get a first-session load estimate on the same basis as lateral raises (9% of the bench e1RM, dumbbell rounding, cable stack kept for cable variants). Before, `LOAD_RULES` had no deltoid/front-raise rule, so `estimateLoad` returned null and every weight box came out empty — next to a "2 × 10" scheme line (two sets after pain-watch regulation), which read as "reps 2, no weight". Stretching and bodyweight raises ("Seated Front Deltoid", "Shoulder Raise", leg/hip raises, the L-sit drill) still get no load.
- A fresh workout now folds pain-stopped and injury-blocked moves away before the first set (new `planStartSkips` in `pain-skip.mjs`, wired into `startScheduled`): they render as skipped — no inputs — with an Undo, including a new "Skipped because of your injury" line for ticked injuries. Metcon blocks keep their own flow, ramp-up lines follow their lift, and the conditions path is untouched. Skill drills ("Skill: Tuck L-Sit Hold") now carry their LADDER blocked areas in `injuryFlags` (via `drillRow` in `gymnastics.mjs`), so a ticked wrist or a wrist stop sees the drill as the movement it is instead of an unflagged unknown.
- The post-workout sheet asks "Any pain?" before "How hard did it feel?", so a hurt finish is logged first (`views-checkin.mjs`; `Docs/CHECKINS.md` updated).
- Ending a workout with nothing logged forgets today's check-in answers (`workout-exit.mjs` `endWithoutSaving`, also used by the ⋯-menu discard): the next start asks the questionnaire again instead of silently reusing answers that never made it into a workout. Answers already saved on a finished session today are still reused.
- `MODEL_VERSION` unchanged (13): the generator builds identical programs — the fingerprint test passes untouched.

## [7.66.0] - 2026-12-18: Bands are used last; equipment ticks say what they mean

Daniel: dumbbells and barbells selected, pressed build-my-program again, and the program still showed Band Rows — "aren't bands typically worse for hypertrophy and training in general compared to free weights? Wouldn't the program code recognize that it should use bands last or least often?"

### Fixed
- Weekly joint limits and the already-used-today filter no longer promote band work over an available free-weight option for the same movement (a beginner's second vertical-pull slot could get Band Lat Pulldowns while Lat Pulldowns was already in the program). The slot now hands over to the fallback movement instead. Joint protection is unchanged: when safety itself rules the free weights out — a hurt elbow flags every loaded row — Band Rows remains the gentle row, as before.
- The Equipment tab now says when nothing is saved yet: the ticks shown are the equipment preset, and every preset except Bodyweight only includes resistance bands. Unticking bands and saving was already enough to keep every band exercise out (including learned swaps); the tab just never said the preset was deciding.
- "Why this program" now names the equipment that actually decided it: the ticked list when there is one (with bands-last stated), or the preset — bands included — when nothing is ticked yet.
- `MODEL_VERSION` 13: saved programs rebuild once (mesocycle week kept) so the bands-last rule reaches existing players.

## [7.65.0] - 2026-12-18: Conditions in the before-workout check-in

Daniel: "In the intro questionnaire to workout I would like to be able to select headache migraine dizzy sleepy sick and a variety of sick conditions, to alter that days programming intelligently."

### Added
- The Quick check-in asks "Anything going on today?" — Headache, Migraine, Dizzy, Sleepy, Sick, Fever, Nausea, Congested, Sore throat, Allergies; pick as many as apply (`checkins.mjs` `CONDITIONS`, `Docs/CHECKINS.md`).
- The day alters by tier, highest selected tier wins. Mild (sleepy, headache, congested, sore throat, allergies): loads trimmed 10% (a little more per extra condition, 20% at most), at least 2 more reps in reserve and never fewer than 3 left, so top-end intensity is capped. Moderate (migraine, sick, nausea): light work only — heavy compounds, power work, metcons and hard intervals fold away as skipped for today; zone 2, mobility and easy technique stay, trimmed 40% with at least 4 in reserve. Severe (fever, dizzy): rest is the recommendation in plain words; only very light movement (walk, mobility) stays in. Headache or migraine at any tier also takes anything head-below-heart out for the day.
- That day only: the check-in is still asked once a day and reused for later sessions, so every session today adjusts the same way and tomorrow returns to the normal program. The saved program and mesocycle are never rewritten (`MODEL_VERSION` unchanged); skips are undoable and not counted.
- Conditions save on the session with the rest of the check-in (`session.checkin.pre.conditions`, whitelisted, synced in `sessionsMeta`; no migration), show in the "How you felt" lines, and the Progress card counts workouts started feeling rough. No conditions picked: the check-in behaves exactly as before. Plain safety copy throughout; never medical advice, never a diagnosis.

## [7.64.0] - 2026-12-18: RPE is a single drop-down box again

Daniel: "The RPE selection in the workout should still be a single box with a drop down menu".

### Changed
- The six RPE tap-boxes under each set (7.30.0–7.63.0) are replaced by **one box with a drop-down menu**: "RPE — how hard was that set?", then RPE 5 ("5 or more reps left: easy") to RPE 10 ("nothing left: all-out"). Picking a value finishes the set exactly as a box tap did — logged, XP pop, rest timer, green RIR pill to take it back — and the stored reps in reserve (`10 − RPE`) is unchanged, so progression, e1RM and readiness read the same numbers. The ringed next set, the "Finished? Pick how hard it was (RPE)" lead-in, mini menus on warm-up/ramp-up sets and the cardio blocks' own RPE menu all stay. See `Docs/EFFORT_BOXES.md`.

## [7.63.0] - 2026-12-18: Goal or your own priorities, strongman goals and event training

Daniel: "Would it be possible to put back in the priority organizing? But the user has to pick between a goal or customizing it themselves? That way the goal programming can be accurate" and "Let's make sure we have strong man goals and training modalities in there too".

### Added
- Goal or custom priorities: Build Your Program opens with "How should your program set priorities?". Follow my goal: the goal alone sets the order (shown read-only). Set my own priorities: the "What matters most?" drag-to-rank list is back (archived in 7.18.0), redrawn with Forge icons (grip handle, up and down chevrons), and the goal is parked, not deleted, so switching back restores it. The player's own ranking is remembered while a goal steers.
- First-run setup: the goal step offers the same two choices; Set my own priorities shows the ranking right there.
- Goals page: a note when you set your own priorities, with "Follow <goal>" to go back to a parked goal. Picking any goal switches to Follow my goal. Home no longer asks "Pick your goal" for someone who chose their own priorities.
- Training styles for custom programs: Strongman events, Olympic lifts, Metcons.
- Strongman branch under Strength with four goals: Strongman (all-round), Static strongman (log and stones), Moving events (yoke, farmer's walk, sled) and Stones and loading.
- Strongman event training (`strongman.mjs`): yoke, log press, farmer's walk, atlas stones and sled, placed before the day's lifts. A missing implement gets a substitute (Zercher carry or bear-hug sandbag carry for the yoke, axle or push press for the log, sandbag or keg loads or Zercher squats for stones, sandbag drag for the sled). An injury or missing gear that rules an event out shows in the limits banner.
- Equipment tab: a Strongman group (log, axle, yoke, farmer's walk handles, atlas stones, sandbag, keg). Five new custom icons (yoke, log, sandbag, keg, grip).
- How-to guides for every event and substitute. Strongman benchmarks can now count event sessions a week.

### Changed
- The old single strongman goal turned its "event" sessions into generic metcons; it now trains real events.
- `MODEL_VERSION` 12: saved programs rebuild once (mesocycle week kept) so strongman players get event training. Saved answers with no priority mode read as Follow my goal, so other players' programs are unchanged.

## [7.62.0] - 2026-12-18: Guided first-run setup, animated exercise demos, real-device check

Daniel picked "first-run polish: guided setup, exercise demo clips, and a real-device check after big releases like Forge". All graphics are custom made (no photos, clips, stock art or emoji).

### Added
- Exercise demos: the "?" (How To) sheet opens with a short animated demo of the movement, drawn in code for the app. 76 movements (squats, hinges, presses, pulls, arms, core, mobility, carries, cardio machines and warm-ups) cover 99.5% of programmed sets; warm-up sets show their main lift's demo. With Reduce Motion on, it shows the start and finish frames side by side. Follows Dark, Light and Match device.
- Guided setup: each onboarding step shows "Step N of M" with its name and one line on why it's asked.
- Skip setup: after the waiver, "Skip setup and start with a starter plan" builds a beginner program from what's filled in plus safe defaults. Home then shows "Finish your setup" until the program is rebuilt from real answers (or dismissed).
- Save your progress: device-only players who have logged a workout see a dismissible Home card to sign in with Google.
- Real-device check: `Docs/REAL_DEVICE_CHECK.md` (12-line phone and Mac checklist) and `scripts/release-screenshots.mjs` (phone 390 x 844 and Mac 1440 x 900 pictures of a new player's path), linked from the release steps in HANDOFF_MUSE.md.

### Notes
- New module `exercise-demos.mjs` (in build-web FILES and sw.js), `scripts/demo-coverage.mjs`, `Docs/EXERCISE_DEMOS.md`, tests `exercise-demos.test.mjs` and `first-run.test.mjs`.
- Existing players are untouched: setup runs only for players who haven't finished it. The generator is unchanged (`MODEL_VERSION` stays 11).
## [7.61.0] - 2026-12-18: Cardio logs distance, pace and heart rate

Daniel picked "real cardio logging: distance, pace and heart rate, not just minutes, so Home shows real numbers".

### Added
- Cardio blocks on the workout screen (Zone 2, long sessions, intervals, walks; not warm-ups, Tabatas or metcons) get two more boxes per set: distance (MI for lb players, KM for kg players) and average heart rate (BPM). Both are optional. Typing "5k", "2 mi" or "800 m" works in either unit.
- A line under the sets gives the total and the pace as each activity measures it: running and walking per mile or km ("11:17 /mi"), bikes as speed ("15.2 mph"), rowers and ski ergs per 500 m, swimming per 100 m, plus the time-weighted average heart rate.
- Home's Recent Workouts: a cardio session with a distance shows it as the headline (from 7.50.0) and the line under it now reads time, pace and heart rate ("35 min · 11:17 /mi · 142 bpm") instead of sets and exercises.
- Workout history (tap a past workout): cardio sets read "35:00 · 3.1 mi · 11:17 /mi · 142 bpm". Edit Workout has distance and average bpm fields for cardio sets. A finished cardio block's collapsed card shows its line too. "Previous" shows last time's time and distance, and tapping it copies the distance.

### Notes
- New pure module `cardio-log.mjs` (in build-web FILES and sw.js) and `tests/cardio-log.test.mjs`. Sets gain optional `distanceM` (metres) and `avgHr` (bpm); pace is never stored. Sets saved before 7.61.0 read exactly as before.
- Timed exercises already travel to the cloud save whole (`sessionsMeta.timed`), so the new fields sync with no server or schema change. The generator is untouched (`MODEL_VERSION` stays 11).
## [7.60.0] - 2026-12-18: Community is just friends

Daniel: "the whole card thing and share qr code isn't built out and it's a little too much. i think friends are great. i think the party and boss idea need to go. challenges need to go".

### Changed
- Community opens on Friends: who trained this week (days and sets), friend requests, your friend code with Copy, and a ⋯ menu on each friend for Remove, Report and Block. Feed, Leaderboard, Group, Season and Quests stay.
- Weekly quests no longer ask for raid damage or duel wins (5 quests in the rotation, 3 a week).

### Removed
- Player card and QR share (Community > Share, My Card, Add Rival, the Share Card button on the workout summary, #card= links).
- Gym Party (one-device and online parties, ?party= links, the boss bar during a workout).
- Weekly raid bosses (group boss card, boss damage from workouts, raid/status and raid/contributors).
- Rival challenges and duels (Challenges section, Live duel card on Home, social/challenges routes).

### Kept
- XP already earned: raid rewards and finished duels still count, a duel still running settles at the end of its week, and achievements for these features stay on the profile of anyone who earned them (hidden for everyone else).
- Old saves load as before: rivals, raids and challenges stay in the saved data unused, an old saved Community tab opens Friends, and old ?party= / #card= links open the app and are cleaned out of the address. No database tables were dropped.

## [7.59.0] - 2026-12-18: Coach notes say why a day looks the way it does

Daniel asked why microcycle 2 had no chest work and two shoulder sessions. The answer was his elbow pain holding presses out, but the app never said so. From his world-class list: "one line on why today looks the way it does".

### Added
- Every day on Workouts has a coach note under its header: the main reason in one plain line ("Presses, rows, pulldowns and more are held out for your elbow until about Jan 7."), the rest under "Why else" (which lifts are held out, when they come back, the mesocycle week, the goal).
- Reasons, strongest first: pain or a ticked injury holding lifts out of that day; a deload or peak week (and whether skips moved it up); week 1 again after skips; a lighter or heavier next workout (today's check-in, a skip, a break, last workout's feedback); fewer weekly sets after a "too hard" skip; shorter sessions after a skip for time; your own swaps; the mesocycle week; why a cardio day's activity was picked; your equipment.
- Exercises that stand in for held-out lifts say what they replace ("Stands in for Chest-Supported Rows while your elbow settles."); your swaps say what they replace; lifts with recent pain say why they lost a set.
- `coach-notes.mjs` (pure, nothing saved or sent) and `tests/coach-notes.test.mjs` (11 tests).
## [7.58.0] - 2026-12-18: Feels native on phones

Daniel picked "Feels native: installable to the home screen, works offline at the gym, haptics, lock-screen timers."

### Added
- Settings > Phone App: an Install button where the browser offers one (Android), Share > Add to Home Screen steps on iPhone, "Keep the screen on during workouts" (on by default) and "Timer alerts when you leave the app" (asks the phone's permission from the switch).
- App icons drawn from the dragon on Forge graphite (normal and maskable), an iPhone home-screen icon and launch screens for each current iPhone size.
- Timer alerts while the app is in the background: rest, timed blocks and Tabata show when they end, then ring at the end (Android; on iPhone only the "ends at" note can show).
- Offline bar under the tabs, and workouts logged offline sync to the account when the phone is back online, when the app is shown again or after sign-in.

### Changed
- Offline at the gym: a page load slower than 4 s opens the saved app instead of waiting, and uses saved files only for that load so old and new files never mix.
- Vibration goes through one helper (native.mjs): same patterns on Android, a light tick on iPhone when you tick a set.

## [7.57.0] - 2026-12-18: Visible progress

Daniel picked "Visible progress: charts for estimated 1-rep max, volume per muscle and PRs, plus a weekly recap."

### Added
- Progress page: Weekly Recap for this week so far or last week, compared with the week before (workouts, sets, volume, minutes, where the work went, new records).
- Progress page: Estimated 1-Rep Max chart for each lift you've logged twice or more, with records ringed.
- Progress page: Weekly Sets per Muscle, the last 8 weeks against the usual range for that muscle.
- Progress page: Recent Records from the last 90 days.
- Session Complete names each new record (more weight at the same reps, or a higher estimated max) with a short gold celebration.

## [7.56.0] - 2026-12-18: Forge, a new look with the app's own icons

Daniel: "right now it just looks like a generic website with emojis. Emojis aren't a good look." and "All graphics should be custom made." He picked Forge out of two directions.

### Changed
- New look on every screen: dark graphite panels, ember orange accent, condensed uppercase headings (Barlow Condensed) and Inter for text, both served from the app.
- Every emoji is replaced by the app's own icons (icons.mjs, drawn for Endgame Fitness: square 2 px line icons with one ember area). No icon packs.
- Primary buttons use the ember gradient; the sidebar shows the active page with an ember bar; the share card is redrawn in Forge colours with the same icons.
- Avatar symbols, achievement badges and group emblems are the app's icons. The free-typed "Any emoji" picture box is gone (pick an icon, a badge or a photo). Older saves with emoji still show the matching icon.

### Added
- Settings > Appearance: Dark (default), Light, or Match my device.
- Docs/DESIGN_SYSTEM.md: tokens, type, icons, how to add an icon, components, theme.
- tests/icons.test.mjs: icon grid and stroke rules, emoji mapping, no emoji in the app's own screens, contrast in both themes, fonts shipped with their licence.

### Notes
- Program output is unchanged (no MODEL_VERSION bump). Data modules that still hold emoji are drawn as icons through icons.mjs LEGACY.
- Fonts: SIL Open Font License 1.1, see Web/local-app/fonts-OFL.txt.

## [7.55.0] - 2026-12-17: Your Google profile picture when you're signed in

Daniel: "can we integrate the google user's profile pic when they're logged in?"

### Added
- Signed in with Google, your player shows your Google profile picture everywhere the player picture shows (player picker, Settings, Community card, player profile, edit sheet).
- Only on the player linked to your account; other household players keep their own pictures.
- Edit player has "Use my Google picture" (on by default) to switch back to your own photo, emoji or symbol.
- If the picture can't load (offline, expired), your own picture shows instead.

### Notes
- BatesAI sign-in already saves the picture (users.avatar_url). `/api/endgame/me` now returns it as `avatar_url`, only for a Google-hosted https address, to that same member only. It is never saved on the device, in the account backup or in any ef_ table.
- launch-guard.mjs ignores image load errors, so a picture that fails never shows the "didn't start" screen.
- Tests: Server/tests/google-picture.test.mjs, Web/local-app/tests/google-picture.test.mjs.

## [7.54.0] - 2026-12-17: Bigger streak icon and an edge-to-edge logo on a Mac

Daniel, after 7.53.0: "The streak icon is still very tiny on Mac." and "Like the dragon to be so large that the image is filling the width of the column."

### Changed
- Mac / wide screens (900 x 560 and up) only; phones are unchanged.
- The sidebar's 🔥 streak and 📊 week icons are their own 24 px glyphs (were 16 px, inside 13 px text).
- Other small icons on wide screens are bigger too: the dashboard and community streak numbers, the workout timer ⏱, the ◀ ▶ arrows, and chips.
- The sidebar dragon now spans the full sidebar width, edge to edge, cropped to the dragon itself (the picture has empty space at its sides): 200 x 260 px, was 180 x 180. Menu spacing is a little tighter so the whole menu and the streak still fit at 900 px tall; on shorter windows the logo shrinks.
- New block "Mac / wide screen streak icon, other small icons and edge-to-edge logo (7.54.0)" at the end of style.css; tests/mac-streak-logo.test.mjs.

## [7.53.0] - 2026-12-17: Bigger text, bigger buttons and a bigger logo on a Mac

Daniel, after 7.49.0: "Some of the buttons are still too small on Mac. And I think the text should be one font bigger across the board. And I would like the logo to be larger as well to fill the sidebar."

### Changed
- Mac / wide screens (900 x 560 and up) only; phones are unchanged.
- Text is one size bigger everywhere: the desktop base size went from 15 px to 16 px, so every rem-sized label, heading and button grows with it.
- Every button that measured under about 32 px tall at 1440 x 900 is taller now: small buttons (Add Set, Log pain, Condensed, Warm-ups done, Got it, Previous/Next) 30 to 36 px; program-day Start, Swap and "?" 26 to 34 px; reps-left boxes 27 to 32-36 px; equipment and safety-gear chips 21 to 32-34 px; day pills 26 to 34 px; the condensed More button 30 to 36 px; sidebar menu items 36 to 42 px; the fold arrow 24 to 30 px; previous-set and delete-set targets 24-27 to 32 px.
- The sidebar dragon logo now fills the sidebar width (180 px, was 56 px) with the name under it. On short windows it shrinks so the menu still fits, and the sidebar scrolls if needed.
- New block "Mac / wide screen text, buttons and logo (7.53.0)" at the end of style.css; tests/mac-text-buttons-logo.test.mjs.

## [7.52.0] - 2026-12-17: Rest days say how long the walk is before you start

Daniel: the rest-day walk is meant to be 20 minutes, but that isn't written anywhere until you tap Start; if the expectation were calories, show a generic rest-day calorie goal instead (he doesn't track steps).

### Changed
- The Workouts rest-day card now reads "Today's target: an easy 20-minute walk, at a pace where you can talk. It's optional, helps you recover and adds no training load." The button says "Start 20-Min Walk" (was "Start Steps Walk").
- Minutes, not calories or steps: the program never programs a rest day, and the only thing on it is this fixed 20-minute easy walk. The app tracks no calorie burn and no steps, so a calorie or step goal would be a number nothing measures. `rest-day.mjs` holds the walk once, so the card and the session Start opens can't disagree.

### Notes
- The session keeps its "Steps Walk" type, so check-ins still skip it and history matches older walks. No saved data changes; `MODEL_VERSION` stays 11. `tests/rest-day.test.mjs`.

## [7.51.0] - 2026-12-17: Check-ins decide when hurt moves come back; the hold depends on your goal; no "It's better" button

Daniel: "we need to take into consideration how the user feels (pain or no pain) from check ins before programming micro cycle 3. I don't think we need a it's better button. I would also alter the duration of injury avoidance based on the goal. For a CrossFit beginner 28 days is fine. For a CrossFit games athlete goal, it should be minimal as to not affect training quality as much".

### Changed
- How long a pain "stop" keeps moves out now follows the goal level the program is built at: beginner 28 days, intermediate 21, advanced 14, competitor (for example CrossFit Games level) 7. With no goal: under 1 training year 28, under 3 years 21, otherwise 14. The "take it easy" window is half the hold, never under a week. Reasoning is in `pain-hold.mjs` and `Docs/PAIN_LOG.md`.
- Check-ins count: "Sharp pain" after a workout counts like a severe entry for the areas named, "Mild ache" like a moderate one, and "Joints sore" before a workout as mild. Pain named after a workout takes the moves that load that area out at once (the program refreshes when the workout is saved).
- Clean check-ins (no pain there) bring a held area back early: once the last report is at least half a hold old (never under 4 days) and two clean check-ins followed it.
- Moves only come back at the start of a microcycle (rolling: the start of the current cycle; weekly: Monday), so a cycle is never reshuffled halfway. New pain still takes moves out at once.
- The pain plan sheet uses the player's hold, counts check-in pain, and says the moves come back at the start of the first microcycle after the date, or sooner if check-ins say it feels fine.

### Removed
- The "Is your elbow better?" card with "It's better" and "Still hurts" (`injury-care.mjs` removed). A ticked injury now comes off on its own at the start of a microcycle once it has been ticked for a full hold and the check-ins in that hold were clean (at least two, none naming that area, no pain logged there). With check-ins turned off it stays until it is un-ticked under Build Your Program.

### Notes
- `pain-rules.mjs` takes an optional `holdDays` (default 28); the server copy is identical and never passes it, so the account's restrictions are unchanged. No saved data changes, and generated programs for players without pain are unchanged (`MODEL_VERSION` stays 11).
- `tests/pain-hold.test.mjs` (replaces `tests/injury-care.test.mjs`).

## [7.50.0] - 2026-12-17: Cardio on Home shows time or distance, not pounds

Daniel: "The Home Screen shouldn't show pounds next to cardio sessions but maybe distance".

### Fixed
- Home's Recent Workouts: a cardio session shows its cardio time (for example "35 min"), or its distance in mi / km when a set carries one, instead of "0 lbs". A strength day with a short cool-down still shows pounds lifted. Mobility and recovery sessions with nothing lifted show their length.
- The Session Complete sheet's first stat follows the same rule (Cardio / Distance / Time / Volume).
- `tools.mjs` `sessionHeadline`, `isCardioSession`, `cardioSeconds`, `cardioMeters`, `fmtMinutes`, `fmtDistance`; `tests/session-headline.test.mjs`. No saved data changes.
- Distance is not logged anywhere yet (cardio sets store time only), so today every cardio session shows time. A set with `distanceM` (metres) would show distance.

## [7.49.0] - 2026-12-17: Bigger icons on a Mac

Daniel, after 7.46.0: "the icons are still small on mac".

### Fixed
- At desktop widths (900 x 560 and up) the small icons get bigger glyphs and click areas: sidebar emoji 13.5 px to about 19.5 px; the exercise card's "?" 12 px to about 16 px in a 34 x 34 button; its "⋯" menu about 20 px to about 25 px in a 40 x 34 area; the fold arrow 11 x 13 px to 24 x 24 px; the delete-set "×" 15 px to about 20 px; the "⋯" on the workout's More button is bolder and bigger.

### Tests
- tests/mac-icons.test.mjs checks the desktop block and each icon's size.

### Not changed
- Phones look the same: every rule sits inside the desktop media query.

## [7.48.0] - 2026-12-17: The app never sits on "Loading…" with no way out

Daniel (on his Mac, right after 7.43.0 to 7.46.0 went out): "it's also not loading".

### Fixed
- **A problem while starting left the app on "Loading…" for good.** Any error while restoring a signed-in account, routing, or drawing the first screen stopped the launch with nothing on screen to say so.
  - New `launch-guard.mjs`, loaded before `app.mjs` and importing nothing, so it still runs if a module fails to load. If the app hasn't drawn a real screen 15 seconds after opening, or an error happens before then, it shows **"Endgame Fitness didn't start"** with **Load the newest version** (clears this app's offline copies and service worker, then reloads from the server), **Try again**, what went wrong, and help@batesai.org.
  - A failed account restore or merge no longer blocks the launch: the app opens with what this device has (and a player who isn't set up yet gets the "Couldn't load your account" Try again screen, as before).
- The cause of Daniel's hang wasn't found from outside: batesai.org served 7.46.0 and then 7.47.0 normally to a new player. If it happens again, the new screen names the error.

### Tests
- `tests/launch-guard.test.mjs`: 4 new tests (script order, shipped in the build and service worker, app.mjs wiring, the guard screen with a fake browser). 566 of 566 pass.

## [7.47.0] - 2026-12-17: Workouts can go on to the next microcycle

Daniel: "the workouts tab only shows 1 microcycle at a time. i can't go on to the next micro cycle".

### Fixed
- **Workouts was stuck in one microcycle.** ▶ on the last day wrapped back to Day 1 of the same cycle, and every day was planned for this week of the mesocycle, so there was no way to see what comes next.
  - A new bar above the day pills: **◀ Previous · "Next microcycle · Starts Sat, Dec 19 · Meso wk 2/6" · Next ▶**. It looks ahead to the end of one mesocycle (4 to 12 microcycles).
  - The day arrows now cross over: ▶ on the last day opens the next microcycle's Day 1, ◀ on Day 1 goes back to the previous one's last day.
  - A later microcycle shows each day's date and is planned for the mesocycle week it falls in (its sets, reps in reserve and deload).
  - Look-ahead days have no Start, Skip or ✓ ticks, and say "A look ahead … It opens once this microcycle is done". The one exception is the next workout itself.
  - After the last day of a days-on / days-off cycle, Workouts opens on the next microcycle (its Day 1 with "Next cycle · <weekday>"). Going back one microcycle shows the cycle just finished with every day ticked.
- A microcycle is the days on plus the days off (5 days for 4 on / 1 off), or a calendar week for a weekly program.

### Tests
- `tests/workouts-microcycles.test.mjs`: 6 new tests (cycle length, arrows crossing cycles, Daniel's 4 on / 1 off dates after Day 4, mid-cycle and missed-day start dates, later cycles planned for later mesocycle weeks, the page wiring). `tests/workouts-day-groups.test.mjs` updated for the new arrows. 562 of 562 pass.
- The Workouts page was rendered in Node (no browser in this container) at 1440 and 390 px widths and stepped through: opens on the next microcycle after Day 4, ◀ ▶ and the bar move between cycles, dates and mesocycle weeks change, Start only on the next workout.

### Not checked
- Not seen in a real browser, Mac or phone: no Chromium in the build container.

## [7.46.0] - 2026-12-17: The workout menu shows on a Mac, and the workout keeps a readable width

Daniel: "there's no menu icon on mac. and the exercise columns gets strethced too wide".

### Fixed
- **The workout ⋯ menu was easy to miss on a Mac.** On wide screens it was a bare grey dot glyph, 28×24 px in the condensed layout, with no frame, beside the framed Condensed, Close and Finish buttons. It is now a framed button that reads **⋯ More** on a Mac (same height as the buttons beside it) and a framed ⋯ on a phone. It still holds Fold Completed Exercises, Expand All Exercises and Discard Workout, and its list opens right under it.
- **Exercise rows stretched across the whole window.** At 1440 px wide each exercise card was 1,192 px, and in the detailed layout the weight and reps boxes were about 360 px each and the reps-left (RIR) boxes over 1,100 px. On a Mac (900 px wide and 560 px tall or more) the workout is now one column at most 960 px wide, and the detailed set rows stop at 720 px, like the condensed ones already did. Phones are unchanged.

### Tests
- `tests/mac-workout-layout.test.mjs`: 2 new tests (the labelled, framed menu with Discard inside it; the 960 px column and the 720 px detailed rows).
- `tests/e2e/port.e2e.mjs` in headless Chromium: 62 of 64 pass. The two that fail (the Tabata colour check and the music audio-session check) fail the same way on 7.43.0 and 7.44.0 in this browser (checked before rebasing), so they are not from this change.
- Checked by hand in headless Chromium at 1440×900, 1920×1080, 1280×800 (light and dark) and 390×844: the More button is visible and opens its menu, the column is centred and capped, the phone layout matches 7.45.0. No page errors.

### Not changed
- Skipping a workout is Skip This Workout (7.44.0, on the Workouts card). Nothing was checked on a real Mac or phone.
## [7.45.0] - 2026-12-17: Workouts shows one "Day X" header per day

Daniel: "under workouts, i want all of a day's sessions to be combined under 'day x'. i don't want different headers for each session".

### Changed
- **One page, one header and one day pill per training day.** The Workouts page browsed the schedule one session at a time, so a two-a-day showed "Day 1: Full Body…" and "Day 1: Afternoon · Zone 2…" as separate pills and pages, and the extra session showed again in a "Today's Extra Sessions" card. Now:
  - the strip has one pill per day ("Day 3", "Day 1 ✓"; weekly programs "Mon", "Tue"), with the day's sessions in its tooltip;
  - the card header is the day ("Day 2", TODAY, ✓ Done, "2 sessions · ~104 min · 2 of 4 · Meso wk …");
  - each of the day's sessions is a block inside that card: its name, exercises, minutes and its own Start button ("Start This Workout" for the main session, "Start Session 2" for the next). The first session not done yet gets the primary button. On wide screens (condensed layout) a day's sessions sit side by side;
  - ◀ ▶ step through days; after a workout the page opens on the day that holds the next workout;
  - the separate "Today's Extra Sessions" card is gone (its sessions are in the day card);
  - Skip a Workout (7.44.0): "Skip This Workout" sits under the day's sessions and "Skipped today" beside the day header.
- `rolling.mjs`: `dayKeyOf`, `dayGroups` (schedule grouped by day: neighbours with the same day label, or a second session, join the day; `w` is the main session, `entries[].idx` the place in `t.schedule`) and `groupIndexOf`. `ui.browseIdx` is now a day (page) index.
- Day numbering and done marks are unchanged: a day's ✓ still follows its main session (rolling cycle, 7.38.0 progress fix).

### Tests
- `tests/workouts-day-groups.test.mjs`: 4 new tests (rolling and weekly grouping, older "Monday · afternoon" saves, the next workout's day, and the page wiring; the wiring test fails on 7.43.0).
- `tests/e2e/port.e2e.mjs`: the rolling-days test finds pills by "Day N" (no ": name" any more). The Playwright suite could not run here (no Chromium in the container).
- The page was rendered in Node for rolling and weekly two-a-day programs and checked by reading the HTML; not looked at in a real browser or on a phone.
## [7.44.0] - 2026-12-17: Skip a workout, with a reason that reshapes the program

Daniel: "there needs to be an option to skip a workout and the user should have to say why and choose from a list. the list should effect the program in the future. and i would like a pop up window with a thinking animation while the software remakes the program for the user." Details and the training science behind each rule: `Docs/SKIP_WORKOUT.md`.

### Added
- **Skip This Workout** under Start This Workout (and behind the missed-day card's Skip). A reason must be picked from seven: too tired or sore, sick, pain or injury (where and how bad), no time today, workouts too long, workouts too hard, away from my gym. The sheet shows what that reason will change before you confirm.
- **The program learns from the reason.** Tired: next workout 10% lighter with a rep more in reserve. Sick: two lighter workouts. Two tired/sick skips in two weeks bring the deload forward. Pain: logged on that joint, and at "hurts a lot" the program is rebuilt without exercises that load it for about 4 weeks. Too long, or two busy days in two weeks: the daily time limit drops 15 minutes and the program is rebuilt shorter. Too hard: weekly sets per muscle drop 10% (to 70% at most) for 4 weeks, then come back by themselves. Away: nothing changes.
- **A dragon pop-up** (the app's green dragon) bobs and glows while "Remaking your program…" plays, then lists what changed. Reduced motion gets a short pause and no movement.
- Skipped days show on the calendar, "Skipped today" shows on a weekly plan, and the skip log (and days-on/off skips) sync with your account.

### Unchanged
- A skip never resets or misplaces progress: finished days stay done and keep their day numbers, and the skipped day is never ticked. The default program is the same, so `MODEL_VERSION` did not change.

### Tests
- `tests/skip-workout.test.mjs` (11 tests): every reason's effect, a rolling skip that keeps Days 1 and 2 done through a forced rebuild, the weekly calendar, the lighter-load trims being used up, volume coming back after 4 weeks, and the account round trip.

## [7.43.0] - 2026-12-17: Close and Finish can end a workout in progress

Daniel: "there's no way to stop a workout in progress. pressing close and finish both don't work".

### Fixed
- **Close and Finish never ended a workout with nothing logged.** Both buttons worked, but by design Close only hid the workout and Finish with nothing ticked did the same, so "Workout in progress" stayed and the only way out was ⋯ → Discard Workout. Now both open an "End this workout?" choice (`workout-exit.mjs`, sheet `endWorkout`):
  - nothing logged: **End workout** (clears the workout in progress) or **Keep going / Keep it for later**;
  - sets logged: **Finish and save N sets** (the normal finish, with its check-in and summary), **End without saving (deletes N sets)**, or **Keep it for later**.
- The "Workout in progress" banners on Workouts and the dashboard have an **End** button beside Resume.
- Ending without saving changes only the workout in progress: saved workouts, the place in the program, XP and quests stay as they were. It also stops the rest, work and Tabata timers and any pending auto-finish.

### Tests
- `tests/workout-exit.test.mjs`: 5 new tests (the choices with and without sets, ending keeps saved workouts, the cycle and XP, and the Close / Finish / banner wiring, which fails on 7.42.0).
- `tests/e2e/port.e2e.mjs`: the Close / Finish browser test now goes through the new choice (keep it for later, then Finish with nothing ticked and End).
- Checked by hand in headless Chromium at 1280×800 and 390×844 (phone, touch): Close → keep → banner → End; Finish with nothing → End; Close with sets → Finish and save → check-in → saved (1 session); Close with sets → End without saving (saved count unchanged). No page errors, nothing wider than the screen. The Playwright suite itself could not run here.

### Not changed
- No stored data was changed on the server. Nothing was checked on a real phone.
## [7.42.0] - 2026-12-17: Cooldown mobility moves are one set

Daniel: "Why is thoracic rotations 2 sets of 10? ... As a cooldown, it should just be 1 set." And: "If the programming was supposed to be 20 reps, that makes more sense, but I just keep it as one set still."

### Changed
- **Mobility moves that close a training day are one set** (after lifting, zone 2, intervals, or a goal's mobility block on a lifting day): "Thoracic Rotations 1 × 10 each side", "Hip Flexor Stretch 1 × 45s each side". The reps or hold per set are unchanged. `smart-planner.mjs` (`drills(..., cooldown)`, `oneSet`), `program-generator.mjs`.
- `MODEL_VERSION` 10 → 11, so saved generated programs rebuild with one-set cooldowns (the mesocycle week is kept, as with every model bump).

### Not changed
- Mobility days, recovery days and a flexibility goal's "Strength + Mobility" day keep 2 sets: there the mobility is the day's main work.
- Balance and core drills, exercise names (saved history keys on names) and workout history.
- Not tested in a browser or on a phone; unit tests only.

## [7.41.0] - 2026-12-17: The check-in questions are asked once a day

Daniel: "it's asking me how i slept for my 2nd session of the day. past the first session, the answers should just be saved and it should not ask questions again before the session". Details: `Docs/CHECKINS.md` ("Asked once a day").

### Changed
- **The "Quick check-in" before a workout opens only for the day's first workout.** Its answers are saved for the day (`t.dayCheckin`), and later workouts that day use them with no sheet: they trim loads the same way and say "Using your check-in from earlier today." when they do. Skipping the questions also counts for the day, so they are not asked again until tomorrow. A workout finished earlier today with answers (another device, or before this version) counts too. The after-workout questions are unchanged.

### Tests
- `tests/checkins.test.mjs`: 3 new tests (reuse later the same day and not past midnight, a skipped day stays quiet, today's finished sessions count and yesterday's don't).
- `tests/e2e/port.e2e.mjs`: a new browser test (second workout today opens with no sheet and the same answers; tomorrow asks again), and the skip helper now skips only when the sheet is there.

### Not changed
- No stored data was changed on the server. Unit tests only: the browser suite could not run in this container (no Chromium), and nothing was checked on a phone.

## [7.40.0] - 2026-12-16: The "new version" prompt fits phones and waits for your workout to end

Daniel: "The reload button should be different for mobile versions."

### Fixed
- **Phones:** the "A new version is ready" bar was squeezed into a thin purple column beside the page. It is now a card that floats just above the bottom tabs, with a thumb-sized **Update** button (48 px) and **Not now**. "Update" replaces "Reload", which means nothing in the app installed on the home screen. Timers stay visible at the top.
- **Big screens:** the same bug made a narrow column left of the sidebar; it is now a small card at the top right, still worded "Reload".
- **Never mid-workout:** the prompt waits until the workout is finished. A new release used to reload the page by itself the moment it arrived, even during a set; now it waits and shows the prompt after the workout. `update-bar.mjs`.

### Not changed
- Not seen in a real browser or on a phone before release (no browser in the build container); unit tests only.
## [7.39.0] - 2026-12-16: Timers show the time left in colour, EMOMs count you into every minute, and beeps no longer stop your music

Daniel: "Emoms and all times workouts need different colors to represent time left. Last 10 seconds should be red. Emoms should make sounds every minute", and "It still isn't resuming what was currently playing". Details: `Docs/WORK_TIMER.md`, `Docs/TABATA_TIMER.md`, `Docs/AUTO_FINISH.md` (Timer sound, item 5).

### Added
- **Time-left colours** on every countdown (holds, cardio blocks, interval hard parts, AMRAP, EMOM, time-capped blocks and Tabata WORK): green with plenty left, amber in the last stretch (at most the last minute), **red for the last 10 seconds** with a white ring. An EMOM goes green to red every minute. The clock number always shows. Get ready, easy/rest and done keep their colours; a stopwatch with no cap stays teal.
- **Settings → "Beep even with the silent switch on (pauses your music)"**, off by default.
- **EMOM minute sound:** 3-2-1 ticks before every new minute, then two rising beeps on the minute (it was one short beep with no warning). Same volume as the other beeps; follows the Timer sounds switch and plays over your music (see Fixed).

### Fixed
- **Music and podcasts no longer stop for timer beeps.** 7.34.0 handed the phone's audio back after each beep, but iPhone browsers hand it back without telling the music app it may carry on, so the music stayed paused. Beeps now play over the music instead (iPhone "ambient" audio), so it never stops. With the silent switch on the beeps are then silent; the new setting above makes them heard on silent, and then each beep pauses the music again and you press play. Not tested on a real phone.

## [7.38.0] - 2026-12-16: An update never sends a days-on / days-off program back to Day 1

Daniel, after finishing Day 4: "it says that I just finished day 1. Every time it updates, I lose my progress in my workouts." His account save had all four days (Dec 13 to 16); nothing was lost. The app was misplacing them. Details: `Docs/ROLLING_SCHEDULE.md` ("Progress survives updates").

### Fixed
- **A rebuild that renames a day no longer unticks it.** The elbow rebuild (7.33.0) renamed "Upper Body Strength-Endurance A (Push/Pull Superset)" to "Upper Body Strength-Endurance A", so Day 3, saved before `rollDay` existed, no longer matched any day. Sessions now match a day by its name without the note in brackets too (`sameWorkout`), and by schedule position only when the name still starts the same way.
- **Every session is pinned to its day before a rebuild.** `stampDays` writes `rollDay` onto older sessions in `installProgram` and `ensureProgram`, so later renames cannot move them.
- **"Day 1" after the last day of a cycle says it is the next cycle.** The Workouts page showed the new cycle's Day 1 with "✓ Done" from the cycle just finished. It now shows "Next cycle · Friday" and "All 4 days of this cycle are done. This is Day 1 of your next cycle, after your rest day: Friday." The finish summary says "Next workout: Day 1 … after your rest day, on Friday".
- **The Program page ticks main days from the cycle**, not from today's name and schedule index.
- **The account save carries each session's day** (`dayIndex`, `rollDay` in `sessionsMeta`), so a phone restored from the account places every workout, and a newer account copy without them keeps the device's.

### Tests
- `tests/progress-survives-updates.test.mjs` (6 tests, built from Daniel's week): a rebuild, a save → reload → migrate, a rename of every day, a restore from the account and a stale account copy all keep Days 1 to 4 done. All 6 fail on 7.37.0.

### Not changed
- No stored data was changed on the server. Not tested in a browser or on a phone before release; unit tests only.

## [7.37.0] - 2026-12-16: Swap any programmed exercise, including the moves inside EMOMs, AMRAPs and other circuits

Daniel: "I need you to add the ability to swap out exercises for EMOMs, AMRAPs, etc. All exercises that are programmed should be swappable. And today, instead of doing 12 sit-ups, I am doing 12 hanging leg raises."

### Added
- **Swap a move inside a circuit.** EMOM, AMRAP, Tabata and chipper cards have "⇄ Swap a move" (also in the ⋯ menu). Pick the move, then a replacement: moves that do the same job come first (Hanging Leg Raise first for Sit-Up), filtered by your equipment and marked injuries, or search the whole library. The rep count stays (12 sit-ups become 12 hanging leg raises), and the timer, rounds and score are unchanged. For this workout only. `move-swap.mjs`.
- **Find Substitute on every exercise**, warm-ups included, with "Or pick any exercise" to search the whole library when the suggested substitutes don't fit.

### Not changed
- The saved program: these swaps are for the workout in progress. A "Swap in My Program" for circuit moves is the next step.
- Not tested in a browser or on a phone before release; unit tests only.

## [7.36.0] - 2026-12-16: Head pain can be logged, and the "when" question is gone

Daniel: "I should be able to log head pain as a constant migraine sufferer", and "Adding a pain note for next day doesn't make any sense ... pain after the set and during the set should have the same programming outcome." Details: `Docs/PAIN_LOG.md`.

### Added
- **Head** as a pain area and as an injury ("Head / migraines" under Injuries). Head pain is never blamed on the lift it was logged on; serious or repeated head pain, or a ticked Head injury, keeps out heavy barbell straining lifts, upside-down moves, jumps and Olympic lifts for four weeks, with head-specific pain-plan tips and red flags.
- In a workout, head pain swaps or skips only later exercises that can set a headache off.

### Removed
- The **When** question (during / after / next day) on the Log pain sheet. New entries are stored as "during"; older entries still load.

## [7.35.0] - 2026-12-16: Pain exclusions lift by themselves, and ticked injuries are re-checked every four weeks

Daniel: "How long are injuries going to stay out of the program?" and "Yes, build both of those". Details: `Docs/PAIN_LOG.md`.

### Added
- **"Is your elbow better?"** (`injury-care.mjs`): four weeks after an injury is ticked under Build Your Program, a card on Workouts and Program asks. "It's better" un-ticks it and brings the moves back; "Still hurts" asks again in four weeks. It never appears during a workout.

### Fixed
- **Moves kept out by pain now come back on their own** after the four weeks. The program only rebuilt when pain was saved, so a stopped lift stayed out until someone pressed Rebuild. It now rebuilds when the app opens or a long-open tab comes back (`refreshPainExpiry`), keeping the mesocycle week.

## [7.34.0] - 2026-12-16: Timer beeps pause your music only while they play, then let it resume

Daniel: "if it is going to pause my now playing, tell it to resume when the sound effect is done." Details: `Docs/AUTO_FINISH.md` (Timer sound, item 4).

### Fixed
- **The audio session is held only for the beep.** 7.32.0 asked the phone for the "playback" session (so the silent switch cannot mute a timer) and never gave it back, which paused music for good. `sound.mjs` now takes it for the length of the tones and hands it back 0.6 s after the last one, which is the signal for the music app to carry on. Older iPhones: the silent clip plays only while a beep does. Opening the audio context in a tap no longer takes the session.
- The Settings caption under the timer sounds says what happens to music.
- Not tested on a real phone: whether Apple Music, Spotify or a podcast app resumes depends on that app.

## [7.33.0] - 2026-12-16: A hurt elbow now keeps every press, row, pull-up and curl out of the program

Daniel: "is the programming more intelligent now, or am I still gonna get asked to do multiple pushing exercises while I have a hurt elbow on day 1?" Details: `Docs/PROGRAMMING_MODEL.md` (Elbow injury).

### Fixed
- **Elbow injury only removed seven named exercises** (skull crushers, dips, chin-ups…), so Day 1 still had a dumbbell press, rows, push-up warm-ups and Tabata push-ups. `injuryFlags` now flags every move that loads the elbow (catalog lifts by their elbow stress, other names by words), and the planner reads it for catalog lifts too (`flagsOf` in `smart-planner.mjs`). Flyes, lateral raises, face pulls, rear-delt work, band rows, legs, core, cardio and mobility stay.
- The same flags drive stop-level Elbow pain (`painAvoidKeys`) and the pain skip/swap inside a workout.
- `MODEL_VERSION` 10: saved programs rebuild; only programs with Elbow ticked change.

## [7.32.0] - 2026-12-15: The workout finishes itself, and timer sounds can no longer fail silently

Daniel: "The Tabata isn't doing any sounds." and "When a user finishes the last exercise of a workout, and all of them are either skipped or done, it should automatically advance to the next workout, and it should congratulate them." Details: `Docs/AUTO_FINISH.md`.

### Added
- **Auto-finish** (`auto-finish.mjs`): when every exercise is done or skipped, a green bar ("Every exercise is done, saving your workout…", with Not yet / Finish now) saves the workout after 4 seconds. The summary opens with "Workout complete. Great work!" and names the next workout, and the Workouts page already shows it.
- A notice when the phone cannot play timer sound (silent mode or a blocked browser) instead of nothing.

### Fixed
- **Timer sounds default to on.** A saved profile with no sound setting counted as "off", so the Tabata, rest timer and exercise timers were silent for it.
- **iPhone silent switch:** timers ask Safari for the "playback" audio session (older iPhones: a silent clip), and resume after an interruption.
- Skipped exercises are no longer counted as "unticked sets left out".

## [7.31.0] - 2026-12-15: Ramp-up sets with weights, box heights, assisted pull-ups, pain that skips ahead, and a clearer Progress page

Daniel, after Day 3: "the volume per workout graph to have X and Y axis", "different colors based on missed days versus completed days versus days where the user did some", "rename awards achievements", "nothing is actually making the timer start", "warm-up dumbbell press, and there's no weights given", "take out the check mark", "box squat ... needs height of a box prescribed", "number in reserves ... only 'number in' visible", "sometimes it makes a sound effect and pop up ... but not all the time", "assisted pull-ups has a weird dash ... weight should be subtraction", "log pain button ... default to during the exercise", "skip or replace exercises that use the joint", "skip button in the drop-down menu". Details: `Docs/WORKOUT_POLISH.md`.

### Added
- **Ramp-up sets with weights** (`ramp.mjs`): the "Ramp-up Sets for X" line becomes real sets (about 50 / 70 / 85% of the first working set) with weight, reps and effort boxes, placed directly above the lift. They never count for volume, XP or records.
- **Box height** on box squats, pistols, jumps and step-ups, and **assisted pull-ups shown as a minus weight** with a suggested help to edit and a note (`setup.mjs`); both are remembered per exercise.
- **Log pain button on every exercise**, defaulting to "During this exercise"; it stops that exercise and swaps or skips later ones that load the same joint (`pain-skip.mjs`).
- **Skip Exercise** in every exercise menu, with Undo.
- **Volume per Workout chart with labelled axes** (`charts.mjs`) and a **colour-coded calendar with legend** (`calendar.mjs`): done, partly done, missed, rest.

### Changed
- **No ✓ box any more:** every normal set (warm-ups, timed holds, skills, mobility, cardio too) finishes with the effort boxes. The big number is reps in reserve (RIR), RPE is small; the next set pulses and says "Finished? Tap how many reps you had left (RIR)". The "Target" chip reads "Target: 2 RIR".
- **Awards is now Achievements.**
- The timer button says what it does ("▶ Start 3 min timer").

### Fixed
- A finished set now always pops and sounds; sets that earn no XP (holds, warm-ups) were silent.
- "Band -Assisted Pull-ups" is "Band-Assisted Pull-ups" (`MODEL_VERSION` 9).

## [7.30.0] - 2026-12-15: Tap how hard it was to finish a set, and what you tell us now changes your next workout

Daniel: "We can replace the done button and check marks with RPE / Boxes. I don't know how to communicate visually that selecting it means the sets over but that's the goal", "Are you using user feedback of every single kind to adjust programming".

### Changed
- **Effort boxes replace the reps-in-reserve menu and the ✓ box on lifting sets.** Six boxes under the row (≤5, 6, 7, 8, 9, 10). Tapping one finishes the set (logged, XP, rest timer) and becomes a green "✓ RPE 8" pill; tap the pill to take the set back. The set you are on is ringed and says "Done? Tap how hard". Warm-ups, mobility, balance and timed sets keep the plain ✓. Reps in reserve is stored as 10 minus the RPE, so progression is unchanged but now has a value on every set. `Docs/EFFORT_BOXES.md`.

### Added
- **The after-workout answers now do something.** "Next time: easier" (or a brutal workout) starts your next workout 5% lighter with one more rep in reserve; "harder" nudges loads up 2.5% and one rep closer to failure. Used once, with a note in the workout. Before this, they only produced notes on the Program page. The audit of every kind of feedback is in `Docs/EFFORT_BOXES.md`.

## [7.29.0] - 2026-12-15: The cycle remembers where you are, missed days wait, and a few phone fixes

Daniel: "Why's it telling me to do my day 1 strength again", "Are you doing anything with missed workouts", "I already did day 1 and 2 programming, so I'm not sure why it keeps showing up as not being completed yet", "Can we change the emote of the weightlifter to be the dragon in the mobile version?", "It looked like it's asking me to do 20 thoracic extensions. I only did 10... make sure there's a left and right side component for anything you want repeated", "The user needs an easy way to change their equipment on mobile."

### Fixed
- **Day 1 again.** Days-on / days-off programs now follow what you have done, not the calendar (`rolling.mjs`). Rebuilding the program (every release does it) used to restart the cycle at Day 1; it no longer can. Done marks on the Workouts pills and the Program page now cover the whole current cycle, not just today or a calendar week. Each saved workout also remembers its day number, so a rebuild that renames the days cannot lose your place.
- A workout is matched to its day, second sessions of a day never move the cycle, and a skipped day is never ticked.

### Added
- **Missed workouts wait for you.** If a day has been open for a day or more, the Workouts page says "Picking up at Day 3" with a Skip button. Nothing is dropped silently.
- **Time away** (`away.mjs`): empty calendar weeks no longer count as mesocycle weeks (a two-week trip does not land you in the deload), and the first workout after 8+ days away starts 5-20% lighter with a "Welcome back" note. See `Docs/ROLLING_SCHEDULE.md`.
- **Each side / leg / arm** (`sides.mjs`): one-sided movements say so everywhere ("2 × 10 each side"), the workout screen tells you to do the full count left, then right, and circuit lunges and climbers say how the count splits. A test sweeps every generated movement.
- **Equipment on a phone**: one-tap setups (full gym, home gym, dumbbells & bands, bodyweight only) with Save right under them, and a "Training with … Change" line on the Workouts page. A new setup keeps your place in the mesocycle.

### Changed
- The phone's Home tab shows the dragon instead of the weightlifter (shown only once decoded, so no blinking).

## [7.28.0] - 2026-12-14: Timers on timed exercises, and cardio that is chosen for you

Daniel: "Ya that works now. It doesn't start a timer though when a user starts a timer exercise, which is needed. And I don't like being told to pick a random zone 2 modality. I want specific elite programming, which is always purposefully chosen"

### Added
- **A timer for every timed exercise.** Planks, holds, stretches, Zone 2 and other cardio blocks, interval sessions, AMRAP and EMOM now have a **▶ Start** button. A coloured bar sticks to the top of the workout with a big clock, beeps in the same language as the Tabata timer (plus a halfway chime and a "one minute left" chime on long blocks), Pause, a sound switch, and **Log** (stop early and log what you did). When a hold or cardio block ends its set ticks itself and the usual rest timer starts; intervals tick each set as its hard part ends; AMRAP and EMOM only keep time, because the score is yours. The clock counts real time, keeps the screen awake, is saved with the workout (a reload resumes it, and one that ended while the phone slept ticks its set when the app opens), and only one runs at a time. Rep drills (leg swings, ramp-up sets) get no timer. Details: `Docs/WORK_TIMER.md`, `work-timer.mjs`, `views-work.mjs`.
- **Cardio chosen for you, with the reason.** Every Zone 2 block, warm-up pulse raiser, conditioning finisher and interval session now names ONE activity: "Zone 2 Cardio (Bike)", "(Easy run)", "(Rower)", "(Incline walk)", "(Swim)". It is chosen from the goal (runners run, rowers row, swimmers swim, CrossFit and Hyrox rotate bike, rower and run), the equipment you have, injuries (a bad knee rules out running and stairs, a low back rules out rowing, and so on), and the week around it (easy cardio next to heavy leg days moves to the bike or rower; the long session keeps the goal's own activity). The reason shows on the workout card and under the cardio on the Program page, with how to do it and an estimated heart-rate band. Details: `Docs/CARDIO_CHOICE.md`, `cardio-modality.mjs`.

### Changed
- `MODEL_VERSION` 7 → 8: saved programs rebuild on launch (mesocycle week and goal kept) so existing players get the chosen activities.
- The "Easy Cardio" and "Zone 2 Cardio" how-to guides no longer list machines; they send you to the activity on the card. The generic "slow walk, marching, arm swings" pulse raiser is one movement.
- Settings: "Timer sounds (rest, Tabata and exercise timers)".

### Fixed
- The how-to for "Easy Build to Zone 2 (Bike: …)" did not open its guide because the colon inside the bracket cut the name short.

### Tests
- `tests/cardio-modality.test.mjs` (goal, injury, equipment and leg-day rules, rotation, a sweep of all 80 goals x injuries x equipment finding no list and no "pick", the reason reaching the workout plan, guides), `tests/work-timer.test.mjs` (which exercises get a timer, plans and beeps for every kind, no beep missed or doubled), and three browser tests: the timer end to end (Start buttons, bar, beeps, auto-tick, pause, log early, intervals, AMRAP, sound off, one at a time), reload and sleep catch-up, and a marathon runner with a bad knee getting a Zone 2 bike block with the reason on the card and the Program page. Unit 421, browser 48.
- Not tested: a real phone (sound, the screen staying awake, vibration, a locked screen). Rotation goals pick by day count, so a week looks different from the next if days are moved.

## [7.27.1] - 2026-12-14: A celebration can never cost you a result

Daniel: "I completed today's first workout. Did it forget my results"

What I could and could not confirm: on the live site, in a fresh browser, a finished workout is saved, shows "✓ Done" on the Workouts tab, appears in Progress (workout count, volume, history) and survives a reload. I could not see your phone or your saved data, so I could not prove what you saw. I did find two real weaknesses in 7.27.0 that could look exactly like lost results, and fixed both.

### Fixed
- **A broken celebration could stop a tick from being saved.** In 7.27.0 the +XP pop ran before the line that saves the set and redraws the screen. If anything in the pop failed on a phone (sound, animation, a missing feature), the tick stayed only in memory, the box did not show as ticked and nothing was saved. Every celebration effect is now wrapped so a failure is swallowed, sound and buzz fail on their own without cancelling the picture, and the count-up always ends on the real number even if the screen is paused.
- **The finish screen started blank.** The Volume, Sets and XP tiles began invisible and faded in (about half a second on a slow phone, with the XP showing "+0" at first), which looks like the results are gone. They now only move into place and are readable on the very first frame; the same goes for the level-up card.

### Tests
- New browser test that breaks audio, animation and layout on purpose: the set is still ticked, saved (checked after a reload), the summary shows the real numbers and the workout is in the history. Both new checks fail on 7.27.0 and pass now. The finish test also asserts the tiles are fully visible on the first frame, and a unit guard keeps the animations from starting at opacity 0. CSS hash `css-7c8bbac0`. The generator is unchanged, so `MODEL_VERSION` stays 7.
- Not tested: a real phone. If a workout still looks missing, the first thing to check is whether the screen still shows the open workout (Finish was not pressed, or the ✕ on the "How did that go?" sheet was used, which goes back to the workout without saving).

## [7.27.0] - 2026-12-14: Joyful, fast XP rewards

Daniel: "Getting exp needs to be more joyous and celebratory but still a fast processs"

### Added
- **Every ticked set pops.** A "+53 XP" bubble floats up from the ✓ box with a burst of sparkles, and two quick happy notes play (`celebrate.mjs` holds the rules, `joy.mjs` draws it). The old plain text toast is gone. The XP number at the top of the workout bounces and counts up to its new value.
- **Bigger for streaks and finished exercises.** A combo (sets ticked one after another) gives a warmer bubble with "Combo x2", three rising notes that climb a step with the combo, and a small buzz. Combo x4 and up shows "🔥 Combo x4". Ticking the last set of an exercise gives a gold bubble with stars, "Exercise complete!", and a quick run of four notes.
- **The finish line is a party.** The workout summary rains confetti, plays a short fanfare, pops the stat tiles in, and counts "+197 XP" up from zero. A level-up bounces onto the screen with a glow, more confetti, and a longer fanfare. Quest rewards pop the same way.
- **Settings:** "XP pop-ups and sparkles" (the existing switch, now covers all of this) and a new "Celebration sounds" switch (on by default) so the notes can be turned off without losing the sparkles. A small buzz is only used for combos and bigger.

### Speed and safety rules (held by tests)
- A set's effect is over in 0.9 s or less; confetti is gone in 2.4 s or less; the XP count-up takes 0.9 s or less. Nothing waits for it: the layer cannot be tapped, so the next ✓ box, Done and Close work from the first frame.
- Only movement and fading are animated, so it stays smooth on older phones. Hammering the ✓ box never piles effects up (a hard cap), and a bubble is kept fully on the screen.
- A phone set to "reduce motion" gets the old plain "+53 XP" text instead of anything flying. Screen readers are told the XP. No buzz is attempted before the first tap (the browser refuses and warns).

### Tests
- `tests/celebrate.test.mjs` (7 tests): the tiers, the speed limits, the sparkle and confetti plans (seeded, bounded), every sound is distinct and on one scale, the count-up, and guards (cannot be tapped, honours the settings, no `innerHTML`). Three new browser tests (390 px, touch, fake speaker): a full set-by-set run, the finish and level-up, and reduce-motion. CSS hash `css-70ca3fed`. The generator is unchanged, so `MODEL_VERSION` stays 7.
- Not tested on a real phone: how smooth the confetti is on an older phone, whether the notes sound pleasant in a loud gym, and the buzz.

## [7.26.0] - 2026-12-14: Tabata timer with its own beeps, and reps as a total

Daniel: "The Tabata workout needs a Tabata timer built into it that has different tone beeps for different sections, and the amount of reps should just be like total reps or lowest and highest reps, something like that, because the user cannot put in reps for every single exercise or remember it."

### Added
- **A Tabata timer built into the Tabata card** (`tabata-timer.mjs`, `views-tabata.mjs`): 10 seconds to get ready, then 8 rounds of 20 seconds work and 10 seconds rest, with no rest after the last round. A big clock, Start, Pause, Resume and Reset. The whole box changes colour with the part (yellow get ready, red work, blue rest, green done), so it reads with the sound off.
- **A different beep for each part:** one soft note to start; three short high ticks before WORK; two rising beeps for GO; three short low ticks before REST; two falling beeps for REST; three quick high beeps for the last round; a rising run of notes and a long buzz to finish. Each also has its own buzz pattern. "What the beeps mean" on the card plays every one, so nobody has to learn them mid-workout.
- A Tabata with several moves takes turns, one move per round, and the clock names the move that is up. The screen is kept awake while the clock runs. The clock counts real time, so a phone that slept catches up.
- When the clock finishes, every round is logged and the usual break before the next exercise starts. A Tabata done without the timer logs with one tap; pausing partway offers "Stop and log N rounds".

### Changed
- **Reps are a total, or the lowest and highest round.** The eight R1 to R8 rows with a reps box each are gone. Give the total, or the lowest and highest round and the app uses the middle times the rounds ("≈ 88 reps"). A rough guess is fine. The total is spread over the 8 rounds behind the scenes (history, volume and XP work as before), and changing a number later never counts reps or XP twice.
- The Tabata chip shows the move names only (no per-round rep targets), and the starting note explains the timer.
- Settings: "Sound when rest ends" is now "Timer sounds (rest and Tabata)" (same setting). Rest timers and the Tabata timer share one audio setup (`sound.mjs`).
- The generator is unchanged, so `MODEL_VERSION` stays 7.

### Tests
- `tests/tabata-timer.test.mjs` (10 tests): the parts, the seconds left, the exact beep list (65 cues, 84 notes), no beep missed or doubled however the clock is read, every beep sounds different, the reps rules, and a guard that the card never has a reps box per round. One new browser test (390 px, touch, fake clock and fake speaker) runs a whole Tabata. CSS hash `css-9874025e`.
- Not tested on a real phone: that the beeps are heard on iPhone Safari and in a loud gym, and with the screen locked.

## [7.25.1] - 2026-12-14: Bodyweight rows no longer start with a barbell weight

Daniel: "Having a [weighted] suspension row makes very little sense. Am I really supposed to have 75 pounds of weight on top of me while I do a body weight row?"

### Fixed
- **Suspension rows, inverted rows and ring work start with no weight.** The starting-weight rule (`estimateLoad`) only skipped catalog exercises whose gear was purely "bodyweight", so anything on straps, a bar hang or bands fell through to the name rules, where "row" priced it as a barbell row (about 75 to 80 lb). It now skips every catalog exercise with no weight-holding gear (barbell, dumbbell, kettlebell, machine, cable) and the name rules know suspension, ring, TRX, inverted, Australian and body rows. Band-only catalog exercises (Band Rows, Band Curls, Band Pushdowns, Band Face Pulls, Band Lateral Raises, Band Lat Pulldowns) lose their made-up weights too. Barbell lifts that merely use bands (Deadlift with Bands, Bench Press with Bands) keep theirs. A comparison of all 967 catalog and library names shows exactly 10 changed, all of them bodyweight or band-only.
- **They are logged as bodyweight.** The log shows "+LB" (added weight, optional) instead of a weight box, and the next-session hint no longer tells you to "increase load" on them. Push-ups, pull-ups, chin-ups and sit-ups had the same problem: the name check never matched the plural spellings the programs use, so they were logged as loaded lifts. The library files "Inverted Row", "Inverted Row with Straps" and "Ring Dips" under no equipment or "other", which also read as loaded; strap, ring and inverted names now win before the library entry. "Weighted Pull Ups" stays a weighted lift.
- **The coach note says so.** Instead of "First time: pick a weight you could lift for about 3 more reps", a bodyweight move reads "No weight needed: your own bodyweight is the load. Aim for 10 clean reps with about 3 left in the tank. When it feels easy, add reps or make the angle harder; extra weight is optional."
- Existing programs get this at once. Weights are worked out when a workout starts, not stored in the saved program, so `MODEL_VERSION` stays 7 (`tests/model-version.test.mjs` confirms the generated programs are unchanged).

### Tests
- `tests/bodyweight-rows.test.mjs` (7 tests), including a sweep of every catalog exercise that has no weight-holding gear. One new browser test builds each exercise the way the app does and checks the logging screen on a 390 px phone.

## [7.25.0] - 2026-12-13: Built-in pain plan (no emails), and faster set logging

Daniel: "When there's an injury, the app should not be sending it to my email. I am not going to email people. This is a fully contained app, and it needs to have the solution baked in." / "When the user checks off the last set of an exercise, it should automatically complete the exercise. The whole button, complete the exercise, is irrelevant and can be taken out." / "When the user goes down in weight, it should automatically adjust all the weight after it to match. Same if the user goes up in weight. For the same exercise anyway." / "When the user selects the R&R, it should automatically complete that set because they are gauging R and R."

### Changed
- **Injuries are handled inside the app.** The pain chip on an exercise, the Log pain sheet and the Program page no longer point to help@batesai.org, "a coach" or an "Ask a coach" email button. They open a built-in **Pain plan** instead (`pain-plan.mjs`, `views-pain.mjs`): what the program already did on its own (the lift and every lift that loads that area are routed around; watch-level pain gets one set fewer and a held load), what to avoid, what is still fine and gentle care for each area, the date the program brings the lift back by itself, a four-step way back, and a list of when to stop and get medical care. Pick another area on the sheet to read its tips. It is also under Settings → Injury and pain guide. Nothing is sent anywhere; a test fails if any pain, form, program or check-in screen ever links to an email again.
- **Program page notes:** a stalled lift that loads a sore area now says "Go lighter on it and read your pain plan" and opens the plan; a lift with repeated missed reps says "Take about 10% off the bar, hit every rep with the cues" and opens that exercise's how-to sheet.
- **The last set completes the exercise.** Ticking the final set folds the exercise into its one-line card (tap it to reopen). The **Complete Exercise** button is removed. An AMRAP (which keeps adding rounds) never folds on its own, and ticking the last set while an earlier one is still open does not fold it.
- **A new weight carries forward.** Change the weight on a set, up or down, and the sets after it in the same exercise that are not yet ticked take the same weight (a pop-up says so). Earlier sets, ticked sets and other exercises are left alone.
- **Picking reps in reserve ticks the set** (it logs the set and starts the rest timer; clearing it does not untick). Rating a cardio or interval block with RPE ticks its next unfinished timed set the same way.

### Tests
- `tests/pain-plan.test.mjs` (levels, dates, areas, the profile's injuries, and a guard that no pain/form/program/check-in screen contains an email link). Two new browser tests: the logging behaviour and the whole pain-plan path. The CSS hash is `css-ebd0332d`.

## [7.24.1] - 2026-12-13: The ✓ box is obvious, and a tap that starts no timer says why

Daniel: "It isn't obvious that the user is supposed to press the checkmark box next to the exercise when they are done. And it doesn't start a rest timer."

### Changed
- **The ✓ box is easier to find.** An unticked box shows a faint ✓, the column is labelled DONE, and the next box to tap has a purple ring (it moves on after each tick). For the first five workouts a hint above the first set says "Tap the ✓ box at the end of a row when you finish that set. It logs the set and starts your rest timer", with a "Got it" button that hides it for good.
- **A tap that starts no timer now says why.** Warm-ups, stretches, cardio and walks deliberately start no rest timer (7.24.0), but nothing on screen said so, so it looked broken. Now a short pop-up appears: "✓ Done. No rest needed. Next: ...", "Rest timer is off here", "Exercise done. Next: Cat-Cow. No rest needed.", or "Last exercise done. Tap Finish when you're ready." If Rest timers are switched off in Settings it says that too. An XP pop-up already showing takes priority, except for the "last exercise" message.

### Tests
- Unit: the reason for every no-timer case and the exact wording. Browser: real taps (not code calls) on a generated workout: hint, DONE, one ringed box that moves, a warm-up tap says no rest is needed, a lift tap starts the rest bar, "Got it" stays dismissed, the last-exercise message. The CSS hash is `css-14672986`.

## [7.24.0] - 2026-12-13: Smarter rest timers: none for easy work, different alerts for sets and exercises

Daniel: "Certain exercises don't need a cooldown or rest between sets. And we need to make sure the timer goes off for rest between sets differently than it goes off between rest between exercises."

### Fixed
- **Warm-ups, stretches, cardio and walks no longer start a rest timer.** They had no rest time of their own, so the app used the 90-second default after every set of them.
- **The rest bar now stays on screen.** It was meant to stick under the tabs while you scroll but never did (a page-wide `overflow-x: hidden` stopped every sticky element from sticking). It is also shorter: one band instead of three lines on a phone.
- **The end-of-rest sound is more reliable on phones:** one shared audio context is unlocked by the tap that ticks the set, and the countdown uses an end time so it is right after the phone sleeps.

### Added
- **Two different alerts.** Between sets: one short beep and one short buzz, purple bar "Rest before set 2 of 3". Between exercises: three rising beeps and a longer buzz, blue bar "Next exercise: X", and a pop-up "Next up: X".
- **A break between exercises** (new setting "Rest between exercises", default 60 s, 0 = off; half the finished exercise's own rest when that is longer, never over 2 min). None after the last exercise of a workout, after easy work, or before a warm-up, stretch, cardio or walk.
- **Supersets:** no rest after the first exercise of a pair (a green "go straight to X" bar); the rest comes after the second.
- **Per-exercise control:** in an exercise's ⋯ menu, "Rest timer": Automatic, Off, or 30 s to 5 min, for this workout.
- Settings wording: "Rest between sets", "Rest between exercises", "Rest timers during workouts", with a plain-language explanation. Details: `Docs/REST_TIMERS.md`.

### Tests
- `tests/rest-timer.test.mjs` (what needs no rest, set and break lengths, supersets, end-of-workout, distinct alerts, and every set of four generated programs). One new browser test (warm-up starts nothing, the two alerts, bar stays pinned, Off, a superset, Settings). The CSS hash is `css-fb1d6b2a`.

## [7.23.0] - 2026-12-13: Quick check-ins before and after workouts

Daniel: "Can we work in beginning and exit questionnaires to workouts to better understand where the user is at?"

### Added
- **"Quick check-in" before a workout:** energy, sleep, soreness (and which joints) and stress, all optional, one tap each. A low readiness score trims the planned loads on lifts not yet ticked (5% or 10%, rounded to loadable weights) and adds one rep in reserve, with a note that stays on the workout screen. Nothing is skipped and every number can be edited.
- **"How did that go?" after a workout:** how hard it felt, pain (none, mild, sharp, and where), energy left, easier/same/harder next time, and an optional note. Sharp pain shows a stop-sign note. The back arrow returns to the workout; Skip finishes without answers.
- **Where the answers show up:** a "How you felt" block in the session summary and in each workout's detail, a "How you've been feeling" card on Progress (4-week readiness, effort, energy, sore areas), and notes on the Program page (sharp pain, the same sore area 3 times in 5, 3 hard workouts in a row, 3 easy ones, 3 run-down starts).
- **Settings switch** "Quick check-in before and after workouts" (on by default). Recovery Sessions and Steps Walks are not asked.
- Answers are saved on the session (`session.checkin`) and sync with the cloud save (`sessionsMeta.checkin`, whitelisted). Not used to rebuild the program, so `MODEL_VERSION` stays 7. Details and next steps: `Docs/CHECKINS.md`.

### Tests
- `tests/checkins.test.mjs` (answers whitelisted, readiness and advice thresholds, notes, 4-week summary, wording, cloud round trip). Two new browser tests (tired start trims loads, the after sheet, summary, Progress card, Program note; Skip, Back and the Settings switch). Existing browser tests skip the new sheets.

## [7.22.1] - 2026-12-13: Players now get the new programming without rebuilding by hand

Daniel: "I am still not seeing a lot of the features that I suggested."

### Fixed
- **Saved programs were never rebuilt after 7.20.0 to 7.22.0.** The app only rebuilds a saved program when `MODEL_VERSION` goes up, and I changed the generator (goal-driven training, overrides and limits banners, CrossFit Olympic lifts, metcons and skills) without bumping it. Anyone with a program saved before those releases kept the old one until they rebuilt it by hand. `MODEL_VERSION` is now 7, so every saved generated program rebuilds from the player's answers on the next launch (mesocycle week, history, XP and records kept; a workout in progress finishes first).
- **It cannot happen again:** `tests/model-version.test.mjs` fingerprints what the generator builds for a fixed set of players and fails until `MODEL_VERSION` is bumped. Rule added to `AGENTS.md`, `HANDOFF_MUSE.md` and `Docs/PROGRAMMING_MODEL.md`.

## [7.22.0] - 2026-12-13: Goal overrides preferences; safety limits get a banner; CrossFit built out

Daniel: "when the user's preference clash with the goal, we should just put in the goals requirements into the programming and make a banner at the top of the program page that says your (setting) has been overridden by the goal. and it can recommend stepping down a goal" and "the app needs to be fully built out ... [safety limits] should say to the user in a banner that the user's injuries is preventing proper programming".

### Changed
- **Preferences give way to the goal.** If the goal needs more training days than the player chose, the program uses the goal's days (the player's chosen weekdays are kept and the missing days added). If the goal's long cardio session is longer than the player's daily time limit, that one day runs long. `program.overrides` records each change. The player's own answers are **never** overwritten: `installProgram` saves the originals (`program.requested`), so stepping down a level or changing goal brings their settings back.
- **Safety limits never give way.** Injuries, pain stops and missing equipment still decide which lifts, Olympic lifts and skills are allowed. What they keep out is recorded in `program.limits` (`goalLimits`) as cause, area and items.
- **Program page banners** (`goalBanners`, views-programming.mjs): "Your goal overrode N settings" and "Your injuries are preventing proper programming for X", each with **Step down to <level>** (`goalStepDown`) and **Pick a different goal** (`goalChange`) buttons.
- **CrossFit built out.** Clean and jerk / power snatch open the first two lifting days as technical power work when a barbell and the joints allow (`olympicBlock`); the goal's metcon benchmark becomes real metcon sessions with kettlebell and pull-up movements where the gear exists (`goalMetcons`, `metconMovesFor`); the goal's skills (muscle-ups, handstand push-ups, pistols, ...) are practised from their first available progression even when the skills checklist was not answered (`GY.goalSkillTargets`); CrossFit asks for 3 / 4 / 5 / 6 days by level (`trainDays` on the goal). The generic power block is dropped on Olympic days.
- **Cardio share** is now counted in sessions (cardio minutes / 60, metcons replace cardio days) against 2 to 4 lifting sessions from the lifts and skills the goal measures, so a CrossFit competitor keeps three lifting days.

### Tests
- `goal-drives-training.test.mjs` covers overrides (days, weekdays kept, daily limit on the long day only), answers never saved as overridden, limits (Knee, bodyweight, pain stop, Wrist vs Olympic lifts), CrossFit contents, and step-down restoring the player's days. Browser test for the banners and Step down.

## [7.21.0] - 2026-12-13: The goal drives the workout; the player drives the limits

Daniel: "you need to work on changing the training logic as well. The goal should be driving the workout, but the user should be driving the limitations."

### Changed
- **New `goal-plan.mjs`** reads what a goal asks of the training from its own benchmarks at the program's level: weekly cardio minutes, longest session, metcon and mobility sessions, ideal days, and the benchmark lifts. The Goals page and the program can no longer disagree about what the goal needs.
- **The goal sets the session mix.** A goal with cardio or metcon benchmarks sets the share of the week that is cardio (`mixFor`), and a mostly-cardio goal can keep lifting to one session on a 4-day week. Goals with no cardio benchmark keep the usual mix.
- **The goal picks the main lifts.** Its benchmark lifts (Back Squats, Barbell Bench Press, Overhead Press, Barbell Rows, Pull-ups, Push-ups, ...) are chosen first in `ranked`. Cardio-led goals that name barbell lifts lift them heavy.
- **One long session.** A goal with a longest-session benchmark gets one zone 2 day that long (up to 2 hours, or the daily limit).
- **Limits stay hard.** Days, weekdays, daily minutes, equipment, injuries, pain stops and the weekly joint limits are applied before the goal's lifts are chosen, so a featured lift is dropped rather than forced. When the limits leave the goal short, "Where this program falls short" says so ("Goal: Marathon asks for about 415 minutes of cardio a week; this week holds 184") instead of bending a limit.
- "Why this program" has a **Goal plan** row: what the goal asks for, the limits that stay in charge, and what the week holds.

### Tests
- New `goal-drives-training.test.mjs`: plan from benchmarks, more cardio and a long day for a marathon, featured lifts for general strength and calisthenics, limits (days, daily minutes, Knee injury, bodyweight gear) stay walls, no-goal programs unchanged. A sweep of every goal x level x days x sessions x equipment builds without errors.

## [7.20.0] - 2026-12-13: The goal decides the program; Mac sidebar tidy-up

Daniel: "on the mac we need to move goals to under program. change the equipment logo to a barbell" and "the build your program section is still telling me that its recommendations are based on my answers. however, i want the goal to be the main determinant of the programming. it should not be the priorities list".

### Changed
- **The goal is the main determinant of the program.** With a goal set, `answers.priorities` is the goal's own list in its order, the rest in the default order (`normalizeAnswers`, `applyGoalToAnswers`). The player's old ranking no longer steers anything while a goal is set; with no goal it still applies. This also fixes saves from before the goal tree.
- **Wording follows.** The Program page says "Built around your goal: X, Level" with a goal chip; the "Why this program" row is "Focus (from your goal)" and starts "Your goal, X, sets the focus"; the dashboard line says "Built around your goal"; the first-build note names the goal.
- **Mac sidebar:** Goals now sits right under Program, indented as a sub-item. **Equipment** has a barbell icon (inline SVG, no barbell emoji exists). Phone tabs were already ordered this way.

### Tests
- Goal decides priorities, even with a reversed ranking; sidebar order, sub-item and barbell checks in the browser suite. 345 unit, 30 browser.

## [7.19.0] - 2026-12-12: Injuries instead of body movements; clearer shortfalls; ⋯ menus stay on screen

Daniel: "Replace body movements with Injuries. What does trade offs the engine could not avoid it mean. When I click the ... next to the ?, it goes off screen on mobile."

### Changed
- **Body movements ("Any stiff joints?") removed** from onboarding (injuries are now the last question), Build Your Program and the goal confirm sheet, which has an **Injuries** section. Archived with restore steps in `Docs/archive/BODY_MOVEMENTS.md`. Saved range-of-motion answers still count in the engine; new players just have none.
- **"Trade-offs the engine could not avoid" → "Where this program falls short"**, with a plain sentence: the builder aims for enough weekly sets per muscle, balanced push/pull and nothing that loads an injured area; with your days, time and equipment it couldn't hit the listed targets; more days, time or equipment usually closes them.

### Fixed
- The **⋯ exercise menu** opened partly off the left edge on the first (warm-up) row and below the bottom on short phones. It now opens inside the screen (shifted, flipped upward, or scrolling if tall) (`keepMenuOnScreen`). New browser test covers 390×844 and 360×640.

## [7.18.1] - 2026-12-12: No launch splash, no dragon blink

Daniel: "Remove the dragon blink completely".

### Changed
- The launch splash screen is gone, along with its quote. The app goes straight from loading to sign-in, the player picker or the app, and the plain loading screen no longer shows the dragon, so there is nothing left to blink. The dragon still appears on the sign-in screen (a screen that stays, not a flash).
- Removed the splash styles and the old splash-logo test; the browser test now asserts no splash or dragon is drawn while a signed-in player launches.

## [7.18.0] - 2026-12-12: Confirm your details; "What matters most" retired

Daniel, 2026-12-12: "When the user selects a goal it should autofill the questionnaire answers if it already had something stored. But it should still make the user confirm those choices. Build your program no longer needs the what matters most functions. You can archive that. The browser is defaulting to a little too wide on my phone."

### Changed
- **Confirm after picking a goal.** The follow-up sheet is now "check each answer and tap Confirm". Everything already stored is pre-filled (age, weight, height, strength numbers, skills, restricted areas, **equipment, days per week, injuries**). A new goal stays "unconfirmed" (`answers.goalConfirmed`, synced with the answers) and a **Confirm your details** card stays on the dashboard and Goals page until the player confirms. Onboarding counts as confirmed. Picking a different goal asks again; levelling up does not.
- **"What matters most?" is gone** from Build Your Program (the goal decides the priorities). Archived with code and CSS and how to restore it in `Docs/archive/WHAT_MATTERS_MOST.md`. `answers.priorities` still drives the engine.
- Phone width hardening: the page can no longer be made wider than the screen by an off-screen element (`html { overflow-x: clip }`, body capped at the viewport). I could not reproduce a wide page in a phone-sized browser (no element past the edge on any tab or step), so this is precautionary: say if it still looks wide.

### Tests
- Confirm flow (unit + browser), ranking UI absent, 346 unit / 29 browser.

## [7.17.0] - 2026-12-12: Goal levels on the profile

Daniel, 2026-12-12: "level status for every goal should be listed under profile and be publicly viewable".

### Added
- **Goal levels** section in the Profile sheet: every goal you have pursued, current first, with "Level N of 4 · Name". The best level in each goal is remembered (`answers.goalLevels`), so switching goals never loses progress and a lower re-pick never lowers it.
- **Public**: the shareable player card carries your goal levels (`gl`: `[[goalId, 1-4], ...]`); rivals' goals show under their name on the Rivals board. They follow the existing **Public profile** switch: private profiles leave goal levels off the card. The profile section says which applies.
- Tests: recording/merging/cleaning of `goalLevels`, card field, and a browser check (profile list, card contents, private case).

### Notes
- The card is a snapshot, as before: friends see levels as of the last share.
- Goals pursued before this version are recorded from the current goal only; earlier ones can't be recovered.

## [7.16.0] - 2026-12-12: Earn Your Level

Daniel, 2026-12-12: "Instead of picking experience level before starting the program, it starts everyone out at level 1 for that goal. Then when the user hits benchmarks, it boosts them up to level 2 and has a celebration pop up. Then the program advances to the next one. Maybe at the end of a meso."

### Changed
- No more picking a level. Every goal starts at level 1 (Beginner), in onboarding and on the Goals page. The level cards are gone; the current-goal card shows "Level N of 4" and what levels you up. Goals saved at a higher level keep it.
- Meet **every** benchmark for your level and you level up: a celebration pops up ("LEVEL UP: Intermediate"), and the Goals page switches to the new level's targets at once. One level at a time: the next is earned only after the program has stepped up.
- The program steps up at the **end of the mesocycle**. Until then it stays built for the old level (`pursuitGoal.programLevel`); when a new mesocycle begins (checked when the app opens and after a workout is saved) it is rebuilt at the new level, keeping the mesocycle position.
- Nothing is earned on a guess: a benchmark with no data is "not measured yet", never met. The pace row stays guide-only.

### Added
- `goals.mjs` `earnedLevel(goal, ctx, maxSteps)`; `programLevel` in the stored goal; `views-goal-setup.mjs` `goalProgressCheck` and the level-up popup (`goalLevelUp` sheet).
- Tests: earning levels, the one-level cap, `programLevel` handling; browser test for the whole story (start at level 1 → hit benchmarks → popup → new mesocycle → program steps up).

### Fixed
- The level-up popup's big level name ran off the edge of a phone screen; it now scales to fit.

## [7.15.0] - 2026-12-12: The Level Builds the Program, a Follow-Up After Every Goal Pick, No More Flashing Dragon

Daniel, 2026-12-12: the three milestone lines repeated "Next: Back squat 1RM"; "the level change should be all automated. It should take what the user selects and then build the program around it"; he still saw no questionnaire after choosing a goal; and the dragon flashed about four times on a phone.

### Changed
- **The goal's level now sets the program's experience automatically.** Beginner, Intermediate, Advanced and Competitor stand for 0, 1, 3 and 6 years of training (`program-generator.mjs` `LEVEL_YEARS`, `yearsOf`). Exercise count per session, sets, session length, weekly volume targets, progression and the first-session load estimates all follow it. The "how long have you trained" answer is used only when no goal is set; Build Your Program shows "set by your goal level" instead of the question. The Program page's "why" text says so too.
- Picking a goal on the Goals page now opens a **follow-up sheet** straight away, pre-filled from what the app already knows: age, weight, height, the lifts and skills that goal measures, and stiff joints ("body movements"). Save rebuilds the program (mesocycle week kept); "Skip for now" keeps the goal. "Review my details" on the current-goal card reopens it. New players still meet the same questions inside onboarding.
- Milestones no longer repeat. Each stage says how many more benchmarks it needs and names the closest ones first ("2 more to go, closest first: Deadlift 1RM, Bench press 1RM"), so the three lines differ (`goals.mjs` `milestonesFor`).
- Targets use the current body weight (`profile.weight`) before the first weight ever entered.

### Fixed
- The launch dragon flashed several times on phones for signed-in players. While the splash (or the "restoring your session" screen) was up, each background call that finished (challenges, XP, notices) re-rendered the page, which rebuilt the splash and restarted its fade-in. Those two launch screens are no longer rebuilt while they are showing (`app.mjs` `paint`). Measured: the splash was created 3 times in a signed-in simulation, now once.

### Added
- `goals.mjs` `applyGoalSetup` (pure: what the follow-up writes). New tests for level-shaped programs, milestones, the follow-up and the explanation text. Browser tests: the goal follow-up flow, and "the splash is built once" when signed in.

## [7.14.0] - 2026-12-12: Goal First

Daniel, 2026-12-12: "it needs to replace the questionnaire because goals should take priority over preferences… after the user selects a goal it can follow up with any missing data like age, height, strength numbers, body movements etc. the goal should come first. It should go in the dashboard if the user hasn't selected one yet."

### Changed
- Onboarding now starts with the goal. New order: waiver → intro → **goal tree** (category → branch → goal → level, with a goal time for races) → about you (name, age, weight, height) → **what the goal needs** → equipment → training profile → stiff joints. 7 or 8 steps (the "what the goal needs" step is skipped when the goal asks for nothing, so the progress bar adapts).
- The goal replaces the old goals, experience and priorities-ranking questions. The goal's top priorities lead the ranking (the ranking is still editable in Build Your Program), and the goal's level sets the experience level (Beginner/Intermediate/Advanced; Competitor reads as Expert).
- "What the goal needs" asks only for what that goal measures: the squat, deadlift and bench 5-rep maxes the goal's benchmarks use (all optional), and the bodyweight skills it names (tick what you can do; none ticked means none yet). A marathon asks for a squat; calisthenics asks for skills; a goal that needs neither skips the step.
- "Not sure yet? Skip this" is on the goal step. A skipped goal falls back to the old experience question and all three lifts, with a balanced default ranking.
- A bench press 5-rep max now seeds the bench benchmark, the same way squat and deadlift already did.

### Added
- Dashboard: **Pick your goal** card until a goal is chosen (also on the new-player welcome screen). Once a goal is set, a **Finish setting up** card asks for any lifts and skills it still needs; saving rebuilds the program (mesocycle week kept). "Not now" hides it on the dashboard; it stays on the Goals page.
- Goals page: the same "Finish setting up" card under the current goal, and picking a goal tells you if details are missing.
- `goals.mjs`: `goalNeeds`, `missingForGoal`, `primaryGoalsFor`, `EXPERIENCE_FOR_LEVEL`. New module `views-goal-setup.mjs` (onboarding goal step, the needs step, dashboard cards).

### Fixed
- The browser test (`tests/e2e/port.e2e.mjs`) listed the nav without the Goals tab and walked the old onboarding; both updated. (It still reports a `version.json` 404 on a plain dev server because that file only exists in a real deploy.)

## [7.13.0] - 2026-12-12: Goals Are a Tree, With Four Levels

### Changed
- Goals is now a tree: category → branch → goal → level. Running splits into Distance running (5K, 10K, half marathon, marathon, ultra), Short track running (sprints, 400m, middle distance, hurdles, steeplechase) and Trail & obstacle racing. 12 categories and 80 goals cover running, strength sports, physique, fat loss, CrossFit and fitness racing, cycling/swimming/rowing/triathlon, combat sports, team and racquet sports, outdoor and adventure, mobility, health and longevity, and military/police/fire (`goal-catalog.mjs`).
- Every goal has four levels: Beginner, Intermediate, Advanced, Competitor. The level sets the benchmark targets; benchmarks that only make sense higher up (a muscle-up, a front lever) appear from the level that can reach them.
- The stored goal is now `{ id, level, goalTimeSecs? }`. Goals saved by 7.10.0 are read as a tree goal at a level (CrossFit Games → CrossFit Competitor, Regionals → Advanced, HYROX Nationals → HYROX Competitor, Marathon → Intermediate, Marathon with a goal time → Advanced). CrossFit and HYROX targets are unchanged at those levels; Marathon strength targets are slightly lower.
- Goal times now work for the 5K, 10K, half marathon and marathon, and are optional. Short races read two parts as minutes:seconds.

### Changed (splash)
- The launch splash shows the main dragon logo (`dragon-logo.webp`) instead of the lifter emoji (`app.mjs` `splash()`), sized `min(160px, 42vw)` so it fits phones (PR #72).

### Added
- New measurements: training days in the last 7 days, and mobility sessions in the last 7 days.
- `Docs/GOALS_TREE.md`: how the tree works, how to add a goal, honesty rules and next paths.

### Fixed
- Typing a goal time and tapping "Pick this goal" lost the tap, because the field's change re-rendered the page before the button was pressed. The re-render is now deferred.
- The pace row can never be measured (the app doesn't track distance), so it used to stop a marathon goal from ever reaching "Ready to peak". It is now shown as guide-only and does not count.

### Tests
- `Web/local-app/tests/splash-logo.test.mjs`: the splash uses the dragon logo, has no lifter emoji, and the logo is precached.
- `tests/goals.test.mjs` rewritten for the tree: unique ids, four-value tables that never decrease, legacy mapping, new measurements, every goal's program direction, short-race times, the pace rule.

## [7.12.0] - 2026-12-11: Quarantine Pauses Social Actions; Moderation Digest

### Changed
- A quarantined account's workouts stay hidden from other players and now also refuse kudos, new duels to or from it, and acceptance of pending duels. The refusals use the same generic wording as blocks, so the other player can't tell the account is under review (`social-api.mjs`).
- Only the account holder sees its status: `GET social/profile` returns `quarantined`, and the Community tab shows a notice with help@batesai.org. Other players never receive the flag.
- `FLAG_REPORTERS` and `FLAG_DAYS` are exported so the digest uses the server's thresholds.

### Added
- `npm run moderation:digest` (`scripts/moderation-digest.mjs`): read-only aggregate digest from production D1 with decisions and suggested changes for help@batesai.org. It selects counts and 8-character ids only, never names, emails or report text. It runs on demand, not on a schedule.

### Tests
- `Server/tests/social.test.mjs`: quarantine pauses kudos and duels both ways; the flag is visible only to the account; the existing profile assertions include the flag.
- `Server/tests/moderation-digest.test.mjs` (7): thresholds, decision lines, no names or report text in the digest or its queries, quiet period, proposals only.

## [7.11.0] - 2026-12-10: Automatic Injury Accommodation

### Added
- Logging pain mid-workout now adjusts the program itself — no rebuild button, no questions, no coach. A stop-flagged lift is swapped out for a safe substitute, pain naming an area (e.g. Shoulder) routes around every lift loading that area, and deleting the pain entries lets the lift back in (`program-model.mjs` `accommodatePain`, `pain-rules.mjs` `stopAreas`). The mesocycle keeps its week, and what changed is recorded in "What your program learned" and the Program page's "What changed" card.
- Pain that arrives from another device (account sync) accommodates the program the same way a local entry does (`core.mjs` `syncPainLog`).

### Changed
- Watch-level pain still leaves the lift in the program; it is eased at prescription time (one set fewer, load held) by the existing `prescribeSets` / `micro-cycle.mjs` regulation.
- The Train view no longer tells the player to rebuild after logging pain: the pain chip reads "removed from your program" and the Log pain sheet says the program swaps the lift out automatically.

### Tests
- `tests/auto-accommodation.test.mjs` (8): stop flag auto-swaps on save, mid-cycle mesocycle week kept, area-based routing, watch flag eases without changing the program, mild entries change nothing, deleting entries lets the lift back in automatically, no-op without a generated program, `stopAreas` thresholds.

## [7.10.0] - 2026-12-10: Goals Section — Pursue a Goal, the App Guides You There

### Added
- New Goals section (sidebar + Train group on phones): pick a pursuit goal — CrossFit Games athlete, CrossFit Regionals athlete, HYROX Nationals athlete, Marathon runner, or Marathon runner with a goal time — and the app measures where you stand against what the goal demands, then trains you toward it.
- Picking a goal re-derives the program and mesocycle automatically from the goal (its top priorities first, your other priorities kept after them in your order); the mesocycle week is kept, the new direction applies from today. Switching goals re-derives; clearing a goal keeps your ranking and drops the goal. No coach chat, no manual mesocycle controls (`goals.mjs`, `views-goals.mjs`).
- Assessment from data the app already has: 5RMs and logged sets (estimated 1RMs), best single-set reps, bodyweight skills ticked on the Equipment tab, weekly Zone 2 minutes, longest session and metcon sessions per week. Benchmarks with no data say "Not measured yet" and what to log — nothing is invented, and population estimates are never presented as your own numbers.
- Milestones (Build the base → Get competitive → Ready to peak) that re-measure every time you log training, plus a plain-words "What your goal changed" line on the Program page (`program-model.mjs` `explainProgram` / `explainChanges`).
- Marathon goal-time math: required pace from the goal time (exact: 26.21875 mi / 42.195 km), weekly mileage by goal time (55 mi ≤3:00, 45 ≤3:30, 40 ≤4:00, 35 ≤4:30, 30 slower) converted to weekly running minutes at easy pace (goal pace + 75 s/mi).
- The goal lives in the Build Your Program answers (`pursuitGoal`), so it syncs with the rest of the answers and needs no migration.

### Notes
- Benchmarks are the app's own training targets, NOT official qualifying standards. CrossFit Games and HYROX spots are earned through their actual qualifiers — the section says so in plain words in the UI and in `goals.mjs`. Strength targets scale with bodyweight and sex (e.g. Games back squat 2.0× bodyweight for men, 1.6× for women).
- The app doesn't track run distances yet, so run pace is always "Not measured yet" — log runs as Zone 2 sessions and the weekly volume still counts.
- To add a goal: add one entry to `PURSUIT_GOALS` in `goals.mjs` (id, name, icon, blurb, priorities, benchmarks). Nothing else needs to change.
- Version note: automatic injury accommodation ships in the same release as 7.11.0.

### Tests
- `tests/goals.test.mjs` (11): catalog, goal validation, marathon pace/mileage/minutes (exact numbers), priority derivation per goal, program direction per goal, switch/clear, assessment gap math from 5RMs/logged sets/skills/cardio, sex-scaled targets, missing-data handling, milestone re-measurement, mesocycle week kept on goal pick (and restarted without the flag), pursuit goal named in explanations and change lists.

## [7.9.2] - 2026-12-11: Quarantine Counts Only Established Reporters

### Changed
- An account is quarantined from feeds and leaderboards only when three distinct reporters report it within 30 days and each reporter's account is at least 7 days old (`MIN_REPORTER_AGE_DAYS`, `social-api.mjs` `flaggedIds`). Before this, three brand-new sign-ins could hide anyone.
- The report sheet now says reports are saved for the Endgame team to review, and states the 7-day rule. It no longer implies a review inbox exists. Review is by hand: see `Docs/MODERATION.md`.

### Tests
- `Server/tests/social.test.mjs`: a fresh reporter does not count; the same three reports quarantine once that account is a week old.

## [7.9.1] - 2026-12-10: Box Squat Note Shows the Reps It Prescribes

### Fixed
- The box squat note gave the planned minimum reps (6) while the rows prescribed the back-squat progression's reps (8). The note now states the reps the rows prescribe (`program-model.mjs` `boxSquatSets`).

### Tests
- `tests/box-squat.test.mjs` now builds exercises the way the app does (`targetRepMin` from `repMin`, `baseName` copied on) and checks that the note's reps match the rows and that the box load is the note's back-squat figure × 0.9.

## [7.9.0] - 2026-12-10: Box Squats From Back Squat Equivalence; Accessories Keep Their Rep Range

### Changed
- Barbell box squats are programmed as the back squat they are equivalent to. The box load is the back-squat prescription × 0.9 (`BOX_FACTOR`), rounded to loadable plates, and the note reads "as hard as X lb back squat". A logged box squat at W lb counts as a back squat at W / 0.9 for the next prescription; a session with both a back squat and a box squat uses the back squat only. Assumption: box squat ≈ 90% of back squat; it is a single constant, change it if your box squats run differently.
- Wave and block schemes (5/3/1-style and 8/5/2 reps, % of training max) apply only to heavy strength lifts (`heavy` in the catalog). Before this, a Get Stronger goal put accessories on those schemes, which ignore the planned rep range (2-rep sets on leg extensions). Accessories now progress through their own range (`smart-coach.mjs` `prescribe`).

### Notes
- Myo-reps and rest-pause sets (e.g. "15/5" on calves and the pec deck) are intentional: an activation set at the top of the range, then 5-rep mini-sets. They are not rep-range errors.

### Tests
- `tests/box-squat.test.mjs` (4): box estimate = back estimate × 0.9, programmed box load with "as hard as" note, logged box squats counted as back squats / 0.9, same-session back squat takes precedence.
- `tests/accessory-schemes.test.mjs` (2): accessory stays in 8-12 during a block week; heavy lift keeps the block reps.

## [7.8.1] - 2026-12-10: Bodyweight Skill Drills Never Get a Load

### Fixed
- Skill drills were given barbell estimates from the name: "Box Pistol Squats" matched the squat rule (135 to 160 lb), "Incline Push-ups" matched the incline-press rule (130 lb), "Nordic Curl Negatives" matched the curl rule (30 lb). Bodyweight names now match first and skill items never get an estimate (`program-model.mjs` `LOAD_RULES`, `estimateLoad`).
- Skill reps were read as the planner default (8) when the drill said "5 each leg" or "3 (5 s down)". The count is now the rep target; the qualifier is in the name, e.g. "Skill: Box Pistol Squats (each leg)" 3 x 5 (`gymnastics.mjs` `skillDrill`).
- Skill items use bodyweight tracking (added weight, not a barbell load) (`core.mjs` `makeExercise`).
- `MODEL_VERSION` 6: saved generated programs rebuild on load with the corrected rules.

### Tests
- `Web/local-app/tests/skill-loads.test.mjs` (6): no load for bodyweight names, loads kept for barbell lifts, pistol reps and name, tempo negatives, a grid of gear and skill profiles checking every skill item.

## [7.8.0] - 2026-12-10: Week-to-Week Regulation from Reps, Sets and Pain

### Added
- **Micro-cycle regulation** (`Web/local-app/micro-cycle.mjs`, wired in `program-model.mjs` `prescribeSets`): each lift's next prescription uses its last session. Clean week (every set at the top of the range): +1 set and one load step up. Missed set, or pain flagged on the lift: one set fewer and load held. A set below the rep range: load held. Details: `Docs/MICRO_CYCLE.md`.
- Sessions record `plannedSets` and the planned rep range per exercise (`views-train.mjs` `finishSession`).
- Tests: `Web/local-app/tests/micro-cycle.test.mjs` (9).

### Changed
- Watch-level pain now changes the next prescription (one set fewer, load held) instead of only showing a chip.
- `sw.js` cache `endgame-local-v2.17.0-css-2a90d122`; `micro-cycle.mjs` added to the build list.

## [7.7.0] - 2026-12-10: Per-Exercise Pain Log

### Added
- **Pain log per exercise** (`Web/local-app/views-train.mjs` "Log pain…" sheet and status chip, `local-game.mjs` `logPain`/`removePain`/`painRestrictions`, `core.mjs` `syncPainLog`): area, severity 1–10, when (during / after / next day), optional note; history with delete. Entries sync to the account.
- **Server history** (`Server/migrations/0008_pain.sql` `ef_pain_events`, `Server/functions/_lib/pain-api.mjs`, `GET/POST /api/endgame/pain`, `POST /api/endgame/pain/delete`). Restrictions are computed on the server from stored entries, never taken from the client.
- **Shared rules** (`Web/local-app/pain-rules.mjs`, byte-identical copy in `Server/functions/_lib/`): watch = any entry in 14 days; stop = severity 7+ or two entries of 4+ in 28 days; review flag = severity 7+ or three entries of 4+.
- **Generator honours stop flags**: `generateProgram(..., { avoid })` and the planner's `ranked()` skip flagged movements; swap and substitute suggestions exclude them; the Program view lists flagged lifts still in the program, with Build Your Program to rebuild.
- Tests: `Server/tests/pain-api.test.mjs`, `Web/local-app/tests/program-pain.test.mjs`.

### Changed
- Account deletion removes `ef_pain_events` rows.

### Not yet
- Watch-level entries do not change prescriptions yet (micro-cycle regulation is next).
- Stop flags apply when the program is rebuilt; the active program is not changed automatically.

## [7.6.0] - 2026-12-10: Duel & Social Achievement XP Credited to the Hero

### Added
- **Duel and social-achievement XP reach the hero (`Server/functions/_lib/social-api.mjs` `socialXp`, `GET /api/endgame/social/xp`, `Web/local-app/local-game.mjs` `creditSocialXp`)**: win 150 / tie 75 / loss 25 per settled duel, plus each unlocked social achievement's listed XP. The server total only grows; each device credits just the increase on sign-in, so nothing is paid twice and every device converges. Previously these amounts were shown but never added to XP.
- Tests: `Server/tests/social-xp.test.mjs`, `Web/local-app/tests/social-xp-credit.test.mjs`.

### Known limits
- XP is credited on sign-in (or app open while signed in). A duel that ends while the app stays open is credited the next time the app signs in, not mid-session.

## [7.5.0] - 2026-12-03: World-Class Social Game, Cloud Workout Sync, 188 Exercise Guides & Muse Phone Handoff

### Added
- **Bidirectional Cloud Workout & Progress Sync (`account-sync.mjs`, `core.mjs`, `engine.mjs`, `Server/functions/_lib/endgame-engine.mjs`)**: Web workouts upload automatically to `/api/endgame/state` with `web:<pattern>:<name>` validated exercise IDs, `clientRev`/`updatedAt` merge conflict handling, deletion tombstones (`deletedSessions`), and automatic `social/profile` bodyweight/sex sync for fair DOTS & relative volume scoring.
- **Full Online Social-Game Web UI (`views-community.mjs`, `app.mjs`, `views-train.mjs`)**:
  - Live **Friends & Group Feed** with 5-emoji interactive **Kudos** (`💪`, `🔥`, `👏`, `🐉`, `🏆`) and PR badges (`social/feed`, `social/kudos`).
  - **Weekly Friend Duels** (`social/challenges`, `social/challenges/respond`) with 1-tap `⚔️ Duel` from Friends, live head-to-head bars on Community and Dashboard, and +150 XP winner payouts.
  - **Online Weekly Quests & Social Achievements** (`social/achievements`) surfaced in Community > Quests & Achievements.
  - **In-Workout Live Boss HUD** showing real-time Gym Party co-op boss HP while logging sets.
  - **Upgraded 1080×1080 Share Cards** with Hero Class, Rank/Title, Streak, Weekly Volume, and Boss victory highlights.
- **188 Curated Exercise Guides (`exercise-guides.mjs`)**: Ported all 173 guides from `ExerciseGuide.swift` plus 15 gymnastics/equipment skill drills so every programmed lift, warm-up, mobility drill, skill, and cardio block has form cues, steps, safety alerts, easier/harder options, and effort guidance — accessible from both active workouts and the Program page (`?`).
- **1-Tap Program & 2+ Sessions/Day Launching (`views-programming.mjs`, `views-train.mjs`, `program-model.mjs`)**: Direct `Start` buttons on Program day cards and extra sessions, `✓ Done` week/day badges, live plan preview in `Build Your Program`, and **SmartCoach Fatigue Check** with 1-tap **Take Deload Week Now** (`skipToDeload`).
- **Muse Phone-App Handoff (`HANDOFF_MUSE.md`, root `package.json`, `scripts/verify-all.sh`)**: Zero-Mac-dependency `npm test` / `npm run build:web` / `npm run verify` workflow and complete deployment/architecture documentation.

### Fixed
- **Service Worker API Bypass (`sw.js`)**: Excluded `/api/` paths from service worker fetch interception so local and hosted OAuth/API calls never hit the static asset cache or intercept mock routes.
- **Synchronous QR Rendering (`core.mjs`, `views-community.mjs`)**: Registered `paintQR` on `onAfterRender` so Gym Party and Player Card QR SVGs render deterministically on every paint.
- **Preference Learning Overlap (`learning.mjs`)**: `basicallySame` now recognizes same-pattern lifts sharing ≥ 0.5 primary/secondary muscle overlap (e.g. Kettlebell Swings ↔ Dumbbell RDLs).

### Tests
- Unit + Server: 187/187 pass (including `exercise-guides.test.mjs`, bidirectional `account-sync.test.mjs`, `program-model.test.mjs`).
- Playwright E2E: 26/26 pass across desktop (`1280×860`) and mobile (`390×844`, `360×740`, `932×430`).
- macOS SwiftUI Release build + `-ef.selftest`: 304/304 pass.

## 2026-12-02 f: Phone bottom bar, answers follow you to every device (web)
- Phones (and any screen under 900 wide or 560 tall, e.g. a phone in landscape): five bottom tabs instead of 4 + "More". Like sections are grouped: Home · Train (Workout, Program, Equipment, Tools) · Progress (Progress, Quests, Awards) · Community · Settings. A sticky sub-tab strip switches sections inside a group; each bottom tab reopens the section last used. Program is now one tap away (it was hidden in More). Desktop sidebar unchanged.
- Fix: signing in on a new phone asked every onboarding question again. Root cause: production D1 was missing migrations 0003/0004 (`ef_raid_rewards`, `ef_state.write_id`), so every signed-in load and save of the account answers failed; the app read a failed load as "new account". Migrations applied; the state endpoints no longer fail when raid rewards can't be read.
- A signed-in player whose account save can't be read gets "Couldn't load your account · Try again" instead of onboarding.
- Answers sync between devices: answer edits are time-stamped (`training.answersAt`, cloud `port.updatedAt`); on load the newest copy wins (pull rebuilds the program, mesocycle week kept; push uploads). Answers mapped from the old web app never override real answers, and a device holding only those defaults pulls reviewed answers from the account.
- Tests: unit 149 (sync rules, nav groups), e2e 26 (computer → new phone restore + phone edit adopted by the computer, failed load → Try again, bottom bar at 390/360/932×430).

## 2026-12-02 e: Max daily workout time, priority-based extra sessions, clearer schedule question (web)
- "Max main session length" replaced by "Max daily workout time": main session, warm-up and every extra session fit inside it, in every mesocycle week (ramped sets come back off first). Empty = no limit.
- Session length is now worked out from the work: the shortest main session that reaches the week's set floors (was a lookup table; muscle-first auto programs missed floors in 233/432 cases, now mostly sub-set rounding).
- Sessions never run past their limit: fitTime trims spare sets first, then accessories; cardio days shorten instead of losing their main work.
- Extra sessions follow priorities: mobility ranked last = 0 mobility sessions (was one every training day); first = every day; 55+ or sore spots = at least 2. Zone 2 follows conditioning/fat loss/longevity; steps walk and recovery fill the rest; nothing repeats in a day.
- Extra sessions show inside their day's card (Midday steps, Afternoon zone 2, Evening mobility, Before bed recovery), with per-week minutes.
- Schedule asked as two cards: "Same days each week" or "Days on, days off"; fixed the squashed Days per week box on phones.
- Render re-entrancy guard (a number box committing on blur could throw during a re-render).
- MODEL_VERSION 5: saved generated programs rebuild, mesocycle week kept. Old saves with a fixed session length keep it until rebuilt from the sheet (then shown as the daily limit).

## 2026-12-02 d: Joint-stress repeat limits (web)
- joints.mjs: every lift scored 0–3 on shoulder, elbow, wrist, knee, hip, low back (pattern + implement rules).
- The same exercise appears at most 1–3 days/week by its peak joint stress; selection rotates variations.
- Joint care (longevity top 3, age 55+, any injury): one fewer day for stressful lifts; isolation patterns (lateral raises, flyes, curls, extensions) max 2 days/week.
- Enforced in generation, frequency/volume fill, a final regulate pass, program swaps and the audit.
- MODEL_VERSION 4: saved programs rebuild automatically from their answers, mesocycle week kept.
- Sweep: longevity-top-3 weeks with the same lateral raise 3+ days went from 44 to 0 (2,520 programs).

## 2026-12-02 c: Schedule modes + mesocycle choice (web)
- Schedule: Days of the week OR Days on / days off (1–6 on, 1–3 off, repeating from build day).
- Rebuild offers: continue the mesocycle (changes start today) or restart at week 1.
- Main session length is a typed box; empty = auto.

## 2026-12-02 b: Workout UX + smarter sessions (web)
- ✓ Complete Exercise under every exercise: logs its sets, folds it to a one-line summary (Edit reopens).
- Compact workout cards.
- Best-estimate weights for every lift (planned or added) from 5RMs, else experience/sex/bodyweight/age.
- 1–4 sessions/day: max one strength + one cardio a day; extras are mobility, steps walk, recovery.
- Session length auto-sized to the work (optional max).
- Age is a typed number; scroll position kept when editing answers; shield emoji removed.

## 2026-12-02: Two-a-days (web)
- Build Your Program asks sessions per day (default 2, optimal) and second-session length (15–60 min).
- PM session = zone 2 or mobility/balance by ranked priorities; adds no lifting volume, capped at its time limit.
- Saves from before this keep 1 session/day until rebuilt.

## [7.3.0] - 2026-11-29 (web, branch `worldclass-round3-2026-11-29`, not deployed)

### Changed
- One **Program** tab: the player's single program generated from their answers plus its mesocycle, and **Build Your Program** to rebuild from edited answers ("What changed" and "Why this program" in plain words). The Mesocycle tab is merged into it.
- Workouts are prescribed for the current calendar mesocycle week: sets ramp (rounding shared across the week), deload halves them, target RIR and rest on every lift, loads from SmartCoach.prescribe, the optional 5RMs, or a calibration note.
- Onboarding: goals pre-order the priority ranking, one experience question, optional 5RMs, preferred weekdays, touch/keyboard drag-to-rank.
- Generator: MEV floors for the #1 priority, exhaustive placement with upper/lower repair (no back-to-back same-region hard days in the sweep), injury-filtered drills and warm-ups, major groups twice a week, 4 lifting days for muscle/strength-first 4-day weeks, #3 priority always counts, Elbow handling.
- Existing players on any old program are rebuilt from their answers; history, XP, records and streaks untouched.

### Removed (archived in `_archive/prebuilt-programs-2026-11-29/`)
- The 16 prebuilt programs, Quick Program Builder, Combine Programs, Create Your Own Workout, the old wizard generator, mesocycle templates/phase editor, Drop and Reset All Programming. The engine keeps only a frozen list of v7 catalog movement names so old cloud saves validate.

### Tests
- 112 web unit (new: migration per old program shape, per-answer sensitivity, calendar mesocycle, prescriptions, swaps, E1-E4 sweeps, science.mjs cross-check, archive guard), 34 server, 20 Playwright e2e (new: onboarding → Program → touch-drag priorities → Rebuild → program changes).

## [7.2.0] - 2026-11-28 (web port, branch `web-port-of-mac-2026-11-28`, not deployed)

### Added
- Priority-weighted program generator (ranked priorities, age tiers 40+/55+, sex, training age, injuries, equipment, days, session length) on a function-by-function port of SmartPlanner.swift and SmartCoach.swift; one mesocycle with volume ramp, falling RIR and a deload.
- Program combiner: any of the 16 catalog programs plus "My priorities" merged into one program; edits never push a muscle past its MRV.
- Onboarding priority ranking and training profile steps; Settings Programming Profile editor.
- Gym Party QR through BatesAI sign-in with `?party=CODE` auto-join; vendored QR library (CSP `script-src 'self'`).
- Mac screens: Your Training, warm-up and duel cards, workout menu, past-workout editing, avatar creator, feed report/block.
- Server-backed leaderboard, group, raid and friends when signed in.
- Tests: 60 web unit, 34 server, 11 Playwright e2e.

### Fixed
- Wrist injury with bodyweight-only gear gave 0 chest sets and 0:N push:pull; neutral-wrist push-ups are now added.
- "Replace current program?" sheet never appeared; combiner buttons wrapped at 360px.

### Known gaps
- Web workouts are not uploaded; editing past workouts does not recalculate XP; back-to-back lower-body days possible; some muscle-first floors sit just under MEV; branch conflicts with `origin/main` in 10 files.

## [7.1.0] - 2026-11-28 (web port, branch `web-port-of-mac-2026-11-28`, not deployed)

### Added
- Web app rebuilt as a port of the Mac app, mobile friendly: Mac section order and names, phone tab bar, splash, optional sign-in, household players with PINs, 7-step onboarding with the Mac waiver, 16 Mac programs, program builder, Quick Program Builder, Create Your Own Workout, live workout logging, Progress, Mesocycle, Tools, Community (10 sections), Settings.
- Gym Party on the web: QR code and 6-character join code, shared co-op boss, 2-second polling via new `/api/endgame/party/*` endpoints and migration `0005_gym_party.sql`, offline pass-the-phone mode.
- Unit tests ported from EngineSelfTest (44 web, 27 server) and a Playwright e2e suite (6 tests).

### Removed
- Apple Health and Game Center from the web app; a test fails if either name, or the internal engine name, appears.

### Fixed (adversarial check against the Swift source)
- PR detection now matches GameRules.detectPRs (best set per rep count; e1RM baseline fixed before comparing). Before, two sets at the same reps counted twice and set order changed the count.
- Hero class now uses the last 28 days of sessions with shares rounded to 0.001, as LocalGame.affinity does; it used lifetime totals.
- Quest, achievement and raid XP now also counts toward season XP (LocalGame.award).
- Raid hits are skipped when damage is 0.
- Session checks keep exercises with no counted sets, cap at 120 exercises / 80 sets, and use the Mac flag name `weight_cap`.
- Tools: 1RM, TDEE and macros truncate like the Mac's `Int()` (2,000 kcal maintenance fats: 66 g, not 67); BMI category uses the unrounded value and shows one decimal.
- Progression: last performance merges every entry of the same exercise in a session.

## [1.0.0] - 2025-11-02

### 🎉 Initial Release

#### Added
- **Complete macOS app** with SwiftUI interface
- **Smart data persistence** with automatic JSON storage
- **Python integration** for custom workout program generation
- **Progress tracking** with charts and analytics
- **Rest timer** with 90-second countdown and audio notifications
- **Export/Import functionality** for workout data backup
- **Pre-loaded workout templates**:
  - 5/3/1 Wendler
  - Starting Strength
  - Push/Pull/Legs
  - Upper/Lower Split
- **Menu bar integration** for quick access
- **Keyboard shortcuts** for common actions
- **Dark mode support** with automatic theme switching
- **Streak calculation** for consecutive workout days
- **Real-time volume tracking** and statistics
- **Multiple tabs**: Dashboard, Workouts, Programs, Progress, History, Settings

#### Features Implemented

##### 1. Data Persistence
- Automatic save/load of workout sessions
- JSON-based storage in `~/Documents/workout_tracker/`
- Separate files for sessions and programs
- ISO 8601 date encoding

##### 2. Python Integration
- Direct integration with `workout_routine_generator.py`
- Generate custom programs with specific duration and frequency
- Automatic JSON output for Swift consumption
- Cross-platform path detection
- Comprehensive error handling

##### 3. Progress Tracking
- Dashboard stats (today's workouts, weekly count, streak, volume)
- Swift Charts integration (macOS 13.0+)
- Weekly activity bar chart
- Volume over time line chart
- Total workouts, average volume, streak calculation

##### 4. Workout Logging
- Start workout → Add exercises → Log sets → Complete flow
- Real-time volume tracking
- Muscle group categorization
- Visual checkmarks for completed sets

##### 5. Rest Timer
- Automatic 90-second countdown after each set
- Audio beep notification
- Non-blocking background operation
- Configurable default rest time

##### 6. Export/Import
- Export all sessions to JSON
- Import and merge workout data
- Keyboard shortcuts (`⌘⇧E`, `⌘⇧I`)
- Save panel integration

##### 7. Menu Bar Extra
- Quick access without opening main window
- Open WorkoutTracker
- Quick Log Workout (`⌘⌥L`)
- View Today's Progress
- Current streak display
- Quit option

#### Technical Improvements
- **Enhanced Python script** with:
  - Cross-platform path support
  - Comprehensive logging
  - Input validation
  - Error handling
  - Type hints
- **Improved PythonGeneratorService** with:
  - Multiple path search locations
  - Robust error messages
  - JSON validation
  - stderr capture
- **Zero dependencies** - Built entirely with standard frameworks
- **Clean architecture** - MVVM-inspired pattern with singleton services
- **Comprehensive documentation**:
  - README.md with full usage guide
  - Inline code comments
  - Docstrings for all major functions
  - Quick reference guides

#### Documentation
- ✅ Comprehensive README.md
- ✅ Detailed usage guide
- ✅ Keyboard shortcuts reference
- ✅ Data models documentation
- ✅ Troubleshooting guide
- ✅ Architecture overview
- ✅ Python integration details
- ✅ Contributing guidelines

#### Build & Distribution
- Swift Package Manager configuration
- macOS 13.0+ minimum requirement
- Apple Silicon and Intel support
- Lightweight binary (<5 MB)
- Fast startup (<1 second)

### Known Limitations
- macOS only (iOS/watchOS support planned for v2.0)
- Charts require macOS 13.0+ (graceful degradation on older systems)
- Python 3.10+ required for program generation
- No iCloud sync yet (planned for v1.1)

---

## [Unreleased]

### Planned for v1.1
- [ ] iCloud sync between devices
- [ ] Body measurement tracking
- [ ] Custom exercise library with search
- [ ] Photo attachments for exercises
- [ ] Workout notes with RPE (Rate of Perceived Exertion) tracking
- [ ] Personal record (PR) tracking and notifications
- [ ] Advanced analytics dashboard
- [ ] Workout templates marketplace

### Planned for v2.0
- [ ] iOS companion app
- [ ] Apple Watch integration
- [ ] HealthKit integration
- [ ] Social features (share workouts, compare with friends)
- [ ] Video exercise demonstrations
- [ ] Form check with camera
- [ ] Nutrition tracking integration
- [ ] Workout reminders and notifications

---

## Version History

### [1.0.0] - 2025-11-02
- Initial production-ready release
- All 7 core features implemented
- Comprehensive documentation
- DMG installer created

---

## Links

- **Repository**: https://github.com/yourusername/WorkoutTracker
- **Issues**: https://github.com/yourusername/WorkoutTracker/issues
- **Releases**: https://github.com/yourusername/WorkoutTracker/releases

---

**Note**: For detailed commit history, see [GitHub Commits](https://github.com/yourusername/WorkoutTracker/commits/main).

## 1.1.0 beta — 2026-11-18

- Consolidate the richer native training/game branch and preserve existing profiles.
- Facebook-only web and native authentication, persistent sessions, secure native handoff.
- Responsive training companion with account saves, workout recovery, progression, XP, quests and private friend invitations.
- Scoped BatesAI deployment, privacy/deletion instructions, local-only verification and disabled GitHub compute.
- Known release gate: Meta credentials/live-mode configuration and real Facebook authentication still required. Native/web logs remain separate; no stable release is asserted.
