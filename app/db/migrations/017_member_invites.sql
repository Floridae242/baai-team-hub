-- A roster the team admin loads before launch: who may join, with which role. Keyed by the employee id the SAP Sync Hub
-- returns for the person's signed-in email, so nobody has to know an Entra object id in advance. An invite is used once:
-- the first sign-in by that employee creates the membership with this role (worker/core/bootstrap.ts, enrolFromRoster).
CREATE TABLE member_invites (
  team_id TEXT COLLATE "C" NOT NULL,
  employee_id TEXT COLLATE "C" NOT NULL,
  display_name TEXT COLLATE "C" NOT NULL,
  role TEXT COLLATE "C" NOT NULL CHECK (role IN ('member','lead','admin')),
  claimed_by TEXT COLLATE "C",
  claimed_at TEXT COLLATE "C",
  PRIMARY KEY (team_id, employee_id),
  FOREIGN KEY (team_id) REFERENCES teams(id)
);
