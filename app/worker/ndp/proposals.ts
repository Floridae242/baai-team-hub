// NDP proposals.
async function saveProposal(db: Database, user: Actor & { team_open?: number; can_propose?: number }, now: string, id: string | undefined, body: JsonBody & Partial<import('../../shared/types/api.js').SaveProposalBody>): Promise<Row> {
  const requiresProposalGrant = !user.team_open;
  const asAdmin = Boolean(id) && isManager(user);
  if (!asAdmin && requiresProposalGrant && !user.can_propose) forbidden();
  const old = id ? await readItem(db, user, now, 'proposals', id) : null;
  if (old?.archived_at) fail(409, 'ข้อเสนอนี้เก็บถาวรแล้ว กู้คืนก่อนแก้ไข');
  const fields = [
    choice(body.type, ['skill', 'technology'], 'ประเภทข้อเสนอ'),
    textField(body.title, 'ชื่อข้อเสนอ', 150),
    textField(body.problem, 'สิ่งที่ช่วยแก้หรือปรับปรุง'),
    textField(body.team_use, 'วิธีนำมาใช้กับทีม'),
    textField(body.next_action, 'สิ่งที่จะทดลอง', 2000, false),
    safeLink(body.reference_url),
    textField(body.target_customers, 'กลุ่มลูกค้าเป้าหมาย', 1000, false),
    textField(body.sales_note, 'ไอเดียต่อยอดขาย', 2000, false),
  ];
  if (id) {
    const when = afterVersion(now, old!.updated_at);
    const role = asAdmin ? 'manager' : undefined;
    const grant = !asAdmin && requiresProposalGrant;
    const statements = [db.prepare(`UPDATE ndp_proposals
      SET type=?,title=?,problem=?,team_use=?,next_action=?,reference_url=?,target_customers=?,sales_note=?,updated_at=?,updated_by=?
      WHERE team_id=? AND id=? AND updated_at=? AND archived_at IS NULL AND ${actorAllowed(role, grant)}`)
      .bind(...fields, when, user.id, user.team_id, id, optionalVersion(body.version), ...actorBindings(user, role))];
    const names = ['type', 'title', 'problem', 'team_use', 'next_action', 'reference_url', 'target_customers', 'sales_note'];
    const after = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
    statements.push(db.prepare(`INSERT INTO topic_history(id,team_id,topic_kind,topic_id,actor_id,summary,before,after,created_at)
      SELECT ?,?,'ndp',?,?,'แก้เนื้อหาข้อเสนอ',?,?,? WHERE EXISTS (SELECT 1 FROM ndp_proposals WHERE team_id=? AND id=? AND updated_at=? AND updated_by=?)`)
      .bind(crypto.randomUUID(), user.team_id, id, user.id, JSON.stringify(Object.fromEntries(names.map((name) => [name, old![name]]))),
        JSON.stringify(after), when, user.team_id, id, when, user.id));
    if (asAdmin && old!.author_id !== user.id) {
      statements.push(adminEditAudit(db, user, 'ndp.proposal.admin_edit', id, when,
        'ndp_proposals WHERE team_id=? AND id=? AND updated_at=?', user.team_id, id, when));
    }
    const result = await db.transaction(async (tx) => {
      const [written] = await runAll(tx, statements);
      if (written.meta.changes) await notify(tx, user, when, await followers(tx, user, 'ndp', id), { kind: 'ndp', id });
      return written;
    });
    if (result.meta.changes) return { id };
    await requireActor(db, user, role, grant);
    conflict();
  }
  const created = await first(db, `INSERT INTO ndp_proposals
    (id,team_id,author_id,type,title,problem,team_use,next_action,reference_url,target_customers,sales_note,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${actorAllowed(undefined, requiresProposalGrant)} RETURNING id`,
    crypto.randomUUID(), user.team_id, user.id, ...fields, now, now, ...actorBindings(user));
  if (!created) forbidden();
  return created;
}
