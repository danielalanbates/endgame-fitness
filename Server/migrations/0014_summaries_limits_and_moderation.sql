-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- What one save adds up to for other players (the week's score, lifetime totals, recent workouts), kept beside the
-- save so a board, a feed or a friends list reads one small row per player instead of every player's whole history
-- (summaries.mjs). `revision` and `profile_at` say which save and which bodyweight it was worked out from.
CREATE TABLE IF NOT EXISTS ef_summaries (
 user_id TEXT PRIMARY KEY REFERENCES ef_accounts(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL,
 profile_at INTEGER NOT NULL DEFAULT 0,
 week INTEGER NOT NULL,
 pending_at INTEGER,
 v TEXT NOT NULL
);
-- How often an account wrote something, by kind and by time window (limits.mjs). Saves are counted on their own row.
CREATE TABLE IF NOT EXISTS ef_rate (
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 kind TEXT NOT NULL,
 bucket INTEGER NOT NULL,
 n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id, kind, bucket)
);
ALTER TABLE ef_state ADD COLUMN rate_hour INTEGER;
ALTER TABLE ef_state ADD COLUMN rate_n INTEGER;
-- A report keeps the name the reporter saw, so a name changed afterwards can still be judged.
ALTER TABLE ef_reports ADD COLUMN seen TEXT;
-- What a person decided about an account after reading its reports (Docs/MODERATION.md): 'clear' sets aside the reports
-- made up to then, 'pause' hides the account from other players until a time, 'rename' holds its chosen name back
-- until a time. `member` carries a pause over to the new account of someone who deleted theirs.
CREATE TABLE IF NOT EXISTS ef_moderation (
 id TEXT PRIMARY KEY,
 user_id TEXT REFERENCES ef_accounts(id) ON DELETE SET NULL,
 member TEXT,
 action TEXT NOT NULL CHECK(action IN ('clear','pause','rename')),
 until INTEGER,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ef_moderation_user ON ef_moderation(user_id, action);
CREATE INDEX IF NOT EXISTS ef_moderation_member ON ef_moderation(member);
-- How much food diary an account holds, kept up to date as rows change, so a save does not add up every row to find out.
CREATE TABLE IF NOT EXISTS ef_nutrition_usage (
 user_id TEXT PRIMARY KEY REFERENCES ef_accounts(id) ON DELETE CASCADE,
 n INTEGER NOT NULL,
 bytes INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS ef_nutrition_usage_add AFTER INSERT ON ef_nutrition_items
BEGIN
  UPDATE ef_nutrition_usage SET n=n+1, bytes=bytes+length(NEW.v) WHERE user_id=NEW.user_id;
END;
CREATE TRIGGER IF NOT EXISTS ef_nutrition_usage_change AFTER UPDATE OF v ON ef_nutrition_items
BEGIN
  UPDATE ef_nutrition_usage SET bytes=bytes+length(NEW.v)-length(OLD.v) WHERE user_id=NEW.user_id;
END;
CREATE TRIGGER IF NOT EXISTS ef_nutrition_usage_remove AFTER DELETE ON ef_nutrition_items
BEGIN
  UPDATE ef_nutrition_usage SET n=n-1, bytes=bytes-length(OLD.v) WHERE user_id=OLD.user_id;
END;
