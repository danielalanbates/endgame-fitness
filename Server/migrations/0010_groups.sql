-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- Rename guilds to groups (Daniel, 2026-12-21): the word "guild" is retired everywhere.
-- 0003 created ef_guilds / ef_guild_members; this renames them in place so existing
-- memberships, invite codes and roles survive. Fresh databases run 0003 then this.
ALTER TABLE ef_guilds RENAME TO ef_groups;
ALTER TABLE ef_guild_members RENAME TO ef_group_members;
ALTER TABLE ef_group_members RENAME COLUMN guild_id TO group_id;
DROP INDEX IF EXISTS ef_guild_roster;
CREATE INDEX IF NOT EXISTS ef_group_roster ON ef_group_members(group_id,user_id);
DROP TRIGGER IF EXISTS ef_guild_after_leave;
CREATE TRIGGER IF NOT EXISTS ef_group_after_leave AFTER DELETE ON ef_group_members
BEGIN
  UPDATE ef_group_members SET role='owner'
    WHERE OLD.role='owner' AND user_id=(SELECT min(user_id) FROM ef_group_members WHERE group_id=OLD.group_id);
  DELETE FROM ef_groups WHERE id=OLD.group_id AND NOT EXISTS
    (SELECT 1 FROM ef_group_members WHERE group_id=OLD.group_id);
END;
-- Stored words: old "guilded" achievement rows are mapped to "grouped" in code
-- (social-api.mjs), so earners keep them with any subset of migrations applied.
