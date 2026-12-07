-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- Server-backed player blocks and abuse reports for feed, duels and leaderboards.
CREATE TABLE IF NOT EXISTS ef_blocks (
 blocker TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 blocked TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL,
 PRIMARY KEY(blocker, blocked), CHECK(blocker <> blocked)
);
CREATE INDEX IF NOT EXISTS ef_blocks_blocked ON ef_blocks(blocked);
CREATE TABLE IF NOT EXISTS ef_reports (
 id TEXT PRIMARY KEY,
 reporter TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 target_id TEXT REFERENCES ef_accounts(id) ON DELETE SET NULL,
 event_id TEXT,
 reason TEXT NOT NULL,
 detail TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ef_reports_reporter ON ef_reports(reporter, created_at);
