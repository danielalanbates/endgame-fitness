-- Gym Party: server-held co-op parties joined by a 6-character code (QR or typed).
-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
CREATE TABLE ef_parties (
 code TEXT PRIMARY KEY, created_by TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 created_at INTEGER NOT NULL, closed_at INTEGER,
 raid_id TEXT, boss_id TEXT, boss_name TEXT, boss_symbol TEXT, boss_hp INTEGER, boss_damage INTEGER NOT NULL DEFAULT 0, defeated_at INTEGER,
 seq INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE ef_party_members (
 code TEXT NOT NULL REFERENCES ef_parties(code) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 name TEXT NOT NULL, card TEXT, joined_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 PRIMARY KEY(code, user_id)
);
CREATE INDEX ef_party_members_user ON ef_party_members(user_id);
CREATE TABLE ef_party_hits (
 code TEXT NOT NULL REFERENCES ef_parties(code) ON DELETE CASCADE,
 raid_id TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL,
 user_id TEXT NOT NULL, player TEXT NOT NULL, exercise TEXT NOT NULL, damage INTEGER NOT NULL, at INTEGER NOT NULL,
 PRIMARY KEY(code, raid_id, id)
);
