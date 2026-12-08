// Anyone proposes a skill the team needs; the lead agrees the period and how much it is needed.
async function saveDemand(db: Database, user: Actor, now: string, id: string | undefined, body: JsonBody & Partial<import('../../shared/types/api.js').SaveDemandBody>): Promise<Row> {
  const lead = isManager(user);
  const old = id ? await first(db, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id) : null;
  if (id && !old) notFound();
  const siteId = textField(body.site_id, 'ไซต์', 100, false);
  if (siteId) {
    const site = await first(db, 'SELECT id,active FROM sites WHERE team_id=? AND id=?', user.team_id, siteId);
    if (!site) notFound();
    if (!site.active && old?.site_id !== site.id) fail(400, 'กรุณาเลือกไซต์ที่เปิดใช้งาน');
  }
  const [starts, ends] = dateRange(body);
  const values: Record<string, string | null> = {
    site_id: siteId,
    title: textField(body.title, 'ชื่อทักษะ', 150),
    description: textField(body.description, 'เหตุผล', 2000, false),
    work_example: textField(body.work_example, 'ตัวอย่างงาน', 2000, false),
    link_url: safeLink(body.link_url),
    priority: choice(body.priority, ['high', 'medium', 'low'], 'ระดับความต้องการ'),
    starts_on: starts,
    ends_on: ends,
    status: choice(body.status ?? old?.status ?? 'open', ['open', 'closed'], 'สถานะหัวข้อ'),
  };
  if (!lead && (values.status !== (old?.status ?? 'open') ||
      (old?.confirmed_at && ['priority', 'starts_on', 'ends_on'].some((key) => values[key] !== old[key])))) {
    fail(403, 'ช่วงและระดับที่ยืนยันแล้ว รวมถึงการปิดหัวข้อ แก้ได้เฉพาะหัวหน้าทีมหรือผู้ดูแล');
  }
  const version = optionalVersion(body.version);
  const names = Object.keys(values);
  if (!old) {
    // One batch, each statement conditional, so a role removed mid-request writes nothing.
    const created = crypto.randomUUID();
    const role = lead ? 'manager' : undefined;
    const exists = 'WHERE EXISTS (SELECT 1 FROM skill_demands WHERE team_id=? AND id=?)';
    const [added] = await db.batch([
      db.prepare(`INSERT INTO skill_demands(id,team_id,created_by,${names.join()},confirmed_by,confirmed_at,created_at,updated_at)
        SELECT ?,?,?,${names.map(() => '?').join()},?,?,?,? WHERE ${actorAllowed(role)}`)
        .bind(created, user.team_id, user.id, ...Object.values(values), lead ? user.id : null, lead ? now : null, now, now,
          ...actorBindings(user, role)),
      db.prepare(`INSERT INTO topic_history(id,team_id,topic_kind,topic_id,actor_id,summary,after,created_at)
        SELECT ?,?,'skill',?,?,?,?,? ${exists}`).bind(crypto.randomUUID(), user.team_id, created, user.id,
        `${lead ? 'เปิด' : 'เสนอ'}หัวข้อทักษะ: ${values.title}`, JSON.stringify(values), now, user.team_id, created),
      db.prepare(`INSERT INTO topic_follows(team_id,topic_kind,topic_id,user_id,following) SELECT ?,'skill',?,?,1 ${exists}`)
        .bind(user.team_id, created, user.id, user.team_id, created),
    ]);
    if (!added.meta.changes) forbidden();
    return { id: created };
  }
  return db.transaction(async (tx) => {
    await requireActor(tx, user, lead ? 'manager' : undefined);
    const current = (await first(tx, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id))!;
    if (current.updated_at !== version) conflict();
    if (current.site_id !== siteId) {
      if (current.status === 'closed') fail(409, 'เปิดหัวข้อก่อนเปลี่ยนไซต์');
      if (await first(tx, 'SELECT 1 FROM skill_assessments WHERE team_id=? AND demand_id=?', user.team_id, id)) conflict();
    }
    const when = afterVersion(now, current.updated_at);
    await tx.prepare(`UPDATE skill_demands SET ${names.map((name) => name + '=?').join()},updated_by=?,updated_at=? WHERE team_id=? AND id=?`)
      .bind(...Object.values(values), user.id, when, user.team_id, id!).run();
    await historyRow(tx, user, when, 'skill', id!, 'แก้หัวข้อทักษะ', Object.fromEntries(names.map((name) => [name, current[name]])), values);
    await auditEvent(tx, user, when, 'skills.demand.edit', id!, { starts_on: starts, ends_on: ends, priority: values.priority, status: values.status });
    await notify(tx, user, when, await followers(tx, user, 'skill', id!), { kind: 'skill', id } as { kind: string; id: string });
    return { id };
  });
}

async function confirmDemand(db: Database, user: Actor, now: string, id: string, body: JsonBody & Partial<import('../../shared/types/api.js').ConfirmDemandBody>): Promise<Row> {
  if (!isManager(user)) forbidden();
  const [starts, ends] = dateRange(body);
  const priority = choice(body.priority, ['high', 'medium', 'low'], 'ระดับความต้องการ');
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'manager');
    const current = await first(tx, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id);
    if (!current) notFound();
    if (current.updated_at !== version) conflict();
    const when = afterVersion(now, current.updated_at);
    await tx.prepare(`UPDATE skill_demands SET starts_on=?,ends_on=?,priority=?,confirmed_by=?,confirmed_at=?,updated_by=?,updated_at=?
      WHERE team_id=? AND id=?`).bind(starts, ends, priority, user.id, when, user.id, when, user.team_id, id).run();
    await historyRow(tx, user, when, 'skill', id, 'ยืนยันช่วงใช้จริง', { starts_on: current.starts_on, ends_on: current.ends_on, priority: current.priority },
      { starts_on: starts, ends_on: ends, priority });
    await notify(tx, user, when, [[current.created_by, 'topic'], ...await followers(tx, user, 'skill', id)], { kind: 'skill', id });
    return { id };
  });
}

// Names that mean the same through tags and aliases, so people reuse one topic.
async function similarDemands(db: Transaction, user: Actor, params: URLSearchParams): Promise<Row> {
  await requireActor(db, user);
  const title = textField(params.get('title'), 'ชื่อทักษะ', 150);
  const vocab = await vocabulary(db, user.team_id);
  const wanted = vocab.term(title);
  const rows = await all(db, 'SELECT id,title,starts_on,ends_on FROM skill_demands WHERE team_id=? ORDER BY title,id', user.team_id);
  return { similar: rows.filter((row) => vocab.term(row.title).key === wanted.key ||
    wanted.variants.some((word: string) => mentions(row.title, word)) || mentions(title, row.title)).slice(0, 5) };
}

async function saveAssessment(db: Transaction, user: Actor, now: string, id: string, body: JsonBody & Partial<import('../../shared/types/api.js').AssessmentBody>): Promise<Row> {
  if (Object.hasOwn(body, 'user_id') && body.user_id !== user.id) forbidden();
  const demand = await first(db, 'SELECT status FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id);
  if (!demand) notFound();
  if (demand.status !== 'open') fail(409, 'หัวข้อนี้ปิดรับการประเมินแล้ว');
  if (!Number.isInteger(body.level) || (body.level as number) < 0 || (body.level as number) > 5) {
    fail(400, 'กรุณาเลือกระดับทักษะ 0–5');
  }
  const evidence = textField(body.evidence, 'ตัวอย่างงาน', 2000, false);
  const evidenceUrl = safeLink(body.evidence_url);
  const updated = await first(db, `
    INSERT INTO skill_assessments(team_id,demand_id,user_id,level,evidence,evidence_url,updated_at)
    SELECT team_id,id,?,?,?,?,? FROM skill_demands
    WHERE team_id=? AND id=? AND status='open' AND ${actorAllowed()}
    ON CONFLICT(team_id,demand_id,user_id) DO UPDATE SET
      level=excluded.level,evidence=excluded.evidence,evidence_url=excluded.evidence_url,updated_at=excluded.updated_at
    RETURNING demand_id AS id`, user.id, body.level, evidence, evidenceUrl, now, user.team_id, id, ...actorBindings(user));
  if (updated) {
    await auditEvent(db, user, now, 'skills.assessment', id, { level: body.level });
    return updated;
  }
  await requireActor(db, user);
  fail(409, 'หัวข้อนี้ปิดรับการประเมินแล้ว');
}
