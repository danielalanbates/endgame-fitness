-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- A player's food diary and nutrition settings, one row per item (a day's food, a weigh-in, the settings), so two
-- devices merge item by item and the newest edit of each wins (nutrition-api.mjs, Web/local-app/nutrition-sync.mjs).
CREATE TABLE IF NOT EXISTS ef_nutrition_items (
 user_id TEXT NOT NULL REFERENCES ef_accounts(id) ON DELETE CASCADE,
 k TEXT NOT NULL CHECK(length(k) BETWEEN 1 AND 24),
 v TEXT NOT NULL,
 t INTEGER NOT NULL,
 seq INTEGER NOT NULL,
 PRIMARY KEY (user_id, k)
);
CREATE INDEX IF NOT EXISTS ef_nutrition_user_seq ON ef_nutrition_items(user_id, seq);
