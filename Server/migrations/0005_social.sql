-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- Social-game layer: fairness profile, kudos, rival challenges, achievements.
-- Feed and leaderboards are derived from ef_state at read time (no copies).
CREATE TABLE IF NOT EXISTS ef_social_profiles (
 user_id TEXT PRIMARY KEY REFERENCES ef_accounts(id) ON DELETE CASCADE,
 bodyweight_kg REAL CHECK(bodyweight_kg IS NULL OR bodyweight_kg BETWEEN 30 AND 300),
 sex TEXT NOT NULL DEFAULT 'm' CHECK(sex IN ('m','f')),
 updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ef_kudos (
 event_id TEXT NOT NULL, owner TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 emoji TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(event_id,user_id)
);
CREATE INDEX IF NOT EXISTS ef_kudos_owner ON ef_kudos(owner);
CREATE INDEX IF NOT EXISTS ef_kudos_giver ON ef_kudos(user_id,created_at);
CREATE TABLE IF NOT EXISTS ef_challenges (
 id TEXT PRIMARY KEY,
 challenger TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 opponent TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 metric TEXT NOT NULL CHECK(metric IN ('relVolume','days','dots')),
 week INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','declined','done')),
 winner TEXT, challenger_score REAL, opponent_score REAL,
 created_at INTEGER NOT NULL, CHECK(challenger <> opponent)
);
CREATE UNIQUE INDEX IF NOT EXISTS ef_challenge_pair_week ON ef_challenges(min(challenger,opponent),max(challenger,opponent),week);
CREATE INDEX IF NOT EXISTS ef_challenge_opponent ON ef_challenges(opponent);
CREATE TABLE IF NOT EXISTS ef_achievements (
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 achievement TEXT NOT NULL, unlocked_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,achievement)
);
