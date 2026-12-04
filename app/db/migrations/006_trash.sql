-- Trash bin: deleting marks a row; the original names become views that show only what is not deleted.
-- Each trashable table keeps its rows in <name>_all. Code that must see deleted rows reads <name>_all.
-- A view keeps the column list it was created with: a later migration that adds a column to <name>_all
-- must also recreate the view with CREATE OR REPLACE VIEW (tests/trash.test.mjs checks this).
DO $$
DECLARE name TEXT;
BEGIN
  FOREACH name IN ARRAY ARRAY['sites','reporting_periods','site_updates','ndp_proposals','skill_demands','topic_entries','topic_comments',
    'knowledge_posts','knowledge_comments','community_topics','community_replies','portfolio_cards','attachments'] LOOP
    EXECUTE format('ALTER TABLE %I RENAME TO %I', name, name || '_all');
    EXECUTE format('ALTER TABLE %I ADD COLUMN deleted_at TEXT COLLATE "C", ADD COLUMN deleted_by TEXT COLLATE "C", ADD COLUMN deleted_role TEXT COLLATE "C", ADD COLUMN deleted_reason TEXT COLLATE "C"', name || '_all');
    EXECUTE format('CREATE INDEX %I ON %I (team_id, deleted_at DESC) WHERE deleted_at IS NOT NULL', name || '_trash', name || '_all');
  END LOOP;
END $$;

-- A child stays hidden while its parent is in the trash, and comes back with it.
CREATE VIEW sites AS SELECT * FROM sites_all WHERE deleted_at IS NULL;
CREATE VIEW reporting_periods AS SELECT * FROM reporting_periods_all p WHERE p.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM sites s WHERE s.team_id=p.team_id AND s.id=p.site_id);
CREATE VIEW site_updates AS SELECT * FROM site_updates_all u WHERE u.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM reporting_periods p WHERE p.team_id=u.team_id AND p.id=u.period_id);
CREATE VIEW ndp_proposals AS SELECT * FROM ndp_proposals_all WHERE deleted_at IS NULL;
CREATE VIEW skill_demands AS SELECT * FROM skill_demands_all WHERE deleted_at IS NULL;
CREATE VIEW topic_entries AS SELECT * FROM topic_entries_all e WHERE e.deleted_at IS NULL AND CASE e.topic_kind
  WHEN 'site' THEN EXISTS (SELECT 1 FROM sites t WHERE t.team_id=e.team_id AND t.id=e.topic_id)
  WHEN 'ndp' THEN EXISTS (SELECT 1 FROM ndp_proposals t WHERE t.team_id=e.team_id AND t.id=e.topic_id)
  ELSE EXISTS (SELECT 1 FROM skill_demands t WHERE t.team_id=e.team_id AND t.id=e.topic_id) END;
CREATE VIEW topic_comments AS SELECT * FROM topic_comments_all c WHERE c.deleted_at IS NULL AND CASE c.topic_kind
  WHEN 'site' THEN EXISTS (SELECT 1 FROM sites t WHERE t.team_id=c.team_id AND t.id=c.topic_id)
  WHEN 'ndp' THEN EXISTS (SELECT 1 FROM ndp_proposals t WHERE t.team_id=c.team_id AND t.id=c.topic_id)
  ELSE EXISTS (SELECT 1 FROM skill_demands t WHERE t.team_id=c.team_id AND t.id=c.topic_id) END
  -- Replies are one level deep and go with the comment they answer.
  AND (c.parent_id IS NULL OR EXISTS (SELECT 1 FROM topic_comments_all p WHERE p.team_id=c.team_id AND p.id=c.parent_id AND p.deleted_at IS NULL));
CREATE VIEW knowledge_posts AS SELECT * FROM knowledge_posts_all WHERE deleted_at IS NULL;
CREATE VIEW knowledge_comments AS SELECT * FROM knowledge_comments_all c WHERE c.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM knowledge_posts p WHERE p.team_id=c.team_id AND p.id=c.post_id);
CREATE VIEW community_topics AS SELECT * FROM community_topics_all WHERE deleted_at IS NULL;
CREATE VIEW community_replies AS SELECT * FROM community_replies_all r WHERE r.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM community_topics t WHERE t.team_id=r.team_id AND t.id=r.topic_id);
CREATE VIEW portfolio_cards AS SELECT * FROM portfolio_cards_all WHERE deleted_at IS NULL;
CREATE VIEW attachments AS SELECT * FROM attachments_all WHERE deleted_at IS NULL;

-- Rounds in the trash do not block new dates; restoring one is checked like a new round.
CREATE OR REPLACE FUNCTION reporting_period_no_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM reporting_periods_all p WHERE p.team_id = NEW.team_id AND p.site_id = NEW.site_id AND p.deleted_at IS NULL
      AND p.starts_on <= NEW.ends_on AND p.ends_on >= NEW.starts_on AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'reporting_period_overlap' USING ERRCODE = '23P01', CONSTRAINT = 'reporting_period_overlap';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER reporting_period_no_overlap ON reporting_periods_all;
CREATE TRIGGER reporting_period_no_overlap
AFTER INSERT OR UPDATE OF site_id, starts_on, ends_on, deleted_at ON reporting_periods_all
FOR EACH ROW EXECUTE FUNCTION reporting_period_no_overlap();

CREATE OR REPLACE FUNCTION community_reply_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE community_topics_all SET last_activity_at = GREATEST(last_activity_at, NEW.created_at)
  WHERE team_id = NEW.team_id AND id = NEW.topic_id;
  RETURN NULL;
END $$;
