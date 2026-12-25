-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
-- Each finished workout of a save as its own row (state-store.mjs splitState / joinState), so the save itself stops
-- growing with history and no longer runs into the database's 2,000,000-byte limit on one value. `v` is the workout
-- and its sessionsMeta entry as JSON, `h` a hash of `v` so an unchanged workout is not written again, `ord` its place
-- in the save's list. A save's rows count only while ef_state.rows_write equals ef_state.write_id: a save written
-- without rows (an older build) is read whole from ef_state.data, as before.
CREATE TABLE IF NOT EXISTS ef_workouts (
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 id TEXT NOT NULL,
 ord INTEGER NOT NULL,
 finished INTEGER,
 h TEXT NOT NULL,
 v TEXT NOT NULL,
 PRIMARY KEY(user_id, id)
);
CREATE INDEX IF NOT EXISTS ef_workouts_order ON ef_workouts(user_id, ord);
ALTER TABLE ef_state ADD COLUMN rows_write TEXT;
