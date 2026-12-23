-- Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
-- A pain entry can say what kind of pain it was (muscle, joint, bone, nerve) and which set it came on at. Both are optional.
ALTER TABLE ef_pain_events ADD COLUMN kind TEXT;
ALTER TABLE ef_pain_events ADD COLUMN set_no INTEGER;
