const learningColumns = 'r.id,r.user_id,r.title,r.issuer,r.evidence_url,r.completed_on,r.updated_at';

async function readLearning(db: Transaction, user: Actor): Promise<Row> {
  await requireActor(db, user);
  const mine = await all(db, `SELECT ${learningColumns} FROM learning_records r
    WHERE r.team_id=? AND r.user_id=? ORDER BY r.completed_on DESC,r.id`, user.team_id, user.id);
  if (user.role !== 'lead') return { mine, team: null };
  const rows = await all(db, `SELECT m.user_id AS member_id,u.display_name,${learningColumns}
    FROM memberships m JOIN users u ON u.id=m.user_id
    LEFT JOIN learning_records r ON r.team_id=m.team_id AND r.user_id=m.user_id
    WHERE m.team_id=? AND m.active=1 AND ${actorAllowed('lead')}
    ORDER BY u.display_name,m.user_id,r.completed_on DESC,r.id`, user.team_id, ...actorBindings(user, 'lead'));
  const team = [...new Map(rows.map((row) => [row.member_id, row])).values()].map((member) => ({
    user_id: member.member_id,
    display_name: member.display_name,
    records: rows.filter((row) => row.member_id === member.member_id && row.id)
      .map(({ member_id, display_name, ...record }) => record),
  }));
  return { mine, team };
}

function learningInput(body: JsonBody, now: string): [string, string, string | null, string] {
  const input: [string, string, string | null, string] = [
    textField(body.title, 'ชื่อหลักสูตรหรือใบรับรอง', 150),
    textField(body.issuer, 'ผู้ออกหรือแหล่งเรียน', 100),
    safeLink(body.evidence_url),
    calendarDate(body.completed_on, 'วันที่เรียนจบ'),
  ];
  const today = bangkokDay(now);
  if (input[3] > today) fail(400, 'วันที่เรียนจบต้องไม่เกินวันนี้');
  return input;
}

async function saveLearning(db: Transaction, user: Actor, now: string, id: string | undefined, body: JsonBody & Partial<import('../../shared/types/api.js').SaveLearningBody>): Promise<Row> {
  const input = learningInput(body, now);
  if (!id) {
    const created = await first(db, `
      INSERT INTO learning_records(id,team_id,user_id,title,issuer,evidence_url,completed_on,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,?,? WHERE ${actorAllowed()} RETURNING id`,
    crypto.randomUUID(), user.team_id, user.id, ...input, now, now, ...actorBindings(user));
    if (!created) forbidden();
    return created;
  }
  const existing = await first(db, 'SELECT updated_at FROM learning_records WHERE team_id=? AND user_id=? AND id=?',
    user.team_id, user.id, id);
  if (!existing) notFound();
  if (optionalVersion(body.version) !== existing.updated_at) conflict();
  const saved = await first(db, `
    UPDATE learning_records SET title=?,issuer=?,evidence_url=?,completed_on=?,updated_at=?
    WHERE team_id=? AND user_id=? AND id=? AND updated_at=? AND ${actorAllowed()} RETURNING id`,
  ...input, afterVersion(now, existing.updated_at), user.team_id, user.id, id, existing.updated_at, ...actorBindings(user));
  if (!saved) {
    await requireActor(db, user);
    conflict();
  }
  return saved;
}
