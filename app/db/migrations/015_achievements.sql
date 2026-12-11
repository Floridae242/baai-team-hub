-- Points, badges and profile frames earned from verified activity (docs/achievements.md).
-- One row per earned event. UNIQUE (team, user, rule, source_key) is what makes "one event, one reward" hold for
-- resends and concurrent requests. A row is never deleted: when its source stops being true it is revoked
-- (revoked_at), and it comes back if the source does. Points are stored at grant time so a later rule change
-- does not rewrite history.
CREATE TABLE achievement_awards (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  rule TEXT COLLATE "C" NOT NULL CHECK (rule IN ('aar_card_selected','first_aar','applied_context','help_confirmed','answer_selected')),
  source_key TEXT COLLATE "C" NOT NULL,
  source_kind TEXT COLLATE "C" NOT NULL,
  source_id TEXT COLLATE "C" NOT NULL,
  -- The other person in the event (who applied, who confirmed, who chose). Never shown next to the reward.
  actor_id TEXT COLLATE "C",
  points INTEGER NOT NULL CHECK (points >= 0),
  reason TEXT COLLATE "C" NOT NULL,
  granted_at TEXT COLLATE "C" NOT NULL,
  revoked_at TEXT COLLATE "C",
  revoked_reason TEXT COLLATE "C",
  UNIQUE (team_id, user_id, rule, source_key),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE INDEX achievement_awards_by_user ON achievement_awards(team_id, user_id, granted_at DESC);

-- What a member chose to wear on the profile.
CREATE TABLE achievement_profile (
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  badge TEXT COLLATE "C",
  frame TEXT COLLATE "C",
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, user_id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);

-- The cards the round owner chose for the summary, recorded by the server so a card's author can be credited.
CREATE TABLE aar_summary_cards (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  card_id TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, card_id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts_all(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, card_id) REFERENCES aar_cards_all(team_id, id) ON DELETE CASCADE
);

-- How a reader used the lesson, written by that reader; the author and managers read it.
ALTER TABLE knowledge_applied ADD COLUMN note TEXT COLLATE "C" CHECK (note IS NULL OR length(note) BETWEEN 1 AND 500);

-- The requester's confirmation that the help was done as agreed.
ALTER TABLE help_requests ADD COLUMN confirmed_at TEXT COLLATE "C";

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('mention','reply','assigned','due','topic','help','applied','flag','award'));
ALTER TABLE notifications DROP CONSTRAINT notifications_topic_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_topic_kind_check
  CHECK (topic_kind IN ('site','ndp','skill','help','knowledge','achievement'));
