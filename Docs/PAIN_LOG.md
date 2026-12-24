# Pain log (per exercise)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Not medical advice. Nothing in the pain flow is sent to a person or an email address (7.25.0).

## What a player does
Exercise card in Workouts → **Log pain…** → area (or "Not sure"), severity 1–10, optional note. (7.36.0: the "when" question is gone. Pain after a set and pain during it have the same programming outcome, and "next day" told the app nothing. New entries are stored as `during`; `after` and `next-day` stay valid for entries logged before, and the server column keeps its check.) The lift's chip shows the status. The history on the same sheet lists the last 8 entries for that lift, each with Delete.

## Rules (`Web/local-app/pain-rules.mjs`, byte-identical copy in `Server/functions/_lib/pain-rules.mjs`)

| Level | Trigger (per movement, within the window) | Effect |
|---|---|---|
| clear | no entries in 60 days, or only older entries | none |
| watch | any entry in the last 14 days | chip "Recent pain on this lift"; next prescription one set fewer, load held (`micro-cycle.mjs`) |
| stop | severity 7+ in 28 days, or two entries of 4+ in 28 days (8.3.0, `stopReason`: one is enough when it is bone or nerve pain; three are needed when every one is muscle pain or came on in set 3 or later) | kept out of new programs, swap and substitute suggestions; Program view flags it |
| review | severity 7+ in 28 days, or three entries of 4+ in 28 days | the Pain plan says the restriction runs the full four weeks from the latest entry. Nothing is emailed or sent to a person |

Movements match on `painKey(name)`: lower case, single spaces.

## Head pain / migraines (7.36.0)

Daniel, a constant migraine sufferer: "I should be able to log head pain."
- `Head` is a pain area (`PAIN_AREAS`, both copies of `pain-rules.mjs`) and an injury area (`INJURY_AREAS`, chip "Head / migraines" under Injuries).
- **Head pain is never blamed on the lift it was logged on:** `restrictionFor` ignores `Head` events, so one migraine cannot stop Leg Curls. It acts through its area: severe (7+) or two moderate (4+) in four weeks is a stop-level area (`stopAreas`), and so is a ticked Head injury.
- **What a Head stop keeps out** (`injuryFlags`, `HEAD_LIFTS` / `HEAD_WORDS` in `program-generator.mjs`): heavy barbell squats, deadlifts, bench, overhead press and rows, weighted dips and pull-ups (breath-held straining), handstand and pike push-ups (upside down), medicine-ball slams, jumps, burpees and the Olympic lifts (jarring or explosive; box jumps become a medicine-ball chest pass). Dumbbell, machine and cable versions, light work, cardio and mobility stay. Skills: handstand and HSPU steps are blocked.
- **In a workout** (`pain-skip.mjs`): head pain swaps or skips only the exercises still to come that load Head, and the one it was logged on only if it loads Head itself.
- The pain plan has head tips, head red flags (a thunderclap or post-blow headache, fever with a stiff neck, confusion, vision loss, one-sided weakness, a new pattern) and its own "coming back" steps. General guidance, not medical advice, not a diagnosis. A constant migraine sufferer should have a doctor's advice on training.
- Tests: `tests/head-pain.test.mjs`, `Server/tests/pain-api.test.mjs`, three browser tests.

## The built-in Pain plan (7.25.0)

Daniel: the app is fully contained; injuries must never be sent to his email. The solution is inside the app.

- **Entry points:** the pain chip on an exercise ("… · see your pain plan"), the **Open your pain plan** button on the Log pain sheet, **Settings → Injury and pain guide**, and the Program page notes from `PM.coachFlags` (a stalled lift that loads a marked injury opens the plan; a lift with repeated missed reps opens its how-to sheet).
- **Logic** (`Web/local-app/pain-plan.mjs`, pure): `painPlan({ exercise | area, events, injuries, now })` returns the level (stop / watch / clear), whether it was severe, what the app already did (`appDid`), tips for the area (`AREA_TIPS`: avoid, still fine, gentle care), `RETURN_STEPS`, `RED_FLAGS` and `clearsOn` (the date the restriction lifts if nothing new is logged, found by stepping `PR.restrictionFor` / `PR.stopAreas` forward day by day). Opened with an exercise it follows that lift's status or its area's; opened with no exercise it defaults to the most recent area in the log.
- **Screen** (`views-pain.mjs`): the `painPlan` sheet, `painPlanArea` (pick another area), `painPlanLog` (to the Log pain sheet), `howToLift` (the form note's button).
- **Elbow (7.33.0):** every press, row, pull-up, curl and triceps move carries the Elbow flag (`injuryFlags`, see `Docs/PROGRAMMING_MODEL.md`), so ticking Elbow under Injuries, or stop-level Elbow pain, keeps them all out of the program, not seven named lifts.
- **Protection was already automatic:** `painAvoidKeys` (`program-model.mjs`) keeps a stopped lift and every lift that loads a stop-level area out of rebuilds, and `accommodatePain` rebuilds on its own after a log. The plan explains it; it does not change it.
- **Guard:** `tests/pain-plan.test.mjs` fails if `mailto:` or `help@batesai.org` appears in the pain, form, program or check-in screens.
- **Not touched:** reporting another player (Community) still opens an email draft, and Settings keeps a general support address. Neither is about injuries.

## Cancelling protection (8.6.0)
Settings → Injury and pain guide lists every marked injury, rehab plan and lift held or eased after pain. **Cancel Protection** (or **Cancel All**), then confirm. The area is un-ticked and its rehab plan ends; reports made before that moment stop counting toward holds (`programming.painCleared`, synced with the answers). The log itself is kept, and later reports count as usual. Tests: `tests/cancel-protection.test.mjs`.

## Easing back in (8.7.0)
**Ease Back In** sits beside Cancel Protection for a marked area or rehab plan. The area's rehab plan jumps to stage 4 (Return): its usual lifts come back at the player's level start (`rehab.mjs` `EASE_RAMPS`: 60/70/70/80%) and climb by the step each week (10/10/15/20%) until they are full. Old reports are cleared as for a cancel; new check-ins of 5 or more step back to stage 3. Red-flag plans and lifts held after pain do not offer it.

## Data path
1. `local-game.mjs` `logPain` validates (`validatePainEvent`) and stores the entry with a client id, `synced: false`. `removePain` queues the id in `painDeleted`.
2. `core.mjs` `syncPainLog` (on sign-in, and after each save or delete) POSTs unsynced entries, POSTs queued deletions, then GETs the account history and adds entries the device lacks.
3. Server: `Server/functions/_lib/pain-api.mjs` (`logPain`, `listPain`, `deletePain`). Table `ef_pain_events` (`Server/migrations/0008_pain.sql`). Restrictions are recomputed on the server from stored rows. A repeated id is ignored. A player can delete only their own entries. Max 100 entries per player per day. Account deletion removes all rows.
4. Program: `program-model.mjs` `buildFromAnswers` derives the stop list from `t.pain` and passes it to `program-generator.mjs` `generateProgram(…, { avoid })`, which reaches the planner's `ranked()`. The list is also stored on the program (`customProgram.avoid`) for swap and substitute suggestions. `local-game.mjs` refreshes that list on every log or delete.

## Entry ids (8.4.0)

A device chooses an entry's id. The server stores it as `<account id>:<id>` and answers with the plain id, so the same id on two accounts is two entries. Rows written before 8.4.0 keep their plain id: they are still listed, a repeat of one is still ignored, and delete finds either form.

## Ribs (8.3.0)
`Ribs` is a pain-log area, not a ticked injury. When it is held, `injuryFlags` (`loadsRibs` in `program-generator.mjs`) keeps out everything flagged for the abdomen except plain leg work (`RIB_STAYS`), plus presses, push-ups, dips, flyes, pull-ups, pulldowns, chest-supported rows, twisting drills and hard intervals (`RIB_WORDS`). Leg press, leg curls and extensions, calf raises, curls, pushdowns, lateral raises, band rows, bridges and easy cardio stay. "Chest" (pressure or tightness) is unchanged and still keeps everything above light effort out.

## Not done yet
- The set number is used only as "set 3 or later"; the app does not yet offer "stop one set earlier" as its own prescription.
- (Done 7.35.0) A stop flag used to leave moves out until the next rebuild even after its four weeks ended. `program-model.mjs` `refreshPainExpiry` compares the list the program was built with (`customProgram.avoid`) with today's and rebuilds (mesocycle week kept) when they differ. It runs when the app opens (`ensureProgram`) and when a long-open tab comes back (`visibilitychange` in `app.mjs`); a pain save already rebuilt through `accommodatePain`. The "What your program learned" log says "X is back in your program".
- (Done 7.35.0) **Ticked injuries are re-checked** (`injury-care.mjs`): `t.injurySince` / `t.injuryAsked` (this device) date each ticked injury (`trackInjuries`, run on every rebuild and at launch). After 28 days a card on Workouts and Program asks "Is your elbow better?": **It's better** (`clearInjury`: un-ticks it, rebuilds, logs it, shows "What changed") or **Still hurts** (asks again in 28 days). Never during a workout. Pain logged in the last four weeks still holds its own moves out after "It's better".
- (Changed 7.51.0) **Hold length by goal level, check-ins count, no "It's better"** (`pain-hold.mjs`). A stop lasts beginner 28 / intermediate 21 / advanced 14 / competitor 7 days (goal level the program is built at; no goal: training years under 1 → 28, under 3 → 21, else 14); watch is half the hold, at least 7 days. Why: a beginner loses little by waiting and has the least feel for sore versus hurt; the higher the level, the more a long hold costs in lost training and the better the athlete reads their own pain, so the hold shrinks and the check-ins decide more; a week is the floor because an acute flare needs about that long to settle. Check-in pain counts per area (sharp 7, mild 4, joints sore before training 3); two clean check-ins after the last report, once it is at least half a hold old (min 4 days), bring the area back early. Releases (early or at the end of the hold) land at the start of a microcycle; new holds land at once. The "Is your elbow better?" card is gone: a ticked injury comes off at a microcycle start after a full hold of clean check-ins (none naming it, no pain logged there, at least two). The server keeps the 28-day rule for its own restriction list.
- Watch-level effects are implemented in 7.8.0 (see `Docs/MICRO_CYCLE.md`).

## Tests
- `Server/tests/pain-api.test.mjs`: thresholds, window, idempotent retry, per-player privacy, delete, daily cap, byte-identity with the web copy.
- `Web/local-app/tests/program-pain.test.mjs`: stop removes a lift from the next build, removing the entries restores it, watch keeps it, substitutes respect the list, invalid entries are refused.
