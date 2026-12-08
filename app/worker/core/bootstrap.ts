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
