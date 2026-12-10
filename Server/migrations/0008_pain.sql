-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- Per-exercise pain log: one row per pain report a player enters for one exercise (rules: pain-rules.mjs).
CREATE TABLE IF NOT EXISTS ef_pain_events (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 exercise TEXT NOT NULL CHECK(length(exercise) BETWEEN 1 AND 80),
 exercise_key TEXT NOT NULL,
 area TEXT,
 severity INTEGER NOT NULL CHECK(severity BETWEEN 1 AND 10),
 timing TEXT NOT NULL CHECK(timing IN ('during','after','next-day')),
 note TEXT NOT NULL DEFAULT '',
 occurred_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ef_pain_user_time ON ef_pain_events(user_id, occurred_at);
