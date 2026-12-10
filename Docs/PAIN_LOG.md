# Pain log (per exercise)

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
Support: help@batesai.org · Not medical advice.

## What a player does
Exercise card in Workouts → **Log pain…** → area (or "Not sure"), severity 1–10, when (during / after / next day), optional note. The lift's chip shows the status. The history on the same sheet lists the last 8 entries for that lift, each with Delete.

## Rules (`Web/local-app/pain-rules.mjs`, byte-identical copy in `Server/functions/_lib/pain-rules.mjs`)

| Level | Trigger (per movement, within the window) | Effect |
|---|---|---|
| clear | no entries in 60 days, or only older entries | none |
| watch | any entry in the last 14 days | chip "Recent pain on this lift" (prescriptions not yet changed) |
| stop | severity 7+ in 28 days, or two entries of 4+ in 28 days | kept out of new programs, swap and substitute suggestions; Program view flags it |
| review | severity 7+ in 28 days, or three entries of 4+ in 28 days | chip and sheet ask for a coach or clinician (help@batesai.org) |

Movements match on `painKey(name)`: lower case, single spaces.

## Data path
1. `local-game.mjs` `logPain` validates (`validatePainEvent`) and stores the entry with a client id, `synced: false`. `removePain` queues the id in `painDeleted`.
2. `core.mjs` `syncPainLog` (on sign-in, and after each save or delete) POSTs unsynced entries, POSTs queued deletions, then GETs the account history and adds entries the device lacks.
3. Server: `Server/functions/_lib/pain-api.mjs` (`logPain`, `listPain`, `deletePain`). Table `ef_pain_events` (`Server/migrations/0008_pain.sql`). Restrictions are recomputed on the server from stored rows. A repeated id is ignored. A player can delete only their own entries. Max 100 entries per player per day. Account deletion removes all rows.
4. Program: `program-model.mjs` `buildFromAnswers` derives the stop list from `t.pain` and passes it to `program-generator.mjs` `generateProgram(…, { avoid })`, which reaches the planner's `ranked()`. The list is also stored on the program (`customProgram.avoid`) for swap and substitute suggestions. `local-game.mjs` refreshes that list on every log or delete.

## Not done yet
- Watch-level entries should hold load or cut a set on the next week's prescription (micro-cycle regulation). This is the next PR.
- A stop flag does not change the active program until the player rebuilds it (Build Your Program). The Program view says so.

## Tests
- `Server/tests/pain-api.test.mjs`: thresholds, window, idempotent retry, per-player privacy, delete, daily cap, byte-identity with the web copy.
- `Web/local-app/tests/program-pain.test.mjs`: stop removes a lift from the next build, removing the entries restores it, watch keeps it, substitutes respect the list, invalid entries are refused.
