// Consultation requests and assignments. Only the two people involved can read one.
// `where` ends after the team filter; `key` is the column that holds the source's id.
const sourceQueries: Record<string, { key: string; select: string; where: string }> = {
  ctc: { key: 'p.id', select: `s.site_code || ' · ' || s.name AS title, concat_ws(' ', s.name, u.summary, u.impact, u.next_action) AS text,
    p.site_id AS parent`, where: `FROM reporting_periods p JOIN sites s ON s.team_id=p.team_id AND s.id=p.site_id
    LEFT JOIN site_updates u ON u.team_id=p.team_id AND u.period_id=p.id WHERE p.team_id=?` },
  ndp: { key: 'id', select: `title, concat_ws(' ', title, problem, team_use) AS text, NULL AS parent`, where: 'FROM ndp_proposals WHERE team_id=?' },
  community: { key: 'id', select: `title, concat_ws(' ', title, body) AS text, NULL AS parent`,
    where: 'FROM community_topics WHERE team_id=? AND hidden_at IS NULL' },
  skill: { key: 'id', select: `title, concat_ws(' ', title, description) AS text, NULL AS parent, starts_on, ends_on`,
    where: 'FROM skill_demands WHERE team_id=?' },
};

async function helpSource(db: Transaction, user: Actor, kind: string, id: unknown): Promise<Row> {
  if (!Object.hasOwn(sourceQueries, kind)) fail(400, 'ไม่รู้จักรายการต้นทาง');
  const { select, where, key } = sourceQueries[kind]!;
  const row = await first(db, `SELECT ${select} ${where} AND ${key}=?`, user.team_id, textField(id, 'รายการต้นทาง', 100));
  if (!row) notFound();
  return { kind, id, ...row };
}

async function helpSources(db: Transaction, user: Actor, rows: Row[]): Promise<Map<string, Row>> {
  const wanted = new Map<string, Set<string>>();
  for (const { source_kind: kind, source_id: id } of rows) {
    if (!kind) continue;
    if (!wanted.has(kind)) wanted.set(kind, new Set());
    wanted.get(kind)!.add(id);
  }
  const found = new Map<string, Row>();
  await Promise.all([...wanted].map(async ([kind, ids]) => {
    const { select, where, key } = sourceQueries[kind]!;
    const matches = await all(db, `SELECT ${key} AS id,${select} ${where} AND ${key} IN (SELECT value FROM json_array_elements_text(?::json))`,
      user.team_id, JSON.stringify([...ids]));
    for (const { id, title, parent } of matches) found.set(kind + ':' + id, { kind, id, title, parent });
  }));
  return found;
}

async function listRequests(db: Transaction, user: Actor): Promise<Row[]> {
  const mine = 'r.team_id=? AND (r.requester_id=? OR r.recipient_id=?)';
  const bindings = [user.team_id, user.id, user.id];
  const [rows, events] = await Promise.all([
    all(db, `SELECT r.id,r.kind,r.requester_id,r.recipient_id,r.source_kind,r.source_id,r.title,r.problem,r.tried,r.skills,
        r.effort,r.work_mode,r.place,r.project,r.confirmed_at,r.due_on,r.status,r.created_at,r.updated_at,a.display_name AS requester_name,b.display_name AS recipient_name
      FROM help_requests r JOIN users a ON a.id=r.requester_id JOIN users b ON b.id=r.recipient_id
      WHERE ${mine} ORDER BY r.updated_at DESC,r.id LIMIT 200`, ...bindings),
    all(db, `SELECT e.request_id,e.status,e.note,e.created_at,u.display_name AS actor_name FROM help_request_events e
      JOIN help_requests r ON r.team_id=e.team_id AND r.id=e.request_id JOIN users u ON u.id=e.actor_id
      WHERE ${mine} ORDER BY e.created_at,e.id`, ...bindings),
  ]);
  const sources = await helpSources(db, user, rows);
  const history = new Map<string, Row[]>();
  for (const event of events) {
    if (!history.has(event.request_id)) history.set(event.request_id, []);
    history.get(event.request_id)!.push(event);
  }
  return rows.map((row) => ({
    ...row,
    source: sources.get(row.source_kind + ':' + row.source_id) ?? null,
    events: history.get(row.id) ?? [],
  }));
}

const helpEvent = (db: Transaction, user: Actor, requestId: string, status: string, note: string | null, now: string): BoundStatement => db.prepare(`INSERT INTO help_request_events(id,team_id,request_id,actor_id,status,note,created_at)
  SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM help_requests WHERE team_id=? AND id=? AND status=? AND updated_at=?)`)
  .bind(crypto.randomUUID(), user.team_id, requestId, user.id, status, note, now, user.team_id, requestId, status, now);

const helpEfforts = ['quick', 'hours', 'day', 'days'];
const helpModes = ['remote', 'onsite', 'either'];

async function createRequest(db: Database, user: Actor, now: string, body: JsonBody & Partial<import('../../shared/types/api.js').HelpRequestBody>): Promise<Row> {
  const kind = choice(body.kind, ['consult', 'assign'], 'ประเภทคำขอ');
  if (kind === 'assign' && user.role !== 'lead') forbidden();
  const key = textField(body.request_key, 'รหัสคำขอ', 64);
  const recipient = textField(body.recipient_id, 'ผู้รับ', 100);
  const title = textField(body.title, 'หัวข้อ', 150);
  const problem = textField(body.problem, kind === 'assign' ? 'เป้าหมายของงาน' : 'ปัญหา', 2000);
  const tried = textField(body.tried, 'สิ่งที่ลองแล้ว', 2000, false);
  const skills = textField(body.skills, 'ทักษะที่ต้องการ', 300, false);
  const effort = body.effort ? choice(body.effort, helpEfforts, 'แรงที่ใช้') : null;
  const mode = body.work_mode ? choice(body.work_mode, helpModes, 'รูปแบบงาน') : null;
  const place = textField(body.place, 'สถานที่', 100, false);
  const project = textField(body.project, 'โปรเจกต์หรือลูกค้า', 100, false);
  const due = body.due_on ? calendarDate(body.due_on, kind === 'assign' ? 'วันกำหนดส่ง' : 'วันที่อยากได้คำตอบ') : null;
  if (kind === 'assign' && !due) fail(400, 'ระบุวันกำหนดส่งของงานที่มอบหมาย');
  const source = body.source_kind ? await helpSource(db, user, body.source_kind as string, body.source_id) : null;
  if (recipient === user.id) fail(400, 'เลือกผู้รับที่ไม่ใช่ตัวคุณเอง');
  return db.transaction(async (tx) => {
    await requireActor(tx, user, kind === 'assign' ? 'lead' : undefined);
    // Sending the same form again returns the request already made.
    const old = await first(tx, 'SELECT id FROM help_requests WHERE team_id=? AND requester_id=? AND request_key=?', user.team_id, user.id, key);
    if (old) return old;
    if (!await first(tx, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', user.team_id, recipient)) {
      fail(400, 'ผู้รับต้องเป็นสมาชิกที่ใช้งานอยู่ในทีม');
    }
    const id = crypto.randomUUID();
    await tx.prepare(`INSERT INTO help_requests(id,team_id,request_key,kind,requester_id,recipient_id,source_kind,source_id,
      title,problem,tried,skills,effort,work_mode,place,project,due_on,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'waiting',?,?)
      ON CONFLICT(team_id,requester_id,request_key) DO NOTHING`)
      .bind(id, user.team_id, key, kind, user.id, recipient, source?.kind ?? null, source?.id ?? null,
        title, problem, tried, skills, effort, mode, place, project, due, now, now).run();
    await helpEvent(tx, user, id, 'waiting', null, now).run();
    await notify(tx, user, now, [[recipient, 'help']], { kind: 'help', id });
    return { id };
  });
}

// Each step names who may take it and which states it may leave.
const helpMoves: Record<string, { by: 'recipient' | 'requester'; from: string[]; to: string; needsNote?: boolean }> = {
  accept: { by: 'recipient', from: ['waiting', 'info'], to: 'active' },
  decline: { by: 'recipient', from: ['waiting', 'info'], to: 'declined' },
  ask: { by: 'recipient', from: ['waiting'], to: 'info', needsNote: true },
  reply: { by: 'requester', from: ['info'], to: 'waiting', needsNote: true },
  finish: { by: 'recipient', from: ['active'], to: 'done' },
  cancel: { by: 'requester', from: ['waiting', 'info', 'active'], to: 'cancelled' },
  // The requester says the help was done as agreed. The status stays done; only a consult can be confirmed.
  confirm: { by: 'requester', from: ['done'], to: 'done' },
};

async function moveRequest(db: Database, user: Actor, now: string, id: string, body: JsonBody & Partial<import('../../shared/types/api.js').HelpMoveBody>): Promise<{ id: string }> {
  const step = helpMoves[choice(body.move, Object.keys(helpMoves), 'การดำเนินการ')]!;
  const note = textField(body.note, 'ข้อความ', 1000, Boolean(step.needsNote));
  const version = textField(body.version, 'รุ่นข้อมูล', 40);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const row = await first(tx, 'SELECT requester_id,recipient_id,status,updated_at,kind,title,confirmed_at FROM help_requests WHERE team_id=? AND id=?', user.team_id, id);
    if (!row || ![row.requester_id, row.recipient_id].includes(user.id)) notFound();
    if (row[step.by + '_id'] !== user.id) forbidden();
    if (row.updated_at !== version || !step.from.includes(row.status)) conflict();
    const confirming = body.move === 'confirm';
    if (confirming && (row.kind !== 'consult' || row.confirmed_at)) conflict();
    const when = afterVersion(now, row.updated_at);
    await tx.prepare('UPDATE help_requests SET status=?,updated_at=? WHERE team_id=? AND id=?').bind(step.to, when, user.team_id, id).run();
    if (confirming) await tx.prepare('UPDATE help_requests SET confirmed_at=? WHERE team_id=? AND id=? AND confirmed_at IS NULL').bind(when, user.team_id, id).run();
    await helpEvent(tx, user, id, step.to, confirming ? (note ?? 'ยืนยันว่าเสร็จตามที่ตกลง') : note, when).run();
    await notify(tx, user, when, [[step.by === 'recipient' ? row.requester_id : row.recipient_id, 'help']], { kind: 'help', id });
    if (confirming) {
      await grantAchievement(tx, user, when, { recipient: row.recipient_id, rule: 'help_confirmed', key: id, kind: 'help_request', id,
        by: user.id, reason: `คำขอความช่วยเหลือ “${row.title}” เสร็จตามที่ตกลง` });
    }
    return { id };
  });
}

async function saveAvailability(db: Transaction, user: Actor, now: string, body: JsonBody & Partial<import('../../shared/types/api.js').AvailabilityBody>): Promise<{ ok: true }> {
  const status = body.status ? choice(body.status, ['available', 'limited', 'busy'], 'ความพร้อม') : null;
  const until = body.until_on ? calendarDate(body.until_on, 'ใช้ถึงวันที่') : null;
  const topics = textField(body.topics, 'เรื่องที่ช่วยได้', 300, false);
  const note = textField(body.note, 'หมายเหตุ', 300, false);
  await requireActor(db, user);
  await db.prepare(`INSERT INTO help_availability(team_id,user_id,status,until_on,topics,note,updated_at)
    SELECT ?,?,?,?,?,?,? WHERE ${actorAllowed()}
    ON CONFLICT(team_id,user_id) DO UPDATE SET status=excluded.status,until_on=excluded.until_on,
      topics=excluded.topics,note=excluded.note,updated_at=excluded.updated_at`)
    .bind(user.team_id, user.id, status, until, topics, note, now, ...actorBindings(user)).run();
  return { ok: true };
}
