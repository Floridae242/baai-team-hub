-- Shared work on a site, proposal or skill: entries, comments, follows, history and notifications.
-- Adds tables and columns; existing rows keep their values. Rollback steps are in docs/operations.md.
CREATE TABLE site_profiles (
  team_id TEXT COLLATE "C" NOT NULL,
  site_id TEXT COLLATE "C" NOT NULL,
  services TEXT COLLATE "C",
  notes TEXT COLLATE "C",
  updated_by TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, site_id),
  FOREIGN KEY (team_id, site_id) REFERENCES sites(team_id, id),
  FOREIGN KEY (team_id, updated_by) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE topic_entries (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  topic_kind TEXT COLLATE "C" NOT NULL CHECK (topic_kind IN ('site','ndp','skill')),
  topic_id TEXT COLLATE "C" NOT NULL,
  type TEXT COLLATE "C" NOT NULL,
  title TEXT COLLATE "C" NOT NULL,
  body TEXT COLLATE "C",
  details TEXT COLLATE "C" NOT NULL DEFAULT '{}',
  owner_id TEXT COLLATE "C",
  due_on TEXT COLLATE "C",
  status TEXT COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','archived')),
  source_comment_id TEXT COLLATE "C",
  request_key TEXT COLLATE "C" NOT NULL,
  created_by TEXT COLLATE "C" NOT NULL,
  updated_by TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  UNIQUE (team_id, created_by, request_key),
  FOREIGN KEY (team_id, created_by) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, updated_by) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, owner_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE topic_comments (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  topic_kind TEXT COLLATE "C" NOT NULL CHECK (topic_kind IN ('site','ndp','skill')),
  topic_id TEXT COLLATE "C" NOT NULL,
  parent_id TEXT COLLATE "C",
  author_id TEXT COLLATE "C" NOT NULL,
  body TEXT COLLATE "C" NOT NULL,
  mentions TEXT COLLATE "C" NOT NULL DEFAULT '[]',
  pinned_by TEXT COLLATE "C",
  request_key TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  UNIQUE (team_id, author_id, request_key),
  FOREIGN KEY (team_id, parent_id) REFERENCES topic_comments(team_id, id),
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE topic_follows (
  team_id TEXT COLLATE "C" NOT NULL,
  topic_kind TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  following INTEGER NOT NULL CHECK (following IN (0,1)),
  PRIMARY KEY (team_id, topic_kind, topic_id, user_id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE topic_history (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  topic_kind TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  actor_id TEXT COLLATE "C" NOT NULL,
  summary TEXT COLLATE "C" NOT NULL,
  before TEXT COLLATE "C",
  after TEXT COLLATE "C",
  created_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, actor_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE notifications (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  type TEXT COLLATE "C" NOT NULL CHECK (type IN ('mention','reply','assigned','due','topic','help')),
  topic_kind TEXT COLLATE "C" NOT NULL CHECK (topic_kind IN ('site','ndp','skill','help')),
  topic_id TEXT COLLATE "C" NOT NULL,
  anchor TEXT COLLATE "C",
  actor_id TEXT COLLATE "C" NOT NULL,
  events INTEGER NOT NULL DEFAULT 1,
  group_key TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  read_at TEXT COLLATE "C",
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, actor_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE notification_settings (
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  muted TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, user_id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE UNIQUE INDEX one_unread_notice ON notifications(team_id, user_id, group_key) WHERE read_at IS NULL;
CREATE INDEX notices_by_user ON notifications(team_id, user_id, created_at DESC);
CREATE INDEX entries_by_topic ON topic_entries(team_id, topic_kind, topic_id, created_at);
CREATE INDEX comments_by_topic ON topic_comments(team_id, topic_kind, topic_id, created_at);
CREATE INDEX history_by_topic ON topic_history(team_id, topic_kind, topic_id, created_at DESC);

-- A proposed skill need not name a site yet. Topics that existed before were opened by a lead, so they count as agreed.
ALTER TABLE skill_demands ALTER COLUMN site_id DROP NOT NULL;
ALTER TABLE skill_demands ADD COLUMN work_example TEXT COLLATE "C";
ALTER TABLE skill_demands ADD COLUMN link_url TEXT COLLATE "C";
ALTER TABLE skill_demands ADD COLUMN confirmed_by TEXT COLLATE "C";
ALTER TABLE skill_demands ADD COLUMN confirmed_at TEXT COLLATE "C";
ALTER TABLE skill_demands ADD COLUMN updated_by TEXT COLLATE "C";
UPDATE skill_demands SET confirmed_by=created_by, confirmed_at=created_at;
ALTER TABLE ndp_proposals ADD COLUMN updated_by TEXT COLLATE "C";
ALTER TABLE portfolios ADD COLUMN audience TEXT COLLATE "C" NOT NULL DEFAULT 'team' CHECK (audience IN ('team','lead'));
ALTER TABLE attachments DROP CONSTRAINT attachments_target_kind_check;
ALTER TABLE attachments ADD CONSTRAINT attachments_target_kind_check
  CHECK (target_kind IN ('card','knowledge','ctc','ndp','entry','comment','demand'));
ALTER TABLE skill_assessments ADD COLUMN evidence_url TEXT COLLATE "C";
