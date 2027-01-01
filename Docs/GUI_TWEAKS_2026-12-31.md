# 100 tweaks (GUI and code), Dec 31 2026: the plan and where each stands

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Website: https://batesai.org · Support: help@batesai.org

Daniel, Dec 31 2026: "think up 100 new tweaks to improve the gui and code. then get to work on it", then: "1 area of focus should be the diary on mobile. the nutrition diary still is disjointed and the different inputs create more than 1 row per item (bad)".

The numbers here are separate from the 50 in [GUI_IDEAS.md](GUI_IDEAS.md). Every fixed decision there still holds: custom icons, no emoji, friends-only Community, the RIR stepper, one Done per exercise, the 1-set cooldown, one Day header per day, and the Mac stays usable. The diary rule is in [NUTRITION.md](NUTRITION.md#diary-rows).

Size: S = an hour or two, M = a day, L = several days. Status: "Done 8.52.0" is in this release. "Open (check first)" is a guess from reading the code; confirm it in the app before building.

## The list

| # | Area | Tweak | Size | Status |
|---|------|-------|------|--------|
| 1 | Diary | One row per food per meal, from every input (search, plan, saved meal, copied meal, whole day) | M | Done 8.52.0 |
| 2 | Diary | A planned food leaves the plan when logged, so it cannot be logged twice | S | Done 8.52.0 |
| 3 | Diary | Rows saved before the rule are added up once on open; totals unchanged | S | Done 8.52.0 |
| 4 | Diary | A merged row reads in grams; the serving label drops out | S | Done 8.52.0 |
| 5 | Diary | Toast names the merge: "X added to Lunch: 296 g in one row" | S | Done 8.52.0 |
| 6 | Diary, phone | Food rows on two lines: name and kcal, then amount, macros and actions | M | Done 8.52.0 |
| 7 | Diary, phone | Meal header: name on its own line, Save, Load and Clear as small text actions, then the macros | S | Done 8.52.0 |
| 8 | Diary, phone | Day total shows protein, fat and carbs under the calories | S | Done 8.52.0 |
| 9 | Diary, phone | Search results and planned foods use the same two-line rows | M | Done 8.52.0 |
| 10 | Diary, phone | Touch targets: remove and add 44 px, swap 40 px, amount fields 40 px tall (measured at 390 px) | S | Done 8.52.0 |
| 11 | Diary, phone | Swap is icon-only on phone; the word stays on desktop and for screen readers | S | Done 8.52.0 |
| 12 | Diary | kJ energy unit on every diary and result table | S | Done 8.52.0 |
| 13 | Code | Tests for diary rows: `tests/diary-rows.test.mjs`, 8 tests | S | Done 8.52.0 |
| 14 | Diary, desktop | Swap wraps under the food name; move it into the actions column | S | Open |
| 15 | Diary, desktop | Long serving names cut off in the unit picker ("1 medium apple"); full name on hover | S | Open |
| 16 | Diary, phone | Toast covers the meal header and the tab bar; show it above the tab bar, for less time | S | Open |
| 17 | Diary, phone | Meal header stays in view while scrolling a long day | M | Open |
| 18 | Diary, phone | Target row shows calories only; add protein, fat and carbs targets under it | S | Open |
| 19 | Diary | Undo for Clear meal and for Load saved meal (both replace rows) | M | Open |
| 20 | Diary | Undo for removing one logged food | S | Open |
| 21 | Diary | Search results say what the meal already holds: "In Lunch: 170 g" | S | Open |
| 22 | Diary | The meal picker keeps its choice after a search and after a log | S | Open (check first) |
| 23 | Diary | Amount box accepts fractions ("1/2", "1 1/2") | S | Open |
| 24 | Diary | Remember the unit the player last used for each food | S | Open |
| 25 | Diary | Copy-yesterday button shows that meal's calories | S | Open |
| 26 | Diary | A banned and an allowed serving in one row: show the banned grams on their own line | M | Open |
| 27 | Diary | The planned-food flag carries over a merge: decide whether a searched serving should clear it | S | Open (decision) |
| 28 | Diary | Rows without a food id do not merge with id rows of the same food; match by name across both | M | Open |
| 29 | Diary | Food source (USDA or Endgame table) and last-checked date in the food's sheet | M | Open |
| 30 | Diary | Week strip: one total per day; tap a day to open it | L | Open |
| 31 | Nutrition data | Pumpkin pie and other seasonal foods missing from search (reported 12-28); check coverage | M | Open |
| 32 | Nutrition plan | Missed-yesterday replan: offer a new plan when yesterday was missed | L | Open |
| 33 | Nutrition plan | Plan reasons (why rows) full width and readable at 390 px | S | Open (check first) |
| 34 | Nutrition | Empty day: one card, one next step (log breakfast or build the plan) | S | Open |
| 35 | Nutrition | Footer line in plain words: "Food values: USDA FoodData Central and Endgame's own table" | S | Open |
| 36 | Nutrition | The allergy line in the footer links to the food rules | S | Open |
| 37 | Nutrition | Copy the day as plain text for a coach | S | Open |
| 38 | Nutrition | Print-friendly day view | M | Open |
| 39 | Training | "Same as last set" one-tap button on a set row | S | Open |
| 40 | Training | Last session's numbers shown while logging a set | M | Open |
| 41 | Training | Optional rest-timer start after a logged set (a setting) | M | Open |
| 42 | Training | Plate calculator from the weight box for barbell lifts | M | Open |
| 43 | Training | Warm-up sets suggested from the working weight | M | Open |
| 44 | Training | The exercise swap sheet uses the same row pattern as the food swap sheet | M | Open |
| 45 | Training | Session summary shows volume against the last time the lift was done | M | Open |
| 46 | Training | Personal records as one quiet line; no confetti, no emoji | S | Open |
| 47 | Training | Program week on phone: compact, with a done state per day | S | Open (check first) |
| 48 | Training | Set checkbox and delete cross: check their target sizes | S | Open (check first) |
| 49 | Layout, phone | Mobile menu bar jumps up when the page scrolls (reported 12-28) | M | Open (bug) |
| 50 | Layout, phone | Tab bar labels at 12 px: check legibility; raise to 13 px if needed | S | Open (check first) |
| 51 | Layout, phone | Safe-area padding under the tab bar on iPhone | S | Open (check first) |
| 52 | Layout, phone | Sheets keep the focused field in view when the keyboard opens | M | Open |
| 53 | Layout | Sub-pages (Nutrition settings) go back to the tab they came from | S | Open |
| 54 | Layout | A dot on a tab when it has something to do | S | Open |
| 55 | Layout | Coming back to Nutrition restores the scroll position | S | Open |
| 56 | Layout, desktop | Cap the diary width on wide screens so the columns do not stretch | S | Open (check first) |
| 57 | Layout | Settings: a search box to find a setting by name | M | Open |
| 58 | Layout, desktop | Keyboard shortcuts for the diary, listed in `KEYBOARD.md` | S | Open |
| 59 | Forms | Number boxes select their value on focus, so typing replaces it | S | Open (check first) |
| 60 | Forms | An out-of-range amount shows a message under the box, not only a toast | S | Open |
| 61 | Forms | Search waits 300 ms and shows "Searching" only when it is slow | S | Open (check first) |
| 62 | Forms | Every error says what to do next, with one button | M | Open |
| 63 | Feedback | "Saved" or "Waiting to sync" after each change | S | Open (check first) |
| 64 | Feedback | The offline notice says what still works | S | Open |
| 65 | Feedback | Toasts announced to screen readers (role status) | S | Open (check first) |
| 66 | Feedback | Warnings stay until dismissed; success toasts fade | S | Open |
| 67 | Accessibility | Muted text on dark passes WCAG AA (4.5:1) in every tone | S | Open (check first) |
| 68 | Accessibility | A visible focus ring on every control, for keyboard users | S | Open (check first) |
| 69 | Accessibility | Diary tables have captions | S | Open |
| 70 | Accessibility | Set checkbox and delete cross named for screen readers | S | Open (check first) |
| 71 | Accessibility | Phone layout holds at 200% text size | M | Open |
| 72 | Accessibility | Reduce Motion stops the toast slide | S | Open (check first) |
| 73 | Accessibility | Diary checked for contrast in light and dark themes | S | Open |
| 74 | Accessibility | Tap targets at least 44 px, measured, on workout screens and the meal-header Save, Load and Clear (36 px now) | M | Open |
| 75 | Performance | Food list cached after the first load; time to first search measured | M | Open |
| 76 | Performance | Typing an amount redraws only its row; commit on change | M | Open |
| 77 | Performance | Service worker precaches the fonts and nutrition art for first paint | S | Open |
| 78 | Performance | Largest images served at display size | S | Open (check first) |
| 79 | Performance | The build prints the size of each bundle file | S | Open |
| 80 | Performance | Arena and Achievements load on first open, not at start | M | Open |
| 81 | Performance | Long histories paged | M | Open |
| 82 | Performance | Fewer full re-renders after a sync (find which views re-render) | M | Open (check first) |
| 83 | Code | Split `views-nutrition.mjs` into diary, plan and settings modules | L | Open |
| 84 | Code | Move the diary consolidation out of the render path into a one-time load step | S | Open |
| 85 | Code | A script that sets the CSS fingerprint in `index.html` and `sw.js` (now done by hand) | S | Open |
| 86 | Code | Service worker cache label read from `package.json` (it still says 8.47.0) | S | Open |
| 87 | Code | Build list (`scripts/build-web.mjs`) generated from the folder, so a new module cannot be missed | M | Open |
| 88 | Code | Replace tests that match source text with tests that run the code | M | Open |
| 89 | Code | `style.css`: remove rules the phone block overrides; one section per screen | M | Open |
| 90 | Code | Browser smoke test for the diary at 390 px, run by `npm run` (no GitHub Actions) | M | Open |
| 91 | Code | One swap sheet for food and plan rows | S | Open |
| 92 | Code | Client errors tagged with the screen they happened on (check what is sent) | M | Open (check first) |
| 93 | Copy | "Meal goal" becomes "Goal for this meal" | S | Open |
| 94 | Copy | "Clear" becomes "Clear meal" on screen, as it already is for screen readers | S | Open |
| 95 | Copy | "Load" becomes "Load saved meal" | S | Open |
| 96 | Copy | The empty plan card says in one line what the plan does | S | Open |
| 97 | Copy | Settings options named by the result they give | S | Open |
| 98 | Copy | Button text in sentence case everywhere | S | Open (check first) |
| 99 | Trust | Each planned food shows one line on why it is suggested | S | Open (check first) |
| 100 | Trust | The not-a-dietitian line shows where targets are set, not only in the terms | S | Open |

## What was checked for 8.52.0

- `npm test`: 1,533 pass (1,525 before, plus 8 new diary tests).
- Headless Chrome, signed-in dev server, real clicks, at 390 px and 1280 px: no duplicate rows after two searches of one food, a planned food, the same food by search, Log the whole day, and a saved meal loaded into Lunch.
- Measured at 390 px: remove and add 44 px; amount fields at least 40 px tall; row swap 40 px; meal-header Save, Load and Clear 36 px tall (item 74).
- Not checked: a real phone (iPhone Safari, Android Chrome), Google sign-in, the Mac app, and the live site beyond the version check.

## Judgment calls in 8.52.0

- One row per food per meal. Searching a food that is already in the meal adds its grams to that row.
- A merged row reads in grams. Servings cannot be recovered from grams, so the serving label drops out.
- A planned food leaves the plan when it is logged; the rest of the plan stays.
- Old duplicate rows are added up when the day opens. Totals do not change.
- The planned-food flag (`planClean`) carries over a merge (item 27).

## Next steps for whoever continues

1. Phone diary first: items 16 to 18, then 14 and 15 on desktop.
2. Confirm each "Open (check first)" item in the app before building it; drop the ones that are already right.
3. Items 84 and 85 before other code work: they cut release risk.
4. Run the real-device pass in `Docs/REAL_DEVICE_CHECK.md` before more phone layout work. Nothing in this list has been seen on a real phone.
