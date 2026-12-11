// The first admin of an empty team.
const noAdmin = `NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.team_id=t.id AND m.role='admin' AND m.active=1
)`;

async function mayBootstrap(db: Transaction, slug: string, subject: string, configuredSubject: string | undefined): Promise<boolean> {
  if (!configuredSubject || subject !== configuredSubject) return false;
  return Boolean(await first(db, `SELECT id FROM teams t WHERE t.slug=? AND ${noAdmin}`, slug));
}

async function bootstrapAdmin(db: Database, slug: string, subject: string, body: JsonBody): Promise<{ ok: true }> {
  const name = textField(body.display_name, 'ชื่อผู้ดูแล', 100);
  await db.batch([
    db.prepare(`INSERT INTO users(id,identity_subject,display_name)
      SELECT ?,?,? FROM teams t WHERE t.slug=? AND ${noAdmin}
      ON CONFLICT(identity_subject) DO NOTHING`).bind(crypto.randomUUID(), subject, name, slug),
    db.prepare(`WITH promoted AS (
        INSERT INTO memberships(team_id,user_id,role,active)
        SELECT t.id,u.id,'admin',1 FROM teams t JOIN users u ON u.identity_subject=?
        WHERE t.slug=? AND ${noAdmin}
        ON CONFLICT(team_id,user_id) DO UPDATE SET role='admin',active=1 RETURNING team_id,user_id
      )
      INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,team_id,user_id,'admin_bootstrapped',user_id,NULL,? FROM promoted`)
      .bind(subject, slug, crypto.randomUUID(), new Date().toISOString()),
  ]);
  if ((await currentUser(db, slug, subject))?.role !== 'admin') forbidden();
  return { ok: true };
}

// A signed-in employee with no membership yet joins once, with the role the roster gave them. Only the SAP-verified employee id
// counts (never a name or an email the browser sent), the invite is claimed in the same transaction that creates the membership,
// and an employee whose membership was later closed does not come back this way.
async function enrolFromRoster(db: Database, slug: string, subject: string, employee: Employee | null): Promise<Actor | null> {
  if (!employee?.employeeId) return null;
  const claimed = await db.transaction(async (tx) => {
    const invite = await first(tx, `UPDATE member_invites SET claimed_at=?, claimed_by=?
      WHERE employee_id=? AND claimed_at IS NULL AND team_id=(SELECT id FROM teams WHERE slug=?)
      RETURNING team_id,display_name,role`, new Date().toISOString(), subject, employee.employeeId, slug);
    if (!invite) return false;
    const userId = crypto.randomUUID();
    await tx.prepare(`INSERT INTO users(id,identity_subject,display_name) VALUES (?,?,?) ON CONFLICT(identity_subject) DO NOTHING`)
      .bind(userId, subject, invite.display_name).run();
    await tx.prepare(`INSERT INTO memberships(team_id,user_id,role,active)
      SELECT ?,u.id,?,1 FROM users u WHERE u.identity_subject=? ON CONFLICT(team_id,user_id) DO NOTHING`)
      .bind(invite.team_id, invite.role, subject).run();
    await tx.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,?,u.id,'member_enrolled_from_roster',u.id,NULL,? FROM users u WHERE u.identity_subject=?`)
      .bind(crypto.randomUUID(), invite.team_id, new Date().toISOString(), subject).run();
    return true;
  });
  return claimed ? currentUser(db, slug, subject) : null;
}
