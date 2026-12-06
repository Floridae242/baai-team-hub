-- PostgreSQL schema equal to SQLite migrations 0000-0007. Column order is kept: seeds insert by position.
-- Dates are ISO text and booleans are 0/1, as the application compares them. "C" collation sorts as SQLite did.
CREATE TABLE teams (
  id TEXT COLLATE "C" PRIMARY KEY,
  slug TEXT COLLATE "C" NOT NULL UNIQUE,
  name TEXT COLLATE "C" NOT NULL,
  timezone TEXT COLLATE "C" NOT NULL DEFAULT 'Asia/Bangkok' CHECK (timezone = 'Asia/Bangkok')
);
CREATE TABLE users (
  id TEXT COLLATE "C" PRIMARY KEY,
  identity_subject TEXT COLLATE "C" NOT NULL UNIQUE,
  display_name TEXT COLLATE "C" NOT NULL
);
CREATE TABLE memberships (
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  user_id TEXT COLLATE "C" NOT NULL REFERENCES users(id),
  role TEXT COLLATE "C" NOT NULL CHECK (role IN ('member','lead','admin')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  can_propose INTEGER NOT NULL DEFAULT 0 CHECK (can_propose IN (0,1)),
  PRIMARY KEY (team_id, user_id)
);
CREATE TABLE sites (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  site_code TEXT COLLATE "C" NOT NULL,
  name TEXT COLLATE "C" NOT NULL,
  customer_name TEXT COLLATE "C" NOT NULL,
  customer_code TEXT COLLATE "C",
  cadence TEXT COLLATE "C" NOT NULL CHECK (cadence IN ('weekly','biweekly','monthly','custom')),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  UNIQUE (team_id, id),
  CONSTRAINT sites_code_unique UNIQUE (team_id, site_code)
);
CREATE TABLE site_assignments (
  team_id TEXT COLLATE "C" NOT NULL,
  site_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, site_id, user_id),
  FOREIGN KEY (team_id, site_id) REFERENCES sites(team_id, id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE reporting_periods (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  site_id TEXT COLLATE "C" NOT NULL,
  starts_on TEXT COLLATE "C" NOT NULL,
  ends_on TEXT COLLATE "C" NOT NULL CHECK (ends_on >= starts_on),
  due_at TEXT COLLATE "C" NOT NULL,
  waived INTEGER NOT NULL DEFAULT 0 CHECK (waived IN (0,1)),
  UNIQUE (team_id, id),
  CONSTRAINT reporting_periods_start_unique UNIQUE (team_id, site_id, starts_on),
  FOREIGN KEY (team_id, site_id) REFERENCES sites(team_id, id)
);
CREATE TABLE site_updates (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  period_id TEXT COLLATE "C" NOT NULL,
  author_id TEXT COLLATE "C" NOT NULL,
  work_status TEXT COLLATE "C" NOT NULL CHECK (work_status IN ('ontrack','risk','blocked')),
  summary TEXT COLLATE "C" NOT NULL,
  impact TEXT COLLATE "C",
  next_action TEXT COLLATE "C" NOT NULL,
  followup_owner_id TEXT COLLATE "C",
  followup_on TEXT COLLATE "C",
  submitted_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  CHECK ((followup_owner_id IS NULL) = (followup_on IS NULL)),
  UNIQUE (team_id, period_id),
  FOREIGN KEY (team_id, period_id) REFERENCES reporting_periods(team_id, id),
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, followup_owner_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE ndp_proposals (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  author_id TEXT COLLATE "C" NOT NULL,
  type TEXT COLLATE "C" NOT NULL CHECK (type IN ('skill','technology')),
  title TEXT COLLATE "C" NOT NULL,
  problem TEXT COLLATE "C" NOT NULL,
  team_use TEXT COLLATE "C" NOT NULL,
  next_action TEXT COLLATE "C",
  reference_url TEXT COLLATE "C",
  target_customers TEXT COLLATE "C",
  sales_note TEXT COLLATE "C",
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE skill_demands (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  site_id TEXT COLLATE "C" NOT NULL,
  created_by TEXT COLLATE "C" NOT NULL,
  title TEXT COLLATE "C" NOT NULL,
  description TEXT COLLATE "C",
  priority TEXT COLLATE "C" NOT NULL CHECK (priority IN ('high','medium','low')),
  starts_on TEXT COLLATE "C" NOT NULL,
  ends_on TEXT COLLATE "C" NOT NULL CHECK (ends_on >= starts_on),
  status TEXT COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  FOREIGN KEY (team_id, site_id) REFERENCES sites(team_id, id),
  FOREIGN KEY (team_id, created_by) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE skill_assessments (
  team_id TEXT COLLATE "C" NOT NULL,
  demand_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  level INTEGER NOT NULL CHECK (level BETWEEN 0 AND 5),
  evidence TEXT COLLATE "C",
  updated_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, demand_id, user_id),
  FOREIGN KEY (team_id, demand_id) REFERENCES skill_demands(team_id, id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE community_topics (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  author_id TEXT COLLATE "C" NOT NULL,
  category TEXT COLLATE "C" NOT NULL CHECK (category IN ('question','knowledge','idea')),
  title TEXT COLLATE "C" NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 150),
  body TEXT COLLATE "C" NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 6000),
  status TEXT COLLATE "C" NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT COLLATE "C" NOT NULL,
  last_activity_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, id),
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE community_replies (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  author_id TEXT COLLATE "C" NOT NULL,
  body TEXT COLLATE "C" NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 2000),
  created_at TEXT COLLATE "C" NOT NULL,
  UNIQUE (team_id, topic_id, id),
  FOREIGN KEY (team_id, topic_id) REFERENCES community_topics(team_id, id),
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE community_helpful_votes (
  team_id TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, topic_id, user_id),
  FOREIGN KEY (team_id, topic_id) REFERENCES community_topics(team_id, id),
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE community_solutions (
  team_id TEXT COLLATE "C" NOT NULL,
  topic_id TEXT COLLATE "C" NOT NULL,
  reply_id TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, topic_id),
  FOREIGN KEY (team_id, topic_id, reply_id) REFERENCES community_replies(team_id, topic_id, id) ON DELETE CASCADE
);
CREATE TABLE knowledge_posts (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  author_id TEXT COLLATE "C" NOT NULL,
  contact_id TEXT COLLATE "C",
  type TEXT COLLATE "C" NOT NULL CHECK (type IN ('insight','research','poc','aar')),
  title TEXT COLLATE "C" NOT NULL,
  summary TEXT COLLATE "C" NOT NULL,
  body TEXT COLLATE "C" NOT NULL,
  source TEXT COLLATE "C" CHECK (source IN ('ctc','ndp')),
  context TEXT COLLATE "C",
  business_idea TEXT COLLATE "C",
  status TEXT COLLATE "C" NOT NULL CHECK (status IN ('draft','published','archived')),
  created_at TEXT COLLATE "C" NOT NULL,
  published_at TEXT COLLATE "C",
  updated_at TEXT COLLATE "C" NOT NULL,
  archive_reason TEXT COLLATE "C",
  mutation_id TEXT COLLATE "C" NOT NULL,
  CHECK ((status='draft') = (published_at IS NULL)),
  CHECK ((status='archived') = (archive_reason IS NOT NULL)),
  UNIQUE (team_id, id),
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id),
  FOREIGN KEY (team_id, contact_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE tags (
  team_id TEXT COLLATE "C" NOT NULL REFERENCES teams(id),
  tag_key TEXT COLLATE "C" NOT NULL,
  name TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, tag_key)
);
CREATE TABLE tag_aliases (
  team_id TEXT COLLATE "C" NOT NULL,
  alias_key TEXT COLLATE "C" NOT NULL,
  tag_key TEXT COLLATE "C" NOT NULL,
  CHECK (alias_key<>tag_key),
  PRIMARY KEY (team_id, alias_key),
  FOREIGN KEY (team_id, tag_key) REFERENCES tags(team_id, tag_key) ON DELETE CASCADE
);
CREATE TABLE post_tags (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  tag_key TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, tag_key),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, tag_key) REFERENCES tags(team_id, tag_key) ON DELETE CASCADE
);
CREATE TABLE post_links (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  position INTEGER NOT NULL CHECK (position>=0),
  url TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, position),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE
);
CREATE TABLE audit_events (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  actor_id TEXT COLLATE "C" NOT NULL,
  action TEXT COLLATE "C" NOT NULL,
  target_id TEXT COLLATE "C" NOT NULL,
  details TEXT COLLATE "C",
  created_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, actor_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE learning_records (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  title TEXT COLLATE "C" NOT NULL,
  issuer TEXT COLLATE "C" NOT NULL,
  evidence_url TEXT COLLATE "C",
  completed_on TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE knowledge_comments (
  id TEXT COLLATE "C" PRIMARY KEY,
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  author_id TEXT COLLATE "C" NOT NULL,
  body TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  updated_at TEXT COLLATE "C" NOT NULL,
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, author_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE knowledge_likes (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, user_id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);
CREATE TABLE knowledge_bookmarks (
  team_id TEXT COLLATE "C" NOT NULL,
  post_id TEXT COLLATE "C" NOT NULL,
  user_id TEXT COLLATE "C" NOT NULL,
  created_at TEXT COLLATE "C" NOT NULL,
  PRIMARY KEY (team_id, post_id, user_id),
  FOREIGN KEY (team_id, post_id) REFERENCES knowledge_posts(team_id, id) ON DELETE CASCADE,
  FOREIGN KEY (team_id, user_id) REFERENCES memberships(team_id, user_id)
);

CREATE INDEX periods_team_due ON reporting_periods(team_id, due_at);
CREATE INDEX proposals_team_updated ON ndp_proposals(team_id, updated_at);
CREATE INDEX demands_team_status_start ON skill_demands(team_id, status, starts_on);
CREATE INDEX community_topic_activity ON community_topics(team_id, last_activity_at DESC, id DESC);
CREATE INDEX community_reply_order ON community_replies(team_id, topic_id, created_at, id);
CREATE INDEX knowledge_team_status ON knowledge_posts(team_id, status, updated_at DESC, id DESC);
CREATE INDEX knowledge_team_author ON knowledge_posts(team_id, author_id, updated_at DESC, id DESC);
CREATE INDEX knowledge_posts_by_tag ON post_tags(team_id, tag_key, post_id);
CREATE INDEX team_audit_events ON audit_events(team_id, created_at DESC, id DESC);
CREATE INDEX learning_team_user ON learning_records(team_id, user_id, completed_on DESC);
CREATE INDEX knowledge_comments_by_post ON knowledge_comments(team_id, post_id, created_at, id);
CREATE INDEX knowledge_bookmarks_by_user ON knowledge_bookmarks(team_id, user_id, post_id);

CREATE FUNCTION reporting_period_no_overlap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM reporting_periods p WHERE p.team_id = NEW.team_id AND p.site_id = NEW.site_id
      AND p.starts_on <= NEW.ends_on AND p.ends_on >= NEW.starts_on AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'reporting_period_overlap' USING ERRCODE = '23P01', CONSTRAINT = 'reporting_period_overlap';
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER reporting_period_no_overlap
AFTER INSERT OR UPDATE OF site_id, starts_on, ends_on ON reporting_periods
FOR EACH ROW EXECUTE FUNCTION reporting_period_no_overlap();

CREATE FUNCTION community_reply_activity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE community_topics SET last_activity_at = GREATEST(last_activity_at, NEW.created_at)
  WHERE team_id = NEW.team_id AND id = NEW.topic_id;
  RETURN NULL;
END $$;
CREATE TRIGGER community_reply_activity AFTER INSERT ON community_replies
FOR EACH ROW EXECUTE FUNCTION community_reply_activity();

INSERT INTO teams(id,slug,name) VALUES ('6ca3446a-a02b-48f8-b7c5-f19d77035307','baai','BAAI');
