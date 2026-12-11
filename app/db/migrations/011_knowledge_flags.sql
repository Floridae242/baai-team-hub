-- A reader tells the author that a published post should be corrected, with a short reason.
-- One row per reader per post; the author's own post is refused by the application, not by this table.
-- Only the author and managers read the reasons, and never with the reader's name.
CREATE TABLE knowledge_flags (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  reason TEXT COLLATE "C" NOT NULL CHECK (length(reason) BETWEEN 1 AND 300),
  created_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, user_id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts_all(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE INDEX knowledge_flags_by_user ON knowledge_flags(team_id, user_id);
