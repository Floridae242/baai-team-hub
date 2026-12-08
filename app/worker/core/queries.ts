const first = <Result = Row>(db: Transaction, sql: string, ...args: unknown[]): Promise<Result | null> => db.prepare(sql).bind(...args).first<Result>();
const all = async <Result = Row>(db: Transaction, sql: string, ...args: unknown[]): Promise<Result[]> => (await db.prepare(sql).bind(...args).all<Result>()).results;
// Admin and team lead manage the team's content alike. Members, settings and logs stay admin only.
const managerRoles = ['admin', 'lead'];
const isManager = (user: { role?: string }): boolean => managerRoles.includes(user.role!);
// `role` is one role name, or 'manager' for either of the two above.
const roleClause = (role?: string): string => role === 'manager' ? " AND actor.role IN ('admin','lead')" : role ? ' AND actor.role=?' : '';
const actorAllowed = (role?: string, mayPropose = false): string => `EXISTS (
  SELECT 1 FROM memberships actor
  WHERE actor.team_id=? AND actor.user_id=? AND actor.active=1${roleClause(role)}${mayPropose ? ' AND actor.can_propose=1' : ''}
)`;
const actorBindings = (user: Actor, role?: string): string[] => role && role !== 'manager' ? [user.team_id, user.id, role] : [user.team_id, user.id];

async function requireActor(db: Transaction, user: Actor, role?: string, mayPropose?: boolean): Promise<void> {
  if (!await first(db, `SELECT 1 WHERE ${actorAllowed(role, mayPropose)}`, ...actorBindings(user, role))) forbidden();
}

async function currentUser(db: Transaction, slug: string, subject: string): Promise<Actor | null> {
  return first(db, `
    SELECT u.id,u.display_name,m.role,m.can_propose,t.id AS team_id,t.name AS team_name,t.slug AS team_slug,t.members_may_add AS team_open
    FROM users u JOIN memberships m ON m.user_id=u.id JOIN teams t ON t.id=m.team_id
    WHERE u.identity_subject=? AND t.slug=? AND m.active=1`, subject, slug);
}

const periodQuery = `
  SELECT p.id,p.site_id,p.starts_on,p.ends_on,p.due_at,p.waived,
    s.name AS site_name,s.site_code,s.customer_name,s.customer_code,
    a.site_id IS NOT NULL AND s.active=1 AS assigned,s.active AS site_active,
    r.id AS update_id,r.author_id,r.work_status,r.summary,r.impact,r.next_action,r.followup_owner_id,r.followup_on,
    r.submitted_at,r.updated_at,w.display_name AS author_name,f.display_name AS followup_owner_name,
    CASE WHEN r.id IS NOT NULL THEN 'submitted' WHEN p.waived=1 THEN 'waived'
      WHEN p.due_at < ? THEN 'overdue' ELSE 'pending' END AS report_status
  FROM reporting_periods p JOIN sites s ON s.team_id=p.team_id AND s.id=p.site_id
  LEFT JOIN site_assignments a ON a.team_id=s.team_id AND a.site_id=s.id AND a.user_id=?
  LEFT JOIN site_updates r ON r.team_id=p.team_id AND r.period_id=p.id
  LEFT JOIN users w ON w.id=r.author_id LEFT JOIN users f ON f.id=r.followup_owner_id
  WHERE p.team_id=?`;

// Assigned members report their own sites; admins may write the report of any active site.
const periodAccess = (user: Actor) => ({ site_active, ...row }: Row): Row =>
  ({ ...row, can_edit: Number(Boolean(site_active) && (isManager(user) || Boolean(row.assigned))) });

const proposalQuery = `
  SELECT p.*,u.display_name AS author_name,e.display_name AS updated_by_name,o.display_name AS owner_name FROM ndp_proposals p
  JOIN users u ON u.id=p.author_id LEFT JOIN users e ON e.id=p.updated_by LEFT JOIN users o ON o.id=p.owner_id WHERE p.team_id=?`;

const demandQuery = `
  SELECT d.*,s.name AS site_name,a.level AS my_level,a.evidence AS my_evidence,a.evidence_url AS my_evidence_url,
    cb.display_name AS created_by_name,eb.display_name AS updated_by_name,
    (SELECT count(*) FROM skill_assessments x JOIN memberships m
      ON m.team_id=x.team_id AND m.user_id=x.user_id AND m.active=1
      WHERE x.team_id=d.team_id AND x.demand_id=d.id) AS answered
  FROM skill_demands d LEFT JOIN sites s ON s.team_id=d.team_id AND s.id=d.site_id
  JOIN users cb ON cb.id=d.created_by LEFT JOIN users eb ON eb.id=d.updated_by
  LEFT JOIN skill_assessments a ON a.team_id=d.team_id AND a.demand_id=d.id AND a.user_id=?
  WHERE d.team_id=?`;

const memberQuery = `
  SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id
  WHERE m.team_id=? AND m.active=1 ORDER BY u.display_name,u.id`;

async function readState(db: Transaction, user: Actor, now: string): Promise<Row> {
  const team = user.team_id;
  const [sites, periods, proposals, demands, members, assignments] = await Promise.all([
    all(db, `SELECT s.*,a.site_id IS NOT NULL AND s.active=1 AS can_edit FROM sites s
      LEFT JOIN site_assignments a ON a.team_id=s.team_id AND a.site_id=s.id AND a.user_id=?
      WHERE s.team_id=? ORDER BY s.active DESC,s.site_code`, user.id, team),
    all(db, periodQuery + ' ORDER BY p.starts_on DESC,p.id', now, user.id, team),
    all(db, proposalQuery + ' ORDER BY p.updated_at DESC,p.id', team),
    all(db, demandQuery + " ORDER BY d.status='open' DESC,d.starts_on,d.id", user.id, team),
    all(db, `SELECT u.id,u.display_name,CASE WHEN u.id=? OR ?='lead' OR COALESCE(p.audience,'team')='team' THEN 1 ELSE 0 END AS portfolio_open
      FROM memberships m JOIN users u ON u.id=m.user_id LEFT JOIN portfolios p ON p.team_id=m.team_id AND p.user_id=m.user_id
      WHERE m.team_id=? AND m.active=1 ORDER BY u.display_name,u.id`, user.id, user.role, team),
    // Everyone in the team sees who looks after each site.
    all(db, `SELECT a.site_id,a.user_id FROM site_assignments a JOIN memberships m
      ON m.team_id=a.team_id AND m.user_id=a.user_id AND m.active=1 WHERE a.team_id=?`, team),
  ]);
  const owners = (id: string) => assignments.filter((row) => row.site_id === id).map((row) => row.user_id);
  return { user, sites: sites.map((site) => ({ ...site, assignees: owners(site.id) })), periods: periods.map(periodAccess(user)), proposals,
    demands: await withLevelSpread(db, user, demands), members };
}

// A lead needs names and site assignments to manage content; account codes stay with the admin.
async function readSetting(db: Transaction, user: Actor): Promise<Row> {
  if (!isManager(user)) forbidden();
  const team = user.team_id;
  const [members, assignments] = await Promise.all([
    all(db, `SELECT u.id,u.display_name,u.identity_subject,m.role,m.active,m.can_propose
      FROM memberships m JOIN users u ON u.id=m.user_id
      WHERE m.team_id=? AND ${actorAllowed('manager')} ORDER BY u.display_name`, team, ...actorBindings(user, 'manager')),
    all(db, `SELECT site_id,user_id FROM site_assignments WHERE team_id=? AND ${actorAllowed('manager')}`,
      team, ...actorBindings(user, 'manager')),
  ]);
  // An active manager is always included in their own team list.
  if (!members.some((member) => member.id === user.id && member.active === 1 && isManager(member))) forbidden();
  return { members: user.role === 'admin' ? members : members.map(({ identity_subject, ...member }) => member), assignments };
}

async function readItem(db: Transaction, user: Actor, now: string, kind: string, id: string): Promise<Row> {
  const team = user.team_id;
  let row: Row | null;
  switch (kind) {
    case 'periods':
      row = await first(db, periodQuery + ' AND p.id=?', now, user.id, team, id);
      if (row) row = periodAccess(user)(row);
      break;
    case 'proposals':
      row = await first(db, proposalQuery + ' AND p.id=?', team, id);
      break;
    case 'skills':
      row = await first(db, demandQuery + ' AND d.id=?', user.id, team, id);
      if (row && user.role === 'lead') {
        row.results = await all(db, `
          SELECT u.id,u.display_name,m.active,a.level,a.evidence FROM memberships m
          JOIN users u ON u.id=m.user_id LEFT JOIN skill_assessments a
            ON a.team_id=m.team_id AND a.user_id=m.user_id AND a.demand_id=?
          WHERE m.team_id=? AND ${actorAllowed('lead')} AND (m.active=1 OR a.level IS NOT NULL)
          ORDER BY m.active DESC,u.display_name,u.id`, id, team, ...actorBindings(user, 'lead'));
        if (!row.results.length) forbidden();
      }
      break;
    default:
      notFound();
  }
  if (!row) notFound();
  return row;
}
