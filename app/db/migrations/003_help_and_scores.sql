-- Self-declared availability, help requests with their history, and when an answer was first selected.
-- Adds tables only; existing data is not touched. Rollback steps are in docs/operations.md.
CREATE TABLE help_availability (
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  status TEXT COLLATE "C" CHECK (status IN ('available','limited','busy')),
  until_on TEXT COLLATE "C",
  topics TEXT COLLATE "C",
  note TEXT COLLATE "C",
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, user_id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE help_requests (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  request_key TEXT COLLATE "C" NOT NULL,
  kind TEXT COLLATE "C" NOT NULL CHECK (kind IN ('consult','assign')),
  requester_id TEXT COLLATE "C" NOT NULL,
  recipient_id TEXT COLLATE "C" NOT NULL CHECK (recipient_id <> requester_id),
  source_kind TEXT COLLATE "C" CHECK (source_kind IN ('ctc','ndp','community','skill')),
  source_id TEXT COLLATE "C",
  title TEXT COLLATE "C" NOT NULL,
  problem TEXT COLLATE "C" NOT NULL,
  tried TEXT COLLATE "C",
  skills TEXT COLLATE "C",
  due_on TEXT COLLATE "C",
  status TEXT COLLATE "C" NOT NULL CHECK (status IN ('waiting','info','active','done','declined','cancelled')),
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  UNIQUE (team_id, requester_id, request_key),
  FOREIGN KEY (team_id, requester_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, recipient_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE help_request_events (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  request_id TEXT COLLATE "C" NOT NULL,
  actor_id TEXT COLLATE "C" NOT NULL,
  status TEXT COLLATE "C" NOT NULL,
  note TEXT COLLATE "C",
  created_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, request_id) REFERENCES help_requests(team_id, id),
  FOREIGN KEY (team_id, actor_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE community_solution_events (
  team_id TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  reply_id TEXT COLLATE "C" NOT NULL,
  first_selected_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, topic_id, reply_id)
);
-- Answers selected before this table existed are dated by when the reply was written.
INSERT INTO community_solution_events
  SELECT s.team_id,s.topic_id,s.reply_id,r.created_at FROM community_solutions s
  JOIN community_replies r ON r.team_id=s.team_id AND r.id=s.reply_id;
CREATE INDEX help_by_recipient ON help_requests(team_id, recipient_id, status);
CREATE INDEX help_by_requester ON help_requests(team_id, requester_id, status);
CREATE INDEX help_events_by_request ON help_request_events(team_id, request_id, created_at);
