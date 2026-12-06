-- Admin Center: who made and last changed a site, who looks after a proposal, archive and hide marks.
-- Adds nullable columns only; existing rows are not rewritten. Rollback steps are in docs/operations.md.
ALTER TABLE sites ADD COLUMN created_by TEXT COLLATE "C";
ALTER TABLE sites ADD COLUMN created_at TEXT COLLATE "C";
ALTER TABLE sites ADD COLUMN updated_by TEXT COLLATE "C";
ALTER TABLE sites ADD COLUMN updated_at TEXT COLLATE "C";
ALTER TABLE ndp_proposals ADD COLUMN owner_id TEXT COLLATE "C";
ALTER TABLE ndp_proposals ADD COLUMN archived_at TEXT COLLATE "C";
ALTER TABLE ndp_proposals ADD COLUMN archived_by TEXT COLLATE "C";
ALTER TABLE community_topics ADD COLUMN pinned_at TEXT COLLATE "C";
ALTER TABLE community_topics ADD COLUMN hidden_at TEXT COLLATE "C";
ALTER TABLE community_topics ADD COLUMN hidden_reason TEXT COLLATE "C";
ALTER TABLE community_replies ADD COLUMN hidden_at TEXT COLLATE "C";
ALTER TABLE community_replies ADD COLUMN hidden_reason TEXT COLLATE "C";
