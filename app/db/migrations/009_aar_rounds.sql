-- Shared AAR rounds: the people taking part write cards on a board; the owner turns chosen cards into one knowledge
-- post. The board is seen by participants only. Rounds and cards go to the trash like other records (006).
CREATE TABLE aar_rounds_all (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  owner_id TEXT COLLATE "C" NOT NULL,
  title TEXT COLLATE "C" NOT NULL,
  project TEXT COLLATE "C" NOT NULL,
  company TEXT COLLATE "C",
  period TEXT COLLATE "C",
  site_id TEXT COLLATE "C",
  technologies TEXT COLLATE "C" NOT NULL,
  skills TEXT COLLATE "C" NOT NULL,
  -- The published or draft summary. One per round, so a round never produces a second post.
  post_id TEXT COLLATE "C",
  request_key TEXT COLLATE "C" NOT NULL,
  created_by TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  deleted_at TEXT COLLATE "C",
  deleted_by TEXT COLLATE "C",
  deleted_role TEXT COLLATE "C",
  deleted_reason TEXT COLLATE "C",
  UNIQUE (team_id, id),
  UNIQUE (team_id, post_id),
  UNIQUE (team_id, created_by, request_key),
  FOREIGN KEY (team_id, owner_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, created_by) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, site_id) REFERENCES sites_all(team_id, id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts_all(team_id, id)
);
CREATE TABLE aar_participants (
  team_id TEXT COLLATE "C" NOT NULL,
  round_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, round_id, user_id),
  FOREIGN KEY (team_id, round_id) REFERENCES aar_rounds_all(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE aar_cards_all (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  round_id TEXT COLLATE "C" NOT NULL,
  section TEXT COLLATE "C" NOT NULL CHECK (section IN ('expected','actual','well','improve','next')),
  body TEXT COLLATE "C" NOT NULL,
  -- Who follows up and by when, for cards under "next".
  owner_id TEXT COLLATE "C",
  due_on TEXT COLLATE "C",
  author_id TEXT COLLATE "C" NOT NULL,
  request_key TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  deleted_at TEXT COLLATE "C",
  deleted_by TEXT COLLATE "C",
  deleted_role TEXT COLLATE "C",
  deleted_reason TEXT COLLATE "C",
  UNIQUE (team_id, id),
  UNIQUE (team_id, author_id, request_key),
  FOREIGN KEY (team_id, round_id) REFERENCES aar_rounds_all(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, owner_id) REFERENCES memberships(team_id, user_id)
);
CREATE INDEX aar_participants_by_user ON aar_participants(team_id, user_id, round_id);
CREATE INDEX aar_cards_by_round ON aar_cards_all(team_id, round_id, created_at, id);
CREATE INDEX aar_rounds_trash ON aar_rounds_all (team_id, deleted_at DESC) WHERE deleted_at IS NOT NULL;
CREATE INDEX aar_cards_trash ON aar_cards_all (team_id, deleted_at DESC) WHERE deleted_at IS NOT NULL;

CREATE VIEW aar_rounds AS SELECT * FROM aar_rounds_all WHERE deleted_at IS NULL;
CREATE VIEW aar_cards AS SELECT * FROM aar_cards_all c WHERE c.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM aar_rounds r WHERE r.team_id=c.team_id AND r.id=c.round_id);

ALTER TABLE attachments_all DROP CONSTRAINT attachments_target_kind_check;
ALTER TABLE attachments_all ADD CONSTRAINT attachments_target_kind_check
  CHECK (target_kind IN ('card','knowledge','ctc','ndp','entry','comment','demand','aar'));
