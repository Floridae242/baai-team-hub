-- Optional details a person asking for help can give so the other person can judge the request quickly.
-- All are free of any inference: they are only what the requester typed or chose.
ALTER TABLE help_requests ADD COLUMN effort TEXT COLLATE "C" CHECK (effort IN ('quick','hours','day','days'));
ALTER TABLE help_requests ADD COLUMN work_mode TEXT COLLATE "C" CHECK (work_mode IN ('remote','onsite','either'));
ALTER TABLE help_requests ADD COLUMN place TEXT COLLATE "C" CHECK (length(place) <= 100);
ALTER TABLE help_requests ADD COLUMN project TEXT COLLATE "C" CHECK (length(project) <= 100);
