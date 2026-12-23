-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- The name other players see is chosen by the player (public_name); without one it is the first name on the account.
-- A deleted account stays deleted: ef_deleted_members remembers when (by a one-way hash of the member, no name or
-- email), so another device does not upload its old copy into the new account, and blocks and reports other players
-- made about that member still apply if they come back (ef_carried_blocks, ef_reports.target_member).
ALTER TABLE ef_accounts ADD COLUMN public_name TEXT;
ALTER TABLE ef_accounts ADD COLUMN replaced_at INTEGER;
CREATE TABLE IF NOT EXISTS ef_deleted_members (
 member_hash TEXT PRIMARY KEY,
 deleted_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ef_carried_blocks (
 member_hash TEXT NOT NULL,
 blocker TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 PRIMARY KEY(member_hash, blocker)
);
ALTER TABLE ef_reports ADD COLUMN target_member TEXT;
CREATE INDEX IF NOT EXISTS ef_reports_target_member ON ef_reports(target_member);
