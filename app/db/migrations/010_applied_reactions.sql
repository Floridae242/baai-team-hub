-- A reader marks a published post as "applied": they used the lesson in their own work.
-- One row per reader per post; the author's own post is refused by the application, not by this table.
CREATE TABLE knowledge_applied (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, user_id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts_all(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE INDEX knowledge_applied_by_user ON knowledge_applied(team_id, user_id);
