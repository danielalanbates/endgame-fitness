<!--
  WEB_PORT_SPEC.md
  Endgame Fitness

  Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-->

# Endgame Fitness: web port spec (Mac app → mobile-friendly web)

> **Deviation (Daniel, 2026-11-29):** the web app does NOT port the Mac Programs and Mesocycle tabs, the 16-program catalog,
> the program wizard, Quick Program Builder, Create Your Own Workout or the phase editor. It has one **Program** tab (the
> player's single generated program + its mesocycle) and **Build Your Program**. Rows below that describe those Mac screens
> (Welcome "Programs and Phases" row, tabs 3 and 5, the dashboard "ready-made program" text, the fixed 12-workout microcycle,
> "Browse Programs") are the Mac reference only. Current web behaviour: `Docs/PROGRAMMING_MODEL.md`.

Status: spec only, 2026-11-28, branch `web-port-of-mac-2026-11-28`.
Source of truth: `App/Sources/EndgameFitness/*.swift`. Where this doc and the
Swift disagree, the Swift wins. File/line references are to that folder.

Owner decisions applied:

- **Remove entirely**: Apple Health / HealthKit and Game Center. No
  substitutes, no UI text, no settings, no Community section. (The Mac
  `CommunitySection.gameCenter` case and `GameCenterPane` are not ported;
  the archived `steps_8k` quest stays archived.)
- **Keep**: Gym Party, as a first-class web feature (section 9).
- Never show the phrase "Endgame Engine" anywhere in the UI.
- Copyright line in footers/headers: `Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.`

How faithful this is: navigation, screens, labels, onboarding, the wizard,
catalog programs, mesocycle templates, game rules (XP, levels, quests,
achievements, talents, streaks, raids, seasons, challenges, hero class),
progression and tools are copied exactly. **SmartPlanner** (1,981 lines) and
**SmartCoach** (689 lines) are summarised by step and constant; the web port
must transliterate those two files function-for-function rather than
re-derive them from this doc (they are pure and deterministic, and
`EngineSelfTest.swift` gives golden cases to port as tests).

---

## 1. Launch flow

`RootView.swift` decides the stage, in order:

| Stage | Condition | Screen |
|---|---|---|
| splash | first window only, 1.5 s, click/tap dismisses | `BrandSplashView` overlays whatever is underneath |
| signin | no BatesAI membership user | `MembershipSignInView` |
| picker | signed in, no local player selected | sign-in view + `membership.selectPlayer()` |
| onboarding | player not onboarded | `OnboardingView` (7 steps) |
| app | otherwise | `ContentView` (sidebar / tab bar) |

### 1.1 Splash
- Full-screen gradient `Brand.splash` (purple → blue → green, top-leading → bottom-trailing).
- Dumbbell icon 88pt white, title **Endgame Fitness** 44pt bold white, one random line 19pt medium:
  - The only bad workout is the one that didn't happen.
  - Success is the sum of small efforts repeated day in and day out.
  - Don't limit your challenges. Challenge your limits.
  - Great things never come from comfort zones.
  - Don't stop when you're tired. Stop when you're done.
  - Wake up with determination. Go to bed with satisfaction.
  - Strong roots, strong future.
- Fade in 0.6 s, auto-dismiss after 1.5 s, respects reduced motion.

### 1.2 Sign-in (`MembershipSignInView`)
- Icon (strength figure), **Endgame Fitness** (large title bold), subtitle "Real training. Epic progress. Your next level."
- While restoring: spinner "Restoring your session…".
- Buttons: **Continue with Google**, **Continue with Apple** (label becomes "Connecting…" while busy).
- Caption: "Use your existing BatesAI account. Your training answers stay on this Mac." (web: "…stay on this device.")
- Error text in red. Link "Privacy and data" → `https://batesai.org/endgamefitness/privacy.html`.
- Web: reuse the existing `/api/auth/oauth/google|apple?return_to=` flow.

### 1.3 Player selection
`selectPlayer()`: a BatesAI user id maps to one local player
(`ef.membership.playerLinks`). If no link: adopt the existing current player
when there are no links yet, else create a player named after the account's
`display_name` (symbol index 0, colour 0, no PIN).

The full picker (`PlayerPickerView`, used for household play and from Account):
- Title **Who's training?**; subtitle "Everyone on this device gets their own hero, quests and streak. Train together as a household group."
- Adaptive grid (min 130px) of tiles: circular gradient badge (84px) with the player's symbol, lock badge if PIN, name, "Level N · <rank band>".
- Last tile: dashed circle with "+", **Add player**.
- Button "Import a player from a backup…" (JSON file).
- Tile context menu: **Edit…**, **Delete…** → dialog "Delete <name>?" / "Delete permanently" / "Cancel", message "Their progress is erased from this device and their workout log is set aside."
- Editor (`LocalPlayerEditor`, title "New player"/"Edit player"): preview badge, field **Name** (errors: "Pick a name.", "Someone on this device already uses that name."), section **Avatar** (16 symbols grid, 8 colour dots), toggle **Lock with a PIN** with field "4-digit PIN" (edit: "New PIN (leave empty to keep)"), error "A PIN is 4 digits.", footer "Optional. A PIN keeps a sibling from logging sets as you; it isn't a password." Buttons Cancel / Create|Save.
- PIN sheet: badge, "Enter <name>'s PIN", field "PIN", error "That PIN doesn't match.", Cancel / **Unlock**.
- PIN hash: SHA-256 hex of `"<id>:<pin>"`.
- Symbols (SF → web emoji): strengthtraining 🏋️, run 🏃, yoga 🧘, cross-training 🤸, dumbbell 🏋️‍♂️ (or SVG dumbbell), flame 🔥, bolt ⚡, star ⭐, heart ❤️, leaf 🍃, crown 👑, shield 🛡️, hare 🐇, tortoise 🐢, pawprint 🐾, sun ☀️.
- Colours: brandPurple, brandOrange, brandGreen, brandBlue, brandYellow, pink, teal, red.

Rank band by level (`FitnessProfile.rankBand`): <5 Initiate, 5–9 Apprentice, 10–19 Iron Disciple, 20–29 Ironbound, 30–44 Vanguard, 45–59 Warbringer, 60–79 Champion, 80–99 Ascendant, 100+ Endgame.

### 1.4 Onboarding (`OnboardingView`, 7 steps)
Background gradient lightBlueBg → lightPurpleBg → lightGreenBg (top-leading → bottom-trailing). Top: 7 segment progress bar (filled = brandPurple, else gray 30%). Footer: **Back** (outlined, from step 1) and primary **Continue** (last step: **Get Started** with check icon), disabled until `canContinue`.

| # | Step | Content | Continue enabled when |
|---|---|---|---|
| 0 | Waiver | "⚖️ Important Legal Information" / "Please read carefully before proceeding"; scrollable sections 🏥 Medical Disclaimer, ⚠️ Assumption of Risk, 🛡️ Limitation of Liability, 🏢 Business Indemnification, ✅ Your Acknowledgment (copy verbatim from `WaiverStep`, WorkoutTrackerMac_Enhanced.swift ~4376); checkbox "I have read and agree to all terms, waivers, and disclaimers above" | box ticked |
| 1 | Welcome | Big icon, gradient title **Endgame Fitness**; feature rows: Smart Progression / "Next-session targets worked out from your own logged sets"; Programs and Phases / "16 ready-made programs, a program builder and mesocycle phases"; 876 Exercises / "Searchable by muscle and equipment, each with step-by-step instructions"; Progress Tracking / "Personal records, weekly sets per muscle and a 12-month calendar" | always |
| 2 | Basic info | "Tell us about yourself" / "Four quick answers to calibrate your programs."; segmented Imperial/Metric; **Name** ("Your name"); **Age** ("34", digits, max 3); imperial: **Weight (lb)** ("150"), **Height** ft picker 3–7 + in picker 0–11; metric: **Weight (kg)** ("68"), **Height (cm)** picker 120–220. Defaults weight "150", height "64" in. Storage is always lb/inches (kg×2.20462, cm/2.54). | name non-empty, age int, weight & height numeric |
| 3 | Goals | "What Are Your Goals?" / "Select all that apply"; multi-select cards (see below). First selection shows alert "⚕️ Medical Reminder" with button "I Understand" | ≥1 goal |
| 4 | Experience | "💡 Experience Level" / "This helps us suggest appropriate weights and programs"; 🌱 Beginner (green), 💪 Intermediate (blue), ⚡ Advanced (purple), 🏆 Expert (orange). Default Beginner | always |
| 5 | Equipment | "🏋️ Available Equipment" / "We'll customize exercises for your setup"; 🏋️ Full Gym Access, 🏠 Home Gym, 💪 Minimal Equipment, 🤸 Bodyweight Only. Default Full Gym | always |
| 6 | Strength | "💪 Strength Assessment" / "Help us calibrate your program"; "What weight can you lift for 5 reps?"; Bench Press (5RM) placeholder "Weight in lbs (e.g., 185)", Squat (5RM) "…225", Deadlift (5RM) "…275" (metric: "Weight in kg (e.g., 84)" etc.); hint "💡 Don't know? Just estimate - we'll adjust as you progress" | all three filled |

Goal cards (icon, name, blurb, colour): Build Muscle "Add size with hypertrophy work" purple; Get Stronger "Push your big-lift numbers up" blue; Lose Weight "Burn fat, keep your muscle" orange; Improve Endurance "Build stamina and work capacity" green; Increase Flexibility "Move better, stretch further" yellow; General Fitness "A balanced all-round program" gray; Longevity "Train to stay strong, mobile and healthy for decades" green.

On finish: builds `UserProfile` (error alert "Error" / "Please enter valid numbers for all fields") and writes game profile fields `onboarded, training_goal (first goal), experience_level, equipment_level, body_weight, height_inches`.

After onboarding, if no logs and no program, Dashboard shows **GetSetUpView**: icon, "Welcome, <first name>" (gradient), "One step left: build the program you'll train on.", hero card **Build your program** / "A short setup: days, split, cycle length and goals", chips "🔥 N-day streak" and "⭐ Level N".

---

## 2. Navigation

Desktop (≥ ~900px): fixed 220px left sidebar with `Brand.sidebar` wash
(purple 16% → blue 10% → control background, top → bottom). Top: dragon logo
(30px, gradient) + **Endgame Fitness** (title2 bold, gradient). Buttons are
pills: selected = tab colour fill at low opacity + 2px stroke at 50% of the
tab colour, semibold label; hover animates 0.2 s.

Order and tags (the Mac tag numbers matter only for deep links):

| Order | Label | Tag | SF Symbol | Web icon | Tab colour |
|---|---|---|---|---|---|
| 1 | Dashboard | 0 | dumbbell.fill | 🏋️ / dumbbell SVG | red |
| 2 | Workouts | 1 | figure.strengthtraining.traditional | 💪 | orange |
| 3 | Programs | 2 | doc.text | 📄 | brandAmber |
| 4 | Progress | 3 | chart.line.uptrend.xyaxis | 📈 | green |
| 5 | Mesocycle | 4 | calendar.badge.clock | 🗓️ | cyan |
| 6 | Tools | 5 | wrench.and.screwdriver.fill | 🛠️ | blue |
| 7 | Community | 7 | person.2.fill | 👥 | purple |
| 8 | Settings | 6 | gear | ⚙️ | gray |

Sidebar footer (below a divider): "🔥 N day streak" (orange flame), "📊 N workouts this week" (green), caption size.

Phone (< ~760px): bottom tab bar in the iOS order **Home** (dumbbell), **Workout**, **Community**, **Progress**, then **More** containing Programs, Mesocycle, Tools, Settings (iOS `TabView` order: Home 0, Workout 1, Community 7, Progress 3, Programs 2, Mesocycle 4, Tools 5, Settings 6; the first four show, the rest go to More). Note the phone label is "Home"/"Workout", the desktop label is "Dashboard"/"Workouts".

Overlays across the app: reward toasts, **Level Up!** overlay ("LEVEL" caption, number, button **Nice**; mentions an unspent talent point when the tree has room), launch splash.

---

## 3. Brand (`BrandStyle.swift`)

Colours (sRGB 0–1 → hex):

| Token | RGB | Hex |
|---|---|---|
| brandPurple | 0.58, 0.40, 0.93 | #9466ED |
| brandBlue | 0.33, 0.67, 0.93 | #54ABED |
| brandGreen | 0.40, 0.87, 0.67 | #66DEAB |
| brandOrange | 1.00, 0.60, 0.40 | #FF9966 |
| brandYellow | 1.00, 0.87, 0.40 | #FFDE66 |
| brandAmber (text-safe yellow) | 0.86, 0.60, 0.05 | #DB990D |
| lightPurpleBg | 0.95, 0.93, 0.98 | #F2EDFA |
| lightBlueBg | 0.93, 0.96, 0.99 | #EDF5FC |
| lightGreenBg | 0.93, 0.98, 0.96 | #EDFAF5 |
| lightOrangeBg | 1.00, 0.96, 0.93 | #FFF5ED |
| hero start | 0.72, 0.30, 0.86 | #B84DDB |
| heroDone start | 0.20, 0.70, 0.55 | #33B38C |

Gradients:
- `title` purple → blue, left → right (page titles, wordmark, via `background-clip:text`).
- `hero` #B84DDB → purple → blue, left → right (primary CTA cards).
- `heroDone` #33B38C → green (CTA once today's work is done).
- `splash` purple → blue → green, top-left → bottom-right.
- `softCard(scheme)` blue/purple/pink at alpha 0.10 light, 0.22 dark (pink at 0.6× alpha), top-left → bottom-right; shadow black 5% r5 y2 in light only; radius 12.

Hero card (`BrandHeroCard`): icon 34pt semibold yellow/white, title2 bold, subheadline 90% opacity, trailing arrow.right.circle.fill 30pt, white text, padding 22×20, radius 16, shadow purple 30% r10 y5.

Fonts: SF system. Web: `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`. Page titles are large title bold with the title gradient. Numbers in stats use tabular figures.

Dark mode: system colours; soft cards use the stronger tint. Provide token overrides for `prefers-color-scheme: dark`.

---

## 4. Screens

### 4.1 Dashboard (`DashboardView`)
If no logs, no schedule and no active workout → GetSetUpView (1.4). Otherwise, top to bottom:
1. Title "Welcome back, <name>" or "Dashboard" (gradient).
2. Store issue banner (warning icon, message, dismiss ×) if any.
3. Resume banner if a workout is active: "Workout in progress" / "<name> · N sets done" / **Resume** → Workouts.
4. If no program: hero card **Build Your Program** / "A short setup: days, split, cycle length and goals" → wizard.
5. **TodayCardCluster** ("Today"): streak count with ❄️ freezes; XP ring with level and "N XP / to level L+1" (or "Pick a player / to earn XP"); today's workout tile "<n> exercises · <min> min" or "Tap to log anything" (starts the scheduled workout, else an empty one); friends strip with "See all" → Community; live duel card ("You're #r of n").
6. Program update notice (if planner rebuilt/needs rebuild) with Rebuild / **Dismiss**.
7. **SmartTodayCard** (missed-day nudge "Shift cycle N day(s)", warm-up, "New weighted lifts: pick a weight you could lift 2–3 more times.", "Rest day. Nothing scheduled.", "This week's volume" / "Every muscle group is at or above its minimum.").
8. **TrainingInsightCard** ("Your Training" + title + message): copy every message tuple from WorkoutTrackerMac_Enhanced.swift ~3461 verbatim (streak bands 0, <3, <7, <14, <30, ≥30; weekly 0, <3, ≥3; phase Hypertrophy/Strength/Endurance/default; total 0, <10, <50, <100, ≥100).
9. **ProgramRecommendationCard** "Your Program": description, Frequency "<n> days/week", Duration "<min> min/week", Focus.
10. **WorkoutScheduleCard** "This Week" (today hidden): "Up Next" / "Your next workout is <day>: <type>"; rest day variant with bed icon and RestDayPlanView; empty: "Don't know where to start?" / "Pick a ready-made program or build your own in the Programs tab."; footer "Last Workout" + relative time.
11. **TodaysQuestsCard** "Today's Quests" with **Claim** buttons and "All quests" → Community › Quests.
12. Stat grid (3 desktop / 2 phone): Today's Workouts (blue), Last 7 Days "w/goal" (green), Current Streak "N days" (orange).
13. **MicrocycleProgressCard** "Current Microcycle": "Week W of 4", 12-segment bar, "c/12 workouts", **View Full Mesocycle**. (Fixed 3 workouts × 4 weeks; current = logged % 12; week = current/3 + 1.)
14. "Quick Actions" 2-col: Start Workout (green, play), Log Exercise (blue → Workouts), View Programs (purple → Programs), Progress Report (orange → Progress).
15. "Recent Workouts" + **See All** (→ Progress), last 5 by date: name, date+time, volume, "N sets · M exercises"; tap opens session detail sheet with **Close**.

Focus mapping for the program card: Build Muscle→Hypertrophy, Get Stronger→Strength, Lose Weight→Fat Loss, Improve Endurance→Endurance, Increase Flexibility→Mobility, Longevity→Longevity, General Fitness→General Fitness. Description: "<A|An> <beginner-friendly|intermediate|advanced> <goal lowercased | general fitness> program." plus, for Strength/Muscle with bench > 0, " Your starting 5-rep maxes: bench X, squat Y, deadlift Z." Per-week sessions: rolling = daysOn×7/(daysOn+daysOff); weekly = entries ÷ max "Wk n" label; shown as integer if within 0.05 else one decimal.

### 4.2 Workouts (`WorkoutView`)
Idle:
- Title **Workouts**.
- No program: "No program yet" / "Pick or build a program in the Programs tab, or just start logging." / **Browse Programs**.
- Else `ScheduledWorkoutBrowser` over schedule pages (training days + rest pages): ◀ ▶ chevrons ("Previous workout"/"Next workout"), workout type, day label + **TODAY** badge, "i of n"; "Exercises" list (name, scheme "4 × 8–12", cue, "How to"), optional notes; primary **Start This Workout** (rest page: **Start Recovery Session**, walk icon).
- **Start Empty Workout** (large, bordered).
- Starting while one is active → alert "Workout in progress" / "Starting <title> would replace the workout you have going. Its logged sets would be deleted." / **Resume Current Workout** / **Discard and Start New** (destructive).

Active (`ActiveWorkoutView`):
- Header: workout name, ⋯ menu (Discard Workout), **Finish**, elapsed timer (clock), "done/planned sets". Session XP badge "N XP est." with "xN" combo.
- Empty: "Add your first exercise".
- Exercise card: name, primary muscles, info button; menu How To / Rep Range… / Move Up / Move Down / Remove Exercise; progression hint chip; column header SET · PREVIOUS · LB|KG (+LB for bodyweight) · REPS · RIR (timed: TIME m:ss); set rows with check button, "previous" button (tap = use previous), context Use Previous / Delete Set; plate hint "<total> lb: 45 + 25 per side" opening a plate sheet (bar picker, "Per side", "Empty bar.", "Lighter than the bar.", inexact warning); **Add Set** copies the last row.
- RIR menu: "Not logged", "0 (to failure)", "N in reserve".
- Rep range editor: "Rep range" / "When every working set reaches the top of the range with at least 1 rep in reserve, the next session suggests more load." / "This workout's program sets lo–hi reps." / Low, High steppers 1–50 / Use Default / Save.
- **Add Exercise** opens picker (title "Add Exercise", search, muscle/equipment filters "Any …", "Add “q” as a custom exercise", "Showing N of M. Search or filter to narrow it down.", credit "Exercise data: free-exercise-db (public domain).").
- Rest timer bar after each set: seconds, "Rest", −15 / +15 / Skip.
- XP pop-ups per set: "+N XP", "PR!", "Combo xN".
- Discard dialog "Discard this workout?" / "Discard Workout" / "Keep Logging"; message "Nothing has been logged yet." or "N completed set(s) will be deleted. This cannot be undone."
- Finish with nothing ticked: "Nothing to save yet" / "No set is ticked off. Tap the check on each set you did to save it, or discard this workout."
- Finish with open sets: "Finish workout?" / "N planned set(s) was/were not ticked off and won't be saved." / Finish / Keep Logging.
- Summary sheet "Session Complete" with review ("New best estimated max", "Next time"), **Share Card**, **Done**, footnote "XP is estimated on-device; your profile updates when the session syncs."

Completing a set also calls `GymParty.setLogged(weight, reps, exercise)` (section 9).

### 4.3 Programs (`ProgramsView`)
- Title **Choose Your Program**.
- Current banner: "Current Program: <name|Custom Schedule>" with **Edit Program**, **Rebuild** (wizard), **Drop** → dialog "Drop <name>?" / "Drop Program" / message "Your schedule is cleared. Logged workouts, PRs and game progress are kept."
- Three big gradient action rows: **Build Your Program** "Guided setup: days, session length, goal, split and progression" (blue→green); **Quick Program Builder** "Answer three questions and get a ready-made weekly plan" (purple→blue); **Create Your Own Workout** "Build your week from scratch, day by day" (orange→purple).
- "Pre-Built Programs" / "16 programs — pick one that matches your goals"; adaptive cards (min 300px): emoji, **Active** badge, name, description, tags "Nx/week" (blue), difficulty (orange), goal (purple). Picking with a program active → alert "Quit <current>?" / "Replace With <name>" / "Append to Current Program" / Cancel; message "Are you sure you want to quit your current program? Replace overwrites your schedule with <name>. Append adds its workouts after your current program."

Catalog (name · days · difficulty · goal · icon · scheme; days as weekday: type [exercises] minutes):
1. Push-Pull-Legs · 3 · Intermediate · Muscle Building · 💪 · 3x8-12 — Mon Push Day [Bench Press, Overhead Press, Incline Dumbbell Press, Tricep Dips]; Wed Pull Day [Deadlift, Pull-ups, Barbell Rows, Face Pulls]; Fri Leg Day [Squats, Romanian Deadlifts, Leg Press, Calf Raises]; 60.
2. PPL x6 · 6 · Advanced · Muscle Building · 🔱 · 3x8-12 — Push A, Pull A, Legs A, Push B, Pull B, Legs B (Mon–Sat; lists in ProgramsMeso.swift).
3. Upper-Lower Split · 4 · Intermediate · Strength & Size · ⚡ · 3x6-10.
4. Full Body 3x · 3 · Beginner · General Fitness · 🏋️ · 3x8-12.
5. Starting Strength · 3 · Beginner · Strength · 🐣 · 3x5 · 45 min.
6. 5x5 Strength · 3 · Intermediate · Strength · 🖐️ · 5x5.
7. Powerlifting Peaking · 4 · Advanced · Strength · 🐘 · 4x3 · 75/60.
8. Bodybuilding Bro Split · 5 · Intermediate · Muscle Building · 🏆 · 4x8-12.
9. Circuit Training · 3 · Beginner · Fat Loss · 🔥 · 3x12-15 · 45/30.
10. Fat Loss Shred · 4 · Intermediate · Fat Loss · 🥵 · 3x10-15 · 50.
11. Athlete Performance · 4 · Advanced · Athleticism · 🥇 · 4x4-6.
12. Olympic Lifting · 4 · Advanced · Power · 🏋️‍♀️ · 5x3 · 75/60.
13. Calisthenics Foundations · 3 · Beginner · General Fitness · 🤸 · 3x6-12 · 40.
14. Longevity & Mobility · 3 · Beginner · Longevity · 🛡️ · 3x8-12 · 45.
15. Time-Crunched 2x · 2 · Beginner · General Fitness · ⏱️ · 3x6-10 · 40 (Tue, Sat).
16. Home Dumbbell Only · 3 · Beginner · Muscle Building · 🏠 · 3x10-15 · 45.

Exact day lists are in `ProgramCatalog.all` (ProgramsMeso.swift); `Web/local-app/native-programs.mjs` already mirrors them ("build 7") and should be re-checked against the Swift, not trusted. `prescribing(scheme)`: an exercise without its own scheme gets the program scheme; timed names (walk/cardio/flow/zone/run/bike/mobility) → 1 set × 600 s, other timed → 3 × 30 s; carry/farmer/sled → 3 sets, no reps.

Quick Program Builder (sheet "Quick Program Builder", 3 dots, Close):
1. "How many days per week do you want to train?" 2/3/4/5/6 days (default 3).
2. "How long should each session be?" 30/45/60/90 min/2 hours (default 60) + "Custom: N min" stepper 15–120 step 5.
3. "What's your primary focus?" Muscle Building (default), Strength, Fat Loss, General Fitness, Athletic Performance.
Buttons Back / Next / **Generate Workout**. Generator `generateCustomWorkout` (WorkoutTrackerMac_Enhanced.swift:1105): 2 → Full Body A/B; 3 + Strength|Muscle → Push/Pull/Leg Day; 3 other → Full Body Strength/Power/Conditioning; 4 → Upper Body A, Lower Body A, Upper Body B, Lower Body B; 5 → body-part split; 6 → PPL×2; exercises from `generateExercises(for:duration:focus:)` pools; days assigned starting from today.

Create Your Own Workout (`CustomWorkoutBuilderView`, also "Edit Your Program"): Cancel; "Program name" (default "My Custom Program"); per day: weekday picker, "Workout name (e.g. Push Day)", session length segmented 30m/45m/60m/90m/2h + custom stepper, exercise bullets with ×, "Add exercise" + **Add**, horizontal quick picks (Squats, Bench Press, Deadlift, Overhead Press, Pull-ups, Barbell Rows, Lunges, Leg Press, Bicep Curls, Tricep Dips, Plank, Lateral Raises, Romanian Deadlifts, Calf Raises, Push-ups); **Add Day** / **Remove Last Day**; **Save Program** | **Save Changes**; validation "Give every day a name and at least one exercise."; quit alert as for catalog with "Replace With <name>".

#### Program wizard (`ProgramWizardView`, "Build Your Program", 5 dots, ✕)
Prefill: saved config, else profile experience/equipment/first goal. Defaults (`ProgramConfig`): weekly, 4 days/week, weekdays Mon/Tue/Thu/Fri, daysOn 3 / daysOff 1, session 60, mesocycle 6 weeks, deload on, Beginner, General Fitness, Full Gym, no injuries, split Smart Advisor, progression Smart Advisor.

| Step | Cards |
|---|---|
| 0 | **Training Days** (calendar): segmented Weekly / Days on / off. Weekly: "Days per week: N" stepper 2–6 (trims extra weekdays from Sunday backwards), "Which days?" Mon…Sun toggle chips (can't exceed N). Rolling: "Days on: N" 1–7, "Days off: N" 1–7, "Repeats every N days, starting today — not tied to the calendar week.", strip of Train/Rest cells. **Session Length** (clock): 30m/45m/60m/90m/2h + "Custom: N min" 15–120 step 5. Continue disabled if weekly with no days. |
| 1 | **Mesocycle Length**: 4/6/8/12 wk; toggle "End the cycle with a deload week". **Progression Style**: Smart Advisor / Linear / Double / RPE / Waves + explanation (below). |
| 2 | **Primary Goal** radio (7 goals). **Experience Check-in**: New / Mid / Adv / Expert. |
| 3 | **Equipment**: Full Gym / Home Gym / Minimal / Bodyweight. **Injuries or Limitations**: Low back, Shoulder, Knee toggles + None; "Flagged areas get safer substitutions in the generated plan." |
| 4 | **Preferred Split** radio: Smart Advisor, Full Body, Upper / Lower, Push / Pull / Legs, Power & Hypertrophy (PHUL), Push / Pull / Legs + Upper / Lower, Arnold Split, Body-Part Split, Torso / Limbs; warning "Fits best at X or Y days a week. With N, the sessions rotate across weeks." **Review**: Days, Sessions, Cycle "N weeks + deload", Goal, Split, Progression, Protecting. Button **Generate Program**. |

Progression explanations: Smart Advisor "Smart Advisor runs the numbers on every set you log and adjusts how you progress as your training changes." · Linear "Same reps every session; add a fixed jump (5 lb upper, 10 lb lower, or 2.5/5 kg) whenever you complete every set. Fast, and it stops working once lifts stall." · Double "Work up through a rep range at one weight. When every set reaches the top, the weight goes up and you start again at the bottom." · RPE "You log reps in reserve; the load is worked out from your estimated max so each top set lands near the target effort. Best once you can judge effort honestly." · Waves "Loads are a percentage of a training max (90% of your estimated max). Short cycles run a 3-week 5/3/1-style wave; 8+ week cycles run volume, intensity and peak blocks."

Split rotations and fits: Full Body A/B/C [2,3,4]; Upper Body, Lower Body [2,4,6]; Push Day, Pull Day, Leg Day [3,6]; PHUL Upper Power, Lower Power (strength), Upper/Lower Hypertrophy [4]; PPL+UL = PPL then UL [5]; Arnold Chest & Back, Shoulders & Arms, Leg Day [3,6]; Body-Part Chest/Back/Legs/Shoulders/Arms Day [5]; Torso / Limbs [2,4,6]; Smart Advisor 2–7.

### 4.4 Progress (`TrainingProgressView`)
- Title **Progress** + link **History** (clock icon).
- Stat grid (4/2): Workouts, Day Streak, Total Volume, Avg per Workout.
- **Last 7 Days by Muscle** (Sets | Volume); empty "Complete a set this week to see which muscles you trained."
- **Personal Records**; empty "Log weighted sets to build your records: the best weight you have lifted at each rep count."; detail "Best set W × R · date" and a rep-max table.
- **Workouts, Last 7 Days** bar chart (weekday abbreviations).
- **Volume per Workout (lb|kg)** line+points over last 12; "Log two or more workouts to see the trend."; "Completed sets only: reps × load."
- **12-Month Calendar**: 12 mini months (4/2 columns), "MMM yyyy", green dot on trained days.
- History list ("History"; empty "No workouts yet" / "Finished workouts show up here. Tap one to see every set, edit it or delete it."), detail with Actions › Edit Workout / Delete Workout ("Delete this workout?"), edit sheet "Edit Workout" (name, date ≤ today, notes, "Only ticked sets are saved.", empty alert "No completed sets").

### 4.5 Mesocycle (`MesocycleView`)
- Title **Mesocycle Training**.
- "Current Phase: <phase>", blue progress bar, "Workout c of t — W-week cycle" (workoutsPerWeek = max(1, schedule.count); total = totalWeeks × wpw; current = logged % total; phase by cumulative weeks).
- "Start From a Template" / "Pick a goal and cycle length. You can edit every phase afterwards." segmented Muscle / Strength / Fat loss / Athletic / General / Longevity; "Cycle length: N weeks" 4–24 step 2 (default 12); **Use Template**.
- "Your Phases" + **Add Phase** (New Phase, 4 wk, 8-12, "Describe the focus of this phase.", 📈) + **Reset to Classic 12-Week**; rows "emoji Name — N weeks, R reps", focus, ▲ ▼, **Edit**, 🗑 (disabled if last).
- Editor "Edit Phase": Phase name, "Length: N weeks" 1–16, "Rep range (e.g. 8-12)", Emoji, Focus; Cancel / Save.

Templates (name, share, reps, focus, emoji): see `MesoPhase.template` — Muscle: Accumulation 2 10-15 💎, Hypertrophy 2 8-12 📈, Intensification 1 6-8 ⚔️; Strength: Base 1 6-8 🧱, Strength 2 3-5 ⚔️, Peak 1 1-3 🏔️; Fat loss: Circuit 1 12-15 🔥, Strength Retention 1 6-8 🛡️, Conditioning 1 15+ 🏃; Athletic: General Prep 1 8-12 🧱, Strength 1 3-5 ⚔️, Power 1 3-5 ⚡; General = Classic 12-Week (Hypertrophy 4 8-12 💎, Strength 4 3-5 ⚔️, Endurance 4 15+ 🏃); Longevity: Foundation 1 10-15 🌱, Strength 1 6-10 💪, Capacity 1 12-20 🫀. Week split: total = max(phases, weeks); each = max(1, total×share/Σshare); add 1 round-robin from the first until Σ = total; remove from the last phase > 1 while Σ > total.

### 4.6 Tools (`ToolsView`)
Title **Fitness Tools**, subtitle "Calculators and utilities to help track your fitness journey"; 2-col cards: 1RM Calculator "Calculate your one-rep max" (purple), BMI Calculator "Calculate Body Mass Index" (blue), TDEE Calculator "Total Daily Energy Expenditure" (orange), Macro Calculator "Calculate daily macronutrients" (green), Plate Calculator "Calculate barbell plate loading" (yellow), Rep Max Chart "View percentage-based rep maxes" (purple). Each opens a sheet with title + ✕ and a **Calculate** button.
- 1RM: Weight Lifted, Reps Completed → "Your Estimated 1RM" = Epley `w × (1 + r/30)`, r=1 → w.
- BMI: Weight (lbs) 150, Height (inches) 64 → `703 × w / h²`, one decimal; <18.5 Underweight, <25 Normal weight, <30 Overweight, else Obese.
- TDEE: weight, height, Age, Gender Male/Female (default Female), Activity Sedentary 1.2 / Light 1.375 / Moderate 1.55 (default) / Active 1.725 / Very Active 1.9; Mifflin-St Jeor `10·kg + 6.25·cm − 5·age + 5` (male) / `−161` (female); "N cal/day".
- Macro: Daily Calories, Goal Weight Loss 40/30/30, Maintenance 30/40/30 (default), Muscle Gain 30/50/20 (P/C/F); grams = cal×%/4,4,9 → Protein (red), Carbs (blue), Fats (yellow).
- Plate: Target Weight, Bar Weight (default 45 lb / 20 kg); greedy per side with plates lb [45,35,25,10,5,2.5], kg [25,20,15,10,5,2.5,1.25]; "Plates Per Side", "Just the bar.", "That's less than the X lb bar.", inexact warning "Standard plates can't make this exactly. Closest: X lb, Y lb short per side."
- Rep Max Chart: 1RM → 100,95,…,50 % (floor).

### 4.7 Community (`CommunityView`)
Header: compact player card (avatar, level, title, hero class, streak, freezes). Horizontal section bar, then the pane. Sections in order (Game Center removed):

| Section | Icon (SF → web) |
|---|---|
| Feed | bolt.horizontal.fill → ⚡ |
| Leaderboard | trophy.fill → 🏆 |
| Friends | person.2.fill → 👥 |
| Rivals | person.2.wave.2.fill → 🤝 |
| Gym Party | dot.radiowaves.left.and.right → 📡 |
| Group | shield.lefthalf.filled → 🛡️ |
| Season | calendar.badge.clock → 🗓️ |
| Challenges | flag.2.crossed.fill → ⚔️ |
| Quests | checkmark.seal.fill → ✅ |
| Share | square.and.arrow.up → 📤 |

- **Feed**: household activity (workout, pr, level_up, quest, achievement, raid_defeated, challenge); reactions (emoji toggle), Comments sheet, menu View <name> / Report post… / Block <name>… ("You won't see each other's activity, comments or rankings, and any friendship ends. You can unblock in Account."), "Load older activity".
- **Leaderboard**: Scope Global / Friends / Group; Metric XP / Season / Streak / Volume; private note "Your profile is private, so you don't appear on the global board. Friends still see you. Change this in Account."
- **Friends**: "Your friend code" + share; search players; "No public players match "q"." / "Send a friend request to code Q"; Requests (Accept/Decline), Sent (Pending), Friends list rows "Lv N · rank · class".
- **Rivals**: My player card (QR) / Add rival; "Rivals board" with metric picker; empty "No rivals yet. Share your player card, scan a friend's QR code, or join a Gym Party nearby."; footnote "Rival cards are snapshots: ask friends to re-share to update them."; "Rival activity". My card sheet: QR, "Friends scan this, open the link, or paste the code in Add rival.", Share link, "Shares your name, level, class, this week's volume, top 5 lifts and streak. Nothing else." Add rival: field "EGF1.… or endgamefitness://card/…", Paste, Add rival, Scan QR code, Import from image or file.
- **Gym Party**: section 9.
- **Group**: no group → "Have an invite code?", "Open groups" + Search, "Start a group" (name 3–32, motto, emblem, toggle "Open: anyone can find and join it"); in group → emblem, name, motto, Edit, Members ("Lv N"), invite card ("Invite code", "Anyone with this code can join, up to 50 members.", "Make a new invite code?" / "New code" / "The old code stops working. People already in the group stay."), raid card, **Leave group** ("Leave <name>?").
- **Raid card**: "GROUP RAID", boss art/gradient, HP bar, "DEFEATED", "Top contributors", "No damage yet this week. Finish a workout to land the first hit.", loading "Summoning this week's boss…", error "Couldn't load this week's boss." / Retry.
- **Season**: "SEASON N", theme name and text, tier progress, "Reward track" (30 tiers, Claim / Claimed / locked "Locked until N season XP"), "Track complete", "Season leaderboard" (empty "No one has earned season XP yet. The first workout of the season takes the top spot.").
- **Challenges**: "Challenges" + **New**; empty "No active challenges"; pending rows "<name> challenged you" / "Waiting on <name>", "<metric> · N days", Decline / Accept; cards with ranks "#r", "you", head-to-head bar. New sheet "New challenge": Type Duel / Group, Opponent ("Choose…", "Add a friend first."), group note "Everyone in <group> (N members) is enrolled. Officers and owners only.", Metric Volume / Workouts / Streak, Length 3d / 7d / 14d / 30d, Cancel / Create.
- **Quests**: page picker Quests / Achievements; empty "Pick a player to pick up quests" / "Daily and weekly quests pay XP on top of your workouts."; rows with progress and Claim / Done.
- **Share**: "Share to Messages, Instagram, Facebook…" share-card images; web uses `navigator.share` with a PNG, fallback download.

Mac note: "friends" on the Mac are the other local players on the device (household). The web port has real accounts, so Friends/Leaderboard/Group/Raids can use the existing server endpoints (`/api/endgame/social`, `friends*`, `group/status`, `raid/status`), with the local household as the offline fallback.

### 4.8 Settings (`SettingsView`)
Title **Settings**; grouped form:
- **Account**: row "👤 <player name> … Manage" → Account sheet.
- **Units**: Weight segmented "Pounds (lb)" / "Kilograms (kg)"; "Weights are entered and shown in this unit everywhere, including plate math. History is kept in pounds and converts automatically."
- **Workout Settings**: "Default Rest Time" number + "seconds" (default 90). The web app has no weekly workout goal in Settings (removed in 8.47.0: nothing read it).
- Session game toggles: "Auto rest timer after each set", "XP pop-ups", "Haptics (iPhone)" (web: "Vibration (phones)", `navigator.vibrate`), "Sound when rest ends"; note "Rest length uses Default Rest Time above. Set a per-exercise override from the exercise card during a workout."
- **Your Data**: "Export Workouts…", "Import Workouts…", "An export is a JSON file of your whole training log: keep it as a backup or import it on another device. Imported workouts stay on that device."; messages "Exported N workout(s).", "Export failed.", "That file could not be read.", "That file is not an Endgame Fitness workout export.", "No new workouts in that file.", "Imported N workout(s)."
- **Programming**: "Reset All Programming" → dialog "Reset all programming?" / "Reset Programming" / Cancel; "Clears your scheduled workouts so you can start fresh with a new program. Your workout history is not affected."

Account sheet ("Player", Done): Player (Edit), "Sign out of BatesAI"; Backup ("Export backup…", "Import a player from a backup…", explanatory text); Hero (level, rank, Talents); Profile (Hero name, Bio (optional), Title picker "Rank: …", Aura picker "None"…, "Titles and auras come from levels, achievements, raids and seasons. Only ones you've earned are listed."); Avatar ("Create your avatar…" / "Edit body shape…", "Your avatar builds muscle as your lifetime volume grows and gets a face at level 3. New colors unlock as you level up."); Privacy ("Public profile"); Safety and help; **Delete player…** ("Delete this player?" / "Delete permanently"). Remove any Game Center/Health rows.

Talents sheet: "Talents", Reset ("Refund every point" / "Every spent point comes back as unspent. This is free for now."), Done; branch picker "<Branch> <spent>"; nodes with "Tier N".

Avatar creator: "Create Your Avatar" / "Make your avatar roughly similar to yourself to get started!"; "How tall are you?"; "What's your current build?"; "Midsection shape?"; "Meet Your Avatar!"; Back / Next / "See My Avatar!" / "Edit Avatar" / "Let's Go!". Port `AvatarSystem.swift` rendering as SVG.

---

## 5. Data model

All weights stored in **pounds**; display converts (`lbPerKg = 2.20462262`).

- `UserProfile`: name, age, weight (lb), height (in), experienceLevel (Beginner|Intermediate|Advanced|Expert), primaryGoals [Build Muscle|Get Stronger|Lose Weight|Improve Endurance|Increase Flexibility|General Fitness|Longevity], availableEquipment (Full Gym|Home Gym|Minimal|Bodyweight), healthConditions [], benchPress5RM, squat5RM, deadlift5RM (int lb), initialWeight, level, currentXP, unitPreference.
- `ExerciseSet`: id, reps, weight (lb), completed, restTime?, rir?, durationSecs?, completedAt?; volume = completed ? reps×weight : 0.
- `Exercise`: id, name, sets, muscleGroup?, notes?, exerciseID?, category?, primaryMuscles?, tracking (weighted|bodyweight|timed), targetSets/RepMin/RepMax/Seconds/LoadLb?; identityKey = exerciseID or normalised name.
- `WorkoutSession`: id, date, programName?, exercises, notes?, duration?, completed, clientRev, updatedAt?, remoteID?, xpEarned?; recovery session when programName == RestDayPlan.recoveryTitle (excluded from weekly counts). Completing drops unticked sets and empty exercises; duration = start → last completed set + 60 s, clamped 60 s – 6 h.
- `ScheduledWorkout`: id, dayOfWeek (weekday, "Day N", "Monday · Wk 2", "Day 1 · Cycle 1"), workoutType, exercises [String with optional trailing scheme], estimatedDuration, completed, date?, plan [PlannedExercise]?, notes?.
- `PlannedExercise`: name, sets?, repMin?, repMax?, seconds?, loadLb?; schemeText "4 × 8–12", "3 × 30s", "10 min".
- `ProgramConfig`: section 4.3.
- `MesoPhase`: id, name, weeks, repRange, focus, emoji.
- `LocalPlayer`: id, name, symbol, colorIndex, pinHash?, createdAt, storeKey.
- `PlayerGameState` (LocalGame.swift): xp, level, talentPoints, streak {lastDate, current, longest, freezes}, totalWorkouts, totalVolume, totalReps, sessions {id → SessionRecord(performedAt, volume, reps, durationSecs, xp, rev, counted, prs, votes)}, records {exerciseKey → {reps → best lb}}, quests {id → QuestRecord(questKey, kind, target, progress, xpReward, expiresAt, completedAt?, claimed)}, achievements {id → at}, talentRanks, seasonXP {sN → xp}, seasonClaims {sN → [tier]}, titles, cosmetics, raidsWon, seeded, title?, cosmetic?, bio?, isPublic, trainingGoal?, experienceLevel?, equipmentLevel?, bodyWeight?, heightInches?, birthYear?, units, onboarded?, avatarConfig?.
- `HouseholdState`: group {id, name, motto, emblem, ownerID, inviteCode (6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), isOpen, members {id → owner|officer|member}, createdAt}, raids {"<owner>|<weekStart>" → RaidRecord(ownerKey, weekStart, bossID, hp, memberCount, damage{id→n}, hits{id→n}, defeatedAt?)}, feed (≤1000, newest first; reactions {emoji → [ids]}, comments ≤500 chars), challenges, blocked.
- `PlayerCard` (SocialCore.swift): v, id, n(name), sy, ci, l, xp, c(class), ti, wk, wv, ww, s, ls, tw, rd, pr [{x, w}], t. Code `EGF1.<base64url(sorted-keys JSON)>.<base64url(first 8 bytes HMAC-SHA256(json, "endgame-fitness/player-card/v1/7f3c1e"))>`; deep link `endgamefitness://card/<code>` (web: `https://batesai.org/endgamefitness/#card=<code>`). Decode errors: "That isn't an Endgame Fitness player card." / "This card was changed after it was made, so it can't be imported." / "The card is damaged or from a newer version of the app."

---

## 6. Game rules (`GameRules.swift`, `LocalGame.swift`)

Calendar maths are UTC with ISO weeks; day keys `YYYY-MM-DD`, week keys `YYYY-Www`. Streak days use the local day (`epoch + tzOffsetMin×60`).

- **Level curve**: `xpForLevel(L) = round(100n + 15n² + 0.9n³)`, n = L−1 (L≤1 → 0). `levelForXP` = highest L ≤ 200 with xp ≥ xpForLevel(L).
- **Session XP**: `round(volume^0.8 × 0.35 + reps × 0.5 + min(secs/60, 120) × 1.5)`; 0 if reps ≤ 0 and secs < 300; else at least 10. Then × talent multiplier, rounded.
- **Set XP estimate** (pop-ups): marginal change of `volume^0.8×0.35 + reps×0.5`, at least 1.
- **Plausibility flags** (flagged sessions are kept but earn nothing): performedAt > now+600 s; < 2020-01-01 (1,577,836,800); duration > 6 h; > 60 exercises; > 40 sets in an exercise; reps > 100; weight < 0 or > 1500; volume > 250,000; total reps > 5000. Only sets with reps ≥ 1 count; volume rounded to 0.01.
- **PRs** (records): best weight per exact rep count per exercise key; first time an exercise is seen = baseline, no PR; later: heavier at a known rep count = PR; new rep count is a PR only if its e1RM `round(w×(1+r/30))` beats the best known e1RM.
- **Edits**: a higher `clientRev` adjusts totals by the difference; XP is never re-awarded; deletes remove the feed posts.
- **On a new counted session** (order): streak → XP with talents → PRs → level/talent points (+1 per level + bonus) → totals → season XP (not for historical seeding) → rank titles → feed posts ("finished <name> — N lb moved", "set N new personal record(s)", "reached level N") → quests advance → raid damage → achievements.
- **Quests**: daily 3 from [Show Up: log 1 workout 40 XP; Move Iron: 5,000 lb 60; Century: 100 reps 50; Half Hour Hero: 30 min 45; Hype Squad: react to a household member 20; Heavy Day: 10,000 lb 90]; weekly 2 from [Consistency 3 workouts 150; Grinder 5 workouts 250; Ton Lifter 25,000 lb 200; New Heights 1 PR 175; Volume Dealer 500 reps 180; Party Up add a player 100]. Selection: FNV-1a 32 over UTF-16 of `"<userID>|daily|<dayKey>"` (or weekly/weekKey), xorshift32 (<<13, >>17, <<5; seed 0→1) Fisher-Yates from the end, take first N. Quest id `<user>:<kind>:<period>:<key>`; expires at day end / ISO week end (UTC). Progress adds the event metric, capped at target; claim awards xpReward and posts "completed the <kind> quest "<title>"". Event = {workouts:1, volume, reps, minutes: secs/60, prs}.
- **Achievements** (id, title, rarity, XP, rule): first_workout First Blood common 50 ≥1 workout; workouts_10 Regular common 100; workouts_50 Dedicated rare 250; workouts_100 Century Club epic 500; streak_7 One Week Strong rare 200 (longest ≥7); streak_30 Iron Will legendary 750; volume_100k Volume King epic 400 (≥100,000 lb); level_10 Iron Disciple common 100; level_25 Ironbound rare 300; level_50 Legend legendary 1000; first_friend Party of Two common 50; group_join Banner Raised common 75; raid_slayer Raid Slayer rare 150. Unlock adds the title, awards XP, repeats up to 5 passes.
- **Talents**: 3 branches (Strength red, Endurance green, Community purple); a tier needs `(tier−1)×3` points in that branch plus the listed prerequisite rank. Nodes: Iron Foundation (S1, max 5) +2%/rank on sessions ≥5,000 lb; Heavy Hands (S2, max 3, needs Iron Foundation 3) +3%/rank ≥15,000 lb; Titan (S3, max 1, needs Heavy Hands 3) +1 point every 10th level; Momentum (E1, max 5) +5%/rank always; Streak Shield (E2, max 2, needs Momentum 3) streak survives 1 missed day/rank; Second Wind (E3, max 3, needs Streak Shield 1) +4%/rank while streak ≥7; Rally (C1, max 5) +1%/rank per household member up to 5; Group Banner (C2, max 3, needs Rally 3) +3%/rank in a group; Mentor (C3, max 1, needs Group Banner 2) +1 point every 5th level. Multiplier = 1 + Σ%/100. Errors: "Unknown talent", "No unspent talent points", "Talent is already at max rank", "Spend N points in <branch> first", "Requires <name> rank N". Respec refunds all.
- **Streaks**: max 3 freezes; +1 freeze each time a continued streak hits a multiple of 7 (if below max). Gap g days since last: 0 same-day; else missed = g−1 covered first by shield days, then by freezes (consumed); covered → current+1 "continue", else reset to 1. Past dates are ignored. Effective streak today applies the same cover without writing. (The Mac sidebar/dashboard "day streak" uses the simpler `calculateStreak`: consecutive calendar days with a session ending today or yesterday.)
- **Raids**: week starts Monday 00:00 UTC (`345,600 + floor((t−345,600)/604,800)×604,800`). Boss = catalog[weekIndex % 8]: Ironjaw the Plate Hoarder 60,000 (400 XP, "Plate Liberator"), The Cardio Wraith 55,000 (380, "Wraith Runner"), Chalk Golem 70,000 (450, "Dusted", aura_chalk), The Squat-Rack Curler 65,000 (420), DOMS, the Two-Day Dragon 80,000 (500, "Dragonsore"), Plateau Titan 90,000 (550, "Plateau Breaker"), The Mirror Lich 75,000 (480, "Unfilmed"), Rest-Day Hydra 85,000 (520, "Hydra Slayer", aura_gold). Copy flavor text, symbols, gradients and the remaining reward fields from `bossCatalog`. HP = base × clamp(members, 1, 50). Damage per workout = `round(volume + min(20, PRs)×250)`. Defeat rewards every member with damage > 0: raidsWon+1, title, cosmetic, reward XP, post "helped defeat <boss>". A hit after the kill still grants the title/cosmetic. Keep 12 weeks. Solo raid key `solo:<id>` when not in a group.
- **Seasons**: Season 1 starts 2026-11-02 00:00 UTC; 8 weeks each; 30 tiers; tier XP needed `300t + 10t(t−1)`. Themes cycle: Iron Dawn, Frostforge, Stormbreak, Verdant Rise, Emberfall, Starfall (copy theme lines and aura ids/colours). Rewards: tier % 5 == 0 → title "<Theme> <Wanderer|Contender|Stalwart|Vanquisher|Paragon|Eternal>"; tiers 12 and 27 → the theme's two auras; tiers 4, 9, 14, 19, 24, 29 → +1 talent point; else +1 streak freeze (refused when freezes are full: "Your streak freezes are full (3). Use one first."). Claim errors: "That tier doesn't exist.", "The season hasn't started yet.", "Tier not reached yet.", "Already claimed."
- **Challenges**: duel (needs an accepted opponent; pending expires after 7 days) or group (all members); metric volume | workouts | streak (longest consecutive days in window); days 1–30. Standings sorted by score desc then id; ties share rank. Duel win 150 / loss 25 / draw 60 each; group top 120, others with score > 0 get 20; top score ≤ 0 → no awards. Winner post "won a N-day <metric> duel|group challenge".
- **Hero class**: window 28 days; < 3 total sessions → recruit. Category from exercise category (strength/powerlifting/olympic weightlifting/strongman → strength; cardio → endurance; stretching → mobility; plyometrics → athletic) else name regexes (`GameRules.nameRules`), default strength; votes = sets per category. Class: juggernaut strength ≥ 0.6, ranger endurance ≥ 0.5, monk mobility ≥ 0.4, striker athletic ≥ 0.4 (highest qualifying share), else paladin. Icons/colours: recruit star gray, juggernaut strength-figure orange, ranger run green, monk mind-body blue, striker bolt yellow, paladin shield purple.
- **Rank titles** at levels 1, 5, 10, 20, 30, 45, 60, 80, 100 (same names as rank bands).

---

## 7. Progression and coaching

- **Rep range**: program target, else the lifter's saved range for that exercise, else compound 6–10, isolation 10–15, other 8–12.
- **Double progression** (`ProgressionEngine.suggestion`): from the last session's completed sets; working = sets at the top weight with reps > 0. If every working set has reps ≥ top of range and RIR (default 1) ≥ 1: weighted → +5 lb upper / +10 lb lower (kg users: +2.5 / +5 kg), target reps = bottom of range; bodyweight → "top of range" hint. Else same load, target = min(best reps + 1, top).
- **Planned sets** for an added exercise: SmartCoach prescription if any; else history (same count, copying previous rows); else program target; default 3 sets (timed 1), capped 1–10.
- **SmartCoach** (`SmartCoach.swift`, transliterate): e1RM (Epley/Brzycki blend or RPE chart when RIR logged), trend, stall, fatigue/readiness; models Linear, Double, RPE/RIR, Waves (training max = 90% e1RM; <8-week cycles 3-week 5/3/1-style wave, 8+ weeks volume/intensity/peak blocks), Auto (picks by experience, goal, history); loads rounded to loadable increments (smallest plate × 2); stall resets, planned deload week, fatigue deloads; missed-day nudges.
- **Volume landmarks** (weekly hard sets: MEV / MAV / MRV): Chest 8 / 12–20 / 22; Back 10 / 14–22 / 25; Shoulders 8 / 16–22 / 26; Biceps 8 / 14–20 / 26; Triceps 6 / 10–14 / 18; Quads 8 / 12–18 / 20; Hamstrings 6 / 10–16 / 20; Glutes 4 / 8–12 / 16; Calves 8 / 12–16 / 20; Core 4 / 10–16 / 25.
- **Combo**: a completed set with reps ≥ target (next planned set's reps, else from logged sets) increments the combo if it's the same exercise as the last combo set (or the first), else combo = 1; a miss resets to 0. Pop-up when combo ≥ 2.

## 8. Program generation

`generateProgram(config)` (WorkoutTrackerMac_Enhanced.swift:517):
1. Days = chosen weekdays (filled by `SmartPlanner.weekdays`) or "Day 1…Day N" for rolling.
2. Split = Smart Advisor → `SmartPlanner.plan(config, start)` (recovery-placed session types, see below). Else `explicitSplitSchedule`: entries = lcm(days per cycle, rotation length) capped at 42; labels "Monday · Wk 2" / "Day 1 · Cycle 2" when more than one cycle; per session: warm-up (≥45 min: 5 min easy cardio + 3 min drills + 3 min ramp; else 3+2+2; bodyweight first lift gets "Practice Set … 1 min"), longevity finish (≥60: Mobility Flow 10 + Zone 2 15; ≥45: 5 + 10; else Mobility 5), lift time shared across groups (min 15), `generateExercises(for group, duration, focus)`, injury swaps, longevity joint-safe swaps (`longevitySwaps`, never below 8 reps).
3. Rest-day plan saved apart from the rotation (brisk walks top up missing aerobic minutes).
4. Persist: mesocycleWeeks, deloadEnabled, progressionStyle, progressionExperience, progressionGoal, programStartDate, scheduleMode, cycleDaysOn/Off, cycleStartDay (start of today), rotationIndexed = true, trainingWeekdays, programConfig, plannerVersion (= 3), programEditedByUser = false.
5. Today's workout: training-day index since cycleStartDay (rolling: `(diff/cycle)×daysOn + slot` when slot < daysOn; weekly: count of training weekdays before today) → `schedule[idx % count]`; nil = rest day.
6. A saved program from an older planner version is rebuilt on launch unless edited by the user (then shows the "rebuild" notice).

Smart Advisor split choice when not using the planner (`resolvedSplit`): Longevity/Flexibility → Full Body ≤ 4 days else Upper/Lower; < 4 → Full Body; 4 → PHUL if experienced and Strength/Muscle else Upper/Lower; 5 → PPL+UL if experienced else Upper/Lower; 6+ → PPL if experienced else Upper/Lower.

SmartPlanner steps (transliterate the file): goal templates → weekly targets (strength sessions, aerobic minutes, VO2max, mobility/balance, muscle frequency) with several candidate mixes; per-session fatigue (upper/lower/systemic), placement over the real day sequence (no same region hard on back-to-back days, no two hard days in a row for health goals, hardest after rest days); exercises from the equipment- and injury-tagged catalog scaled to length and experience (beginner max 4 sets, else 5; iso sets 2/3); weekly sets checked against the landmarks; candidates scored (frequency, volume, recovery, goal coverage, balance), best wins; one week (or 1–2 rolling cycles) repeated; timed warm-up counts toward the length; longevity uses lower-risk variations, 8+ reps (10+ for beginner compounds), 2–3 reps in reserve.

---

## 9. Gym Party (full port)

### 9.1 Mac behaviour (`GymParty.swift`, `GymPartyPane` in SocialTabView.swift)
- Transport: MultipeerConnectivity, Bonjour service `egf-gymparty`, encryption required, only while the Gym Party screen is open. Peer name `<player name>#<4 random hex>` (≤ 60 chars) so equal names both appear; discovery info `lv=<level>`. The lexically smaller name invites; invitations are accepted only while active.
- Start without a player → status "Pick a player first." On start: status "Looking for players nearby…". On a connection: add member (spinner until their card arrives), clear status, send own player card, and send the current boss + all hits if a boss exists. On disconnect: remove member. Errors: "Can't advertise: <error>. Allow Local Network access in Settings." / "Can't search nearby: <error>".
- Messages (JSON): `card(<EGF1 code>)` → member card set and the card is added to Rivals with source "nearby"; `boss(PartyBoss, hits)` → if a different raidID, replace the boss (damage 0) and clear hits, then apply each hit oldest first; `hit(PartyHit)` → apply.
- `PartyBoss` {raidID (UUID), bossID, name, symbol, hp, damage, defeatedAt?}; `hpRemaining = max(0, hp − damage)`. `PartyHit` {id (UUID), player (name), exercise, damage, at (epoch s)}.
- Summon: boss = `GameRules.bossForWeek(now)` (same weekly raid boss); **hp = 8000 × max(1, members + 1)**; new raidID; clears hits; broadcasts.
- Hit: on every completed set (workout screen) or the manual log, only while active, boss alive and reps > 0. **damage = weight > 0 ? Int(weight × reps) : reps × 25** (weight in lb). Applied locally and broadcast.
- Apply: dedupe by hit id; insert newest first; damage = Σ hits; first time damage ≥ hp → defeatedAt = now and a Rivals social event "Gym Party defeated <boss>: <me>, <member names>." (symbol burst).
- Leaderboard: damage per player name, descending.
- Share card: if the party boss is defeated, the share card features it (ShareCards.swift:150).
- No XP is awarded by Gym Party itself on the Mac; XP comes from the normal workout save. (The "shared session/XP" in the web brief maps to the shared boss HP, the shared hit log and the per-player damage board; adding party XP would be a new rule and needs an owner decision.)

UI (`GymPartyPane`), copy verbatim except transport wording:
- Card **Gym Party** (📡): Mac text "Players near you (same Wi-Fi or Bluetooth range) join automatically and trade player cards. Summon a boss and every set anyone completes hits it live." Web text: "Friends join with a QR code or a 6-character code and trade player cards. Summon a boss and every set anyone completes hits it live."
- Not active: primary **Start Gym Party**. Active: **Leave party** (destructive) and "N in party" (members + 1). Status line caption. Member rows: card avatar (28px) or spinner, "<name> · Lv N" or the raw peer name.
- Card **Co-op boss** (💥) when active. With boss: symbol 36pt orange, name, "remaining / hp HP" or "Defeated!" (green), red progress bar, leaderboard rows "name … damage"; divider; "Sets you complete in a workout hit the boss automatically. Training without the app's workout screen? Log a set here:"; steppers "N lb" 0–1000 step 5 (default 135) and "N reps" 1–100 (default 8); **Log set** (bolt, disabled when defeated); **New boss** when defeated. Without boss: "No boss yet. Anyone in the party can summon this week's boss; HP scales with party size." + **Summon boss** (flame).

### 9.2 Web transport design
Replace Multipeer with a server-held party at `/api/endgame/party/*` on the existing Worker + D1 (`Server/functions/api/endgame/[[path]].js`). Polling, not WebSocket: simple, works with the current Worker, no Durable Object needed.

Join flow:
- **Start Gym Party** → `POST party/create` → `{code, partyId, state}`. Code: 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (same alphabet as group invites), unique among open parties.
- Show the code large plus a QR of `https://batesai.org/api/auth/oauth/google?return_to=<urlencoded /endgamefitness/?party=CODE>` (sign-in, then back with `signed_in=1`). Generate the QR client-side with the vendored `qrcode.mjs` (qrcode-generator 1.4.4, MIT); no CDN, no server images.
- Joiners scan the QR (camera app opens the link) or type the code → `POST party/join {code}`. Opening `?party=CODE` (or legacy `#party=CODE`) while signed in joins directly, then strips the param; signed out → sign-in, then join.
- Each member sends their EGF1 player card on join (`card` field); cards land on the Rivals board with source "party" (replaces "nearby").
- "Nearby" on web means "people you invite with the code"; there is no automatic discovery. Say so in the UI copy (above).

Endpoints (all require the BatesAI session, JSON):
| Method | Path | Body | Result |
|---|---|---|---|
| POST | party/create | `{card}` | `{party}` |
| POST | party/join | `{code, card}` | `{party}`; 404 "No party with that code.", 409 "That party is full." (cap 12) |
| GET | party/state?code=&since= | | `{party}`; `since` = last hit seq, returns only newer hits |
| POST | party/summon | `{code}` | `{party}` (new boss, hp = 8000 × max(1, members)) |
| POST | party/hit | `{code, id, exercise, weight, reps}` | `{party}`; server computes damage with the Mac formula, ignores duplicate ids |
| POST | party/leave | `{code}` | `{ok}`; last member leaving closes the party |

`party` shape: `{code, members:[{userId, name, card, joinedAt}], boss:{raidId, bossId, name, symbol, hp, damage, defeatedAt}|null, hits:[{id, seq, player, exercise, damage, at}], seq}`. Note: the Mac's HP uses `members + 1` because `members` excludes self; the server's member list includes everyone, so it is `8000 × max(1, members.length)` — same number.

Migration `Server/migrations/0006_gym_party.sql` (proposal):
```sql
CREATE TABLE ef_parties (
 code TEXT PRIMARY KEY, created_by TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL, closed_at INTEGER,
 raid_id TEXT, boss_id TEXT, boss_hp INTEGER, boss_damage INTEGER NOT NULL DEFAULT 0, defeated_at INTEGER,
 seq INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE ef_party_members (
 code TEXT NOT NULL REFERENCES ef_parties(code) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 name TEXT NOT NULL, card TEXT, joined_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 PRIMARY KEY(code, user_id)
);
CREATE TABLE ef_party_hits (
 code TEXT NOT NULL REFERENCES ef_parties(code) ON DELETE CASCADE,
 raid_id TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL,
 user_id TEXT NOT NULL, player TEXT NOT NULL, exercise TEXT NOT NULL, damage INTEGER NOT NULL, at INTEGER NOT NULL,
 PRIMARY KEY(code, raid_id, id)
);
```
Server rules: validate weight 0–1500 and reps 1–100 (same caps as session evaluation), exercise ≤ 80 chars, card must decode/verify as EGF1 and its name matches the member; `INSERT OR IGNORE` hits for dedupe; boss damage = Σ hits for the current raid id; set `defeated_at` on first crossing; members idle > 10 min drop off the list; parties close after 6 h or when empty; keep closed parties 24 h then delete. Rate limit hits per user (e.g. 1 per second).

Client loop: poll `party/state` every 2 s while the Gym Party pane or an active workout is open, 10 s when the tab is hidden, stop on leave. Show "Reconnecting…" after two failed polls. Completed sets in the web active workout call `party/hit` exactly like the Mac `setLogged` hook.

Local same-device fallback (always works, no network): "Pass the phone" party among the local household players. Start creates an in-memory party with all local players as members; a member picker selects whose set it is; summon/hit/apply/leaderboard use the same code path as the server mode against `localStorage`; the code/QR area shows "Offline party on this device". If the server returns an error on create/join, offer "Start an offline party on this device instead".

Tests to add: `Server/tests/party.test.mjs` (create/join/full/duplicate hit/defeat once/HP scaling/leave closes) and a web unit test for the damage formula and dedupe.

---

## 10. How the current `Web/local-app` differs

Structure and names:
- Sidebar labels/icons: web Home ◈, Workout ↗, Community ♧, Progress ⌁, Programs ▦, Mesocycle ▦, Tools ⌕ (tab id `library`), Settings ⚙. Mac desktop: Dashboard, Workouts, Programs, Progress, Mesocycle, Tools, Community, Settings with the coloured pills above; Mac phone order is Home, Workout, Community, Progress, then More.
- Wordmark "ENDGAME / FITNESS" in caps with eyebrow headings ("YOUR JOURNEY / …", "STRONGER TOGETHER", "MAKE IT WORK FOR YOU") and marketing copy; the Mac uses gradient page titles ("Choose Your Program", "Mesocycle Training", "Fitness Tools", "Settings") and no eyebrows.
- Player box says "Level N · Adventurer"; the Mac uses rank bands (Initiate…Endgame) and hero classes.
- Web welcome page is a marketing split layout; the Mac sign-in is a centred card.

Flow:
- No player picker / household, no PINs, no backup import.
- No 7-step onboarding: web uses one preferences form; no waiver step, no goal cards, no 5RM assessment, no medical alert.
- No program wizard, no Quick Program Builder, no Create Your Own Workout, no edit/rebuild/drop banner.
- No SmartPlanner / SmartCoach: `engine.makePlan` rotates a fixed plan; `nextLoad` matches only the double-progression branch.

Rules that diverge from the Mac:
- Session XP is `min(350, sets × 10 + 50)` (Mac: volume/reps/time formula ×talents).
- Quests are 3 fixed quests ("Show up for yourself", "Build your rhythm", "Quality over chaos"), 75 XP each (Mac: deterministic daily 3 + weekly 2 from 6+6, own XP values).
- No achievements, PR records table, hero class, challenges, rivals/player cards, feed reactions/comments, Gym Party, rest timer, XP pop-ups, combos, session summary, share cards, avatar.
- Streaks/talents/seasons modules exist (`streaks.mjs`, `talents.mjs`, `seasons.mjs`) and appear to mirror the same JS origin as GameRules; re-verify each constant against section 6.
- Raids/groups come from the server (`raid/status`, `group/status`); the Mac raid is local (household) with the same boss catalog and HP rule.
- Community page is a single "Find your training party" page (friend codes, weekly 3-day party quest) instead of the 10-section Community tab.
- Tools: plate calculator + exercise guides only (Mac: six calculators).
- Settings: preferences form + unit + export; Mac has rest time, weekly goal, session-game toggles, import, reset programming, account sheet.
- Footer: "Public beta 1.1" with privacy/support/source links; keep the copyright line, drop the rest only if the owner agrees.

Not in the Mac app (do not carry into the port unless the owner asks): web-only marketing copy, "PUBLIC BETA · NO SUBSCRIPTION" badge, evidence links card, "Every fifth training week reduces volume" rule text (the Mac uses the wizard's mesocycle length + optional deload).

---

## 11. Build notes for the port

- Mobile-first: 16px gutters, no horizontal scroll, bottom tab bar under ~760px, sidebar above ~900px, sheets become full-screen modals on phones, steppers become −/+ buttons with ≥44px targets, segmented pickers wrap.
- Keep all stored weights in lb; convert on display.
- Pure modules to transliterate 1:1 with tests ported from `EngineSelfTest.swift`: GameRules, LocalGame engine, ProgressionEngine, SmartCoach, SmartPlanner, ProgramsMeso (catalog, templates), TrainingUnits/PlateMath, PlayerCardCode (HMAC via WebCrypto).
- Storage: local-first in `localStorage`/IndexedDB per player (mirrors LocalGameStore layout: players, household, per-player game state, per-player training log), synced to `/api/endgame/state` when signed in.
- Remove everywhere: HealthKit/Apple Health, Game Center, the "steps" quest, "Haptics (iPhone)" wording (use "Vibration (phones)").
