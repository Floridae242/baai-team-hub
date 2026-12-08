-- Whether every active member of the team may add sites and NDP proposals without a grant.
-- Kept on the team row, not inferred from its slug, so renaming the team does not change who may write.
ALTER TABLE teams ADD COLUMN members_may_add INTEGER NOT NULL DEFAULT 0;
UPDATE teams SET members_may_add = 1 WHERE slug = 'baai';
