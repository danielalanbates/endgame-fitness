-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- Indexes for two reads that run on every social request, and a count of AI calls shared by every server instance.
CREATE INDEX IF NOT EXISTS ef_reports_recent ON ef_reports(created_at, target_id, reporter);
CREATE INDEX IF NOT EXISTS ef_state_updated ON ef_state(updated_at);
CREATE TABLE IF NOT EXISTS ef_ai_usage (
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 kind TEXT NOT NULL,
 bucket INTEGER NOT NULL,
 n INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id, kind, bucket)
);
CREATE INDEX IF NOT EXISTS ef_ai_usage_bucket ON ef_ai_usage(bucket);
