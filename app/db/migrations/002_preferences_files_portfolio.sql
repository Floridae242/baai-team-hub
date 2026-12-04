-- Personal and team view settings, private files with their links to items, and portfolio showcases.
-- Adds tables only; existing data is not touched. Rollback steps are in docs/operations.md.
CREATE TABLE user_preferences (
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  pref_key TEXT COLLATE "C" NOT NULL,
  value TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, user_id, pref_key),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE team_settings (
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  setting_key TEXT COLLATE "C" NOT NULL,
  value TEXT COLLATE "C" NOT NULL,
  updated_by TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, setting_key),
  FOREIGN KEY (team_id, updated_by) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE files (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  owner_id TEXT COLLATE "C" NOT NULL,
  upload_key TEXT COLLATE "C" NOT NULL,
  name TEXT COLLATE "C" NOT NULL,
  mime TEXT COLLATE "C" NOT NULL,
  size INTEGER NOT NULL CHECK (size > 0),
  content BYTEA NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  UNIQUE (team_id, owner_id, upload_key),
  FOREIGN KEY (team_id, owner_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE attachments (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  target_kind TEXT COLLATE "C" NOT NULL CHECK (target_kind IN ('card','knowledge','ctc','ndp')),
  target_id TEXT COLLATE "C" NOT NULL,
  kind TEXT COLLATE "C" NOT NULL CHECK (kind IN ('file','link','hub')),
  file_id TEXT COLLATE "C",
  url TEXT COLLATE "C",
  post_id TEXT COLLATE "C",
  label TEXT COLLATE "C",
  note TEXT COLLATE "C",
  position INTEGER NOT NULL,
  created_by TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  CHECK ((kind='file') = (file_id IS NOT NULL)),
  CHECK ((kind='link') = (url IS NOT NULL)),
  CHECK ((kind='hub') = (post_id IS NOT NULL)),
  FOREIGN KEY (team_id, file_id) REFERENCES files(team_id, id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, created_by) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE portfolios (
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  intro TEXT COLLATE "C",
  ask_me TEXT COLLATE "C",
  skills TEXT COLLATE "C",
  scene TEXT COLLATE "C" NOT NULL,
  accent TEXT COLLATE "C" NOT NULL,
  frame TEXT COLLATE "C" NOT NULL,
  focus TEXT COLLATE "C" NOT NULL,
  cover_mode TEXT COLLATE "C" NOT NULL CHECK (cover_mode IN ('scene','image')),
  cover_file_id TEXT COLLATE "C",
  avatar_file_id TEXT COLLATE "C",
  sections TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, user_id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, cover_file_id) REFERENCES files(team_id, id),
  FOREIGN KEY (team_id, avatar_file_id) REFERENCES files(team_id, id)
);
CREATE TABLE portfolio_cards (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  type TEXT COLLATE "C" NOT NULL CHECK (type IN ('project','poc','aar','certificate','learning')),
  title TEXT COLLATE "C" NOT NULL,
  role_text TEXT COLLATE "C",
  outcome TEXT COLLATE "C",
  happened_on TEXT COLLATE "C",
  cover_file_id TEXT COLLATE "C",
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0,1)),
  hidden INTEGER NOT NULL DEFAULT 0 CHECK (hidden IN (0,1)),
  position INTEGER NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, cover_file_id) REFERENCES files(team_id, id)
);
CREATE INDEX files_by_owner ON files(team_id, owner_id, created_at);
CREATE INDEX attachments_by_target ON attachments(team_id, target_kind, target_id, position);
CREATE INDEX attachments_by_file ON attachments(team_id, file_id);
CREATE INDEX cards_by_owner ON portfolio_cards(team_id, user_id, position);
CREATE UNIQUE INDEX one_featured_card ON portfolio_cards(team_id, user_id) WHERE featured = 1;
