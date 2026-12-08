// The technical event log: what is written, what an admin may read, and admin notes.
// Only the fields below are ever stored. No bodies, query strings, file names, e-mail addresses or database messages.
const logModules: Record<string, any> = {
  app: 'การเริ่มแอป', database: 'ฐานข้อมูล', api: 'API', signin: 'การลงชื่อเข้าใช้', file: 'ไฟล์', notification: 'การแจ้งเตือน', job: 'งานเบื้องหลัง',
};
const logLevels: Record<string, any> = { info: 'ข้อมูล', warning: 'คำเตือน', error: 'ข้อผิดพลาด' };
const logOutcomes: Record<string, any> = { started: 'เริ่มแล้ว', success: 'สำเร็จ', failed: 'ล้มเหลว', noted: 'บันทึกไว้' };
// code: module, level, outcome, Thai label, where to look next.
const logCodes: Record<string, any> = {
  APP_STARTED: ['app', 'info', 'success', 'แอปเริ่มทำงาน', 'ตรวจรุ่นแอปให้ตรงกับรุ่นที่ตั้งใจปล่อย'],
  DB_CHECK_FAILED: ['database', 'error', 'failed', 'ตรวจฐานข้อมูลไม่ผ่าน', 'ให้ DevSecOps ตรวจการเชื่อมต่อและ migration'],
  MIGRATION_STARTED: ['job', 'info', 'started', 'เริ่ม migration', 'ดูผลในงานรหัสเดียวกัน'],
  MIGRATION_SUCCEEDED: ['job', 'info', 'success', 'migration สำเร็จ', ''],
  MIGRATION_FAILED: ['job', 'error', 'failed', 'migration ล้มเหลว', 'ให้ DevSecOps ดู log ของงาน migration ก่อนเปิดใช้รุ่นใหม่'],
  LOG_CLEANUP_STARTED: ['job', 'info', 'started', 'เริ่มล้างบันทึกเก่า', 'ดูผลในงานรหัสเดียวกัน'],
  LOG_CLEANUP_SUCCEEDED: ['job', 'info', 'success', 'ล้างบันทึกเก่าสำเร็จ', ''],
  LOG_CLEANUP_FAILED: ['job', 'error', 'failed', 'ล้างบันทึกเก่าไม่สำเร็จ', 'ให้ DevSecOps ตรวจฐานข้อมูล'],
  FILE_CLEANUP_SUCCEEDED: ['job', 'info', 'success', 'ลบไฟล์ที่ไม่มีรายการใช้', ''],
  API_ERROR: ['api', 'error', 'failed', 'คำขอล้มเหลวเพราะระบบ', 'ค้นรหัสอ้างอิงนี้ใน log ของเซิร์ฟเวอร์'],
  RATE_LIMITED: ['api', 'warning', 'failed', 'ส่งคำขอถี่เกินกำหนด', 'ดูว่ามีสคริปต์หรือการกดซ้ำผิดปกติหรือไม่'],
  SIGNIN_SUCCEEDED: ['signin', 'info', 'success', 'ลงชื่อเข้าใช้สำเร็จ', ''],
  SIGNIN_FAILED: ['signin', 'warning', 'failed', 'ลงชื่อเข้าใช้ไม่สำเร็จ', 'ตรวจการตั้งค่า Microsoft Entra ถ้าเกิดหลายคน'],
  SIGNIN_DENIED: ['signin', 'warning', 'failed', 'ปฏิเสธการเข้าใช้', 'ตรวจข้อมูลพนักงานและรายชื่อสมาชิก'],
  SIGNIN_UNAVAILABLE: ['signin', 'error', 'failed', 'ตรวจสิทธิ์เข้าใช้ไม่ได้', 'ให้ DevSecOps ตรวจค่า Entra และ SAP Sync Hub'],
  FILE_UPLOADED: ['file', 'info', 'success', 'อัปโหลดไฟล์สำเร็จ', ''],
  FILE_UPLOAD_FAILED: ['file', 'warning', 'failed', 'อัปโหลดไฟล์ไม่สำเร็จ', 'ดูสถานะและเหตุผลในรายละเอียด'],
  NOTIFICATION_CREATED: ['notification', 'info', 'success', 'สร้างการแจ้งเตือน', ''],
  NOTIFICATION_FAILED: ['notification', 'error', 'failed', 'ส่งแจ้งเตือนไม่สำเร็จ', 'ค้นรหัสอ้างอิงนี้ แล้วให้ DevSecOps ตรวจฐานข้อมูล'],
};
// Frequent events nobody is given a reference for: one row per person and reason per minute.
// Anything a person quotes keeps its own row, up to rowsPerMinute for each code.
const collapsedCodes = ['RATE_LIMITED', 'DB_CHECK_FAILED'];
const rowsPerMinute = 60;
const detailLabels: Record<string, any> = {
  status: 'สถานะ HTTP', method: 'วิธีส่ง', route: 'ส่วนของ API', error: 'รหัสข้อผิดพลาด', reason: 'เหตุผล', size: 'ขนาด (ไบต์)', mime: 'ชนิดไฟล์',
  count: 'จำนวน', files: 'ไฟล์ migration', removed: 'ลบแล้ว (แถว)', days: 'อายุเก็บ (วัน)',
};
const detailValues = (details?: object): Record<string, unknown> => Object.fromEntries(Object.entries(details ?? {})
  .filter(([key, value]) => Object.hasOwn(detailLabels, key) && value !== undefined && value !== null)
  .map(([key, value]) => [key, Array.isArray(value) ? value.slice(0, 20).join(', ') : String(value).slice(0, 200)]));
// Identifiers in a path are dropped: the resource name is enough to find the code.
const routeName = (path: any) => path.split('/').slice(0, 3).join('/') + (path.split('/').length > 3 ? '/…' : '');

let logWriteFailures = 0;

// The first of these ids that is a record of this team. Anything else a request carried is dropped.
async function findTarget(db: Transaction, team: string, ids: any) {
  for (const id of ids) {
    if (typeof id !== 'string' || !id || id.length > 100 || id.includes('\0')) continue;
    const found = await first(db, `SELECT kind,title FROM (
        SELECT 'site' AS kind,site_code || ' · ' || name AS title FROM sites WHERE team_id=? AND id=?
        UNION ALL SELECT 'period',s.site_code || ' · รอบ ' || p.starts_on FROM reporting_periods p
          JOIN sites s ON s.team_id=p.team_id AND s.id=p.site_id WHERE p.team_id=? AND p.id=?
        UNION ALL SELECT 'proposal',title FROM ndp_proposals WHERE team_id=? AND id=?
        UNION ALL SELECT 'skill',title FROM skill_demands WHERE team_id=? AND id=?
        UNION ALL SELECT 'knowledge',title FROM knowledge_posts WHERE team_id=? AND id=? AND status='published'
        UNION ALL SELECT 'topic',title FROM community_topics WHERE team_id=? AND id=?) targets`,
    ...Array(6).fill([team, id]).flat());
    if (found) return { id, title: found.title, href: targetHref(found.kind, id) };
  }
  return null;
}

// Never throws: a log that cannot be written must not change what the user gets.
interface LogFields { teamId?: string | null; requestId?: string; userId?: string | null; jobId?: string; targets?: unknown[]; details?: object; level?: string }

async function logEvent(env: Env, code: string, { teamId, requestId, userId, jobId, targets = [], details, level }: LogFields = {}): Promise<void> {
  const [module, standardLevel, outcome] = logCodes[code];
  const at = new Date().toISOString();
  const environment = String(env.BAAI_ENVIRONMENT || 'unspecified').slice(0, 40);
  const kept = detailValues(details);
  const text = Object.keys(kept).length ? JSON.stringify(kept) : null;
  env.logOutput?.(JSON.stringify({ time: at, environment, version: BUILD_ID, module, level: level ?? standardLevel, code, outcome,
    request_id: requestId, job_id: jobId, ...kept }));
  if (!env.DB) return;
  try {
    const team = teamId ?? (await first(env.DB, 'SELECT id FROM teams WHERE slug=?', env.TEAM_SLUG || 'baai'))?.id ?? null;
    const since = new Date(Date.parse(at) - 60000).toISOString();
    const repeat = collapsedCodes.includes(code) ?
      await first(env.DB, `SELECT max(id) AS id FROM system_events WHERE code=? AND at>=? AND COALESCE(user_id,'')=?
        AND COALESCE(details,'')=?`, code, since, userId ?? '', text ?? '') :
      await first(env.DB, `SELECT CASE WHEN count(*)>=${rowsPerMinute} THEN max(id) END AS id FROM system_events WHERE code=? AND at>=?`, code, since);
    if (repeat?.id) {
      await env.DB.prepare('UPDATE system_events SET repeats=repeats+1,last_at=?,seq=DEFAULT WHERE id=?').bind(at, repeat.id).run();
      return;
    }
    const target = team ? await findTarget(env.DB, team, targets) : null;
    await env.DB.prepare(`INSERT INTO system_events(at,last_at,team_id,environment,version,module,level,code,outcome,request_id,job_id,user_id,target_id,details)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(at, at, team, environment, BUILD_ID, module, level ?? standardLevel, code, outcome, requestId ?? null, jobId ?? null, userId ?? null,
        target?.id ?? null, text).run();
  } catch (error) {
    logWriteFailures += 1;
    env.logOutput?.(JSON.stringify({ time: at, code: 'LOG_WRITE_FAILED', error: (error as { code?: string; name: string }).code || (error as Error).name, request_id: requestId }));
  }
}

// Server-wide events show their code and time to the team admin; their details only to accounts DevSecOps lists.
const infraViewer = (env: Env, subject: any) => String(env.BAAI_LOG_VIEWER_SUBJECTS || '').split(',').map((item: any) => item.trim()).filter(Boolean).includes(subject);
const serverModules = ['app', 'database', 'job'];

function eventView(row: Row, names: any, detailed: any) {
  const [, , , label, next] = logCodes[row.code] ?? [null, null, null, row.code, ''];
  const server = serverModules.includes(row.module);
  const open = !server || detailed;
  let details = {};
  try {
    details = open && row.details ? detailValues(JSON.parse(row.details)) : {};
  } catch {
    details = {};
  }
  return {
    id: row.id, seq: row.seq, at: row.at, last_at: row.last_at, repeats: row.repeats, code: row.code, label, next,
    module: row.module, module_name: logModules[row.module] ?? row.module, level: row.level, level_name: logLevels[row.level],
    outcome: row.outcome, outcome_name: logOutcomes[row.outcome], request_id: row.request_id, job_id: row.job_id, started_at: row.started_at,
    user_name: row.user_id ? names.get(row.user_id) ?? null : null, environment: row.environment, version: row.version,
    restricted: !open, details: Object.entries(details).filter(([key]) => Object.hasOwn(detailLabels, key))
      .map(([key, value]) => ({ label: detailLabels[key], value })),
  };
}

// This team's events and the server's own (no team). Another team's rows are never selected.
const ownEvents = '(e.team_id=? OR e.team_id IS NULL)';
const noteCount = '(SELECT count(*) FROM admin_notes n WHERE n.event_id=e.id AND n.team_id=?) AS notes';
const eventPage = 50;

async function readNames(db: Transaction, team: string) {
  return new Map((await all(db, 'SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=?', team))
    .map((row: Row) => [row.id, row.display_name]));
}

const positive = (value: unknown, label: any) => {
  if (value === null || value === '') return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 0) fail(400, label + 'ไม่ถูกต้อง');
  return number;
};

async function listEvents(db: Transaction, user: Actor, params: any, env: Env) {
  const module = params.get('module') ? choice(params.get('module'), Object.keys(logModules), 'โมดูล') : null;
  const level = params.get('level') ? choice(params.get('level'), Object.keys(logLevels), 'ระดับ') : null;
  const outcome = params.get('outcome') ? choice(params.get('outcome'), Object.keys(logOutcomes), 'ผลลัพธ์') : null;
  const q = textField(params.get('q'), 'รหัสอ้างอิง', 80, false);
  const from = params.get('from') ? bangkokDayStart(calendarDate(params.get('from'), 'วันเริ่ม')) : null;
  const to = params.get('to') ? bangkokDayEnd(calendarDate(params.get('to'), 'วันสิ้นสุด')) : null;
  const hour = params.get('recent') === '1' ? new Date(Date.now() - 3600000).toISOString() : null;
  const before = positive(params.get('before'), 'ตำแหน่งหน้า');
  const after = positive(params.get('after'), 'ตำแหน่งล่าสุด');
  const where: any[] = [
    module && ['e.module=?', module], level && ['e.level=?', level], outcome && ['e.outcome=?', outcome],
    from && ['e.last_at>=?', from], to && ['e.at<?', to], hour && ['e.last_at>=?', hour],
    q && ['(e.request_id=? OR e.job_id=? OR e.code=?)', q, q, q.toUpperCase()],
    before !== null && ['e.id<?', before], after !== null && ['e.seq>?', after],
  ].filter(Boolean);
  // Read before the rows: what is written in between is then after the cursor and comes with the next look.
  const latest = await first(db, `SELECT max(e.seq) AS seq FROM system_events e WHERE ${ownEvents}`, user.team_id);
  const rows = await all(db, `SELECT e.*,${noteCount} FROM system_events e WHERE ${ownEvents}${where.map(([clause]) => ' AND ' + clause).join('')}
    ORDER BY ${after !== null ? 'e.seq' : 'e.id DESC'} LIMIT ${eventPage + 1}`, user.team_id, user.team_id, ...where.flatMap(([, ...values]) => values));
  const shown = rows.slice(0, eventPage);
  const names = await readNames(db, user.team_id);
  const detailed = infraViewer(env, user.subject);
  return {
    items: shown.map((row: Row) => ({ ...eventView(row, names, detailed), notes: row.notes })),
    has_more: rows.length > eventPage,
    // A full live batch continues from its own last row, so nothing is skipped.
    latest_seq: after !== null && rows.length > eventPage ? shown.at(-1)!.seq : latest?.seq ?? 0,
    loaded_at: new Date().toISOString(),
  };
}

async function eventSummary(db: Transaction, user: Actor, env: Env) {
  const hour = new Date(Date.now() - 3600000).toISOString();
  const errors = await first(db, `SELECT COALESCE(sum(e.repeats),0) AS total FROM system_events e WHERE ${ownEvents} AND e.level='error' AND e.last_at>=?`, user.team_id, hour);
  const jobs = await all(db, `SELECT e.* FROM system_events e WHERE ${ownEvents} AND e.module='job' ORDER BY e.id DESC LIMIT 40`, user.team_id);
  const names = await readNames(db, user.team_id);
  const detailed = infraViewer(env, user.subject);
  // One line per job: its newest state.
  const latest = [...new Map([...jobs].reverse().map((row: Row) => [row.job_id ?? row.id, row])).values()].reverse().slice(0, 5);
  const destination = String(env.BAAI_LOG_DESTINATION || '').slice(0, 120);
  const days = Number(env.BAAI_LOG_RETENTION_DAYS || 30);
  return {
    errors_hour: errors!.total,
    jobs: latest.map((row: Row) => ({ ...eventView(row, names, detailed), started_at: row.started_at, finished_at: row.outcome === 'started' ? null : row.at })),
    sources: [
      { label: 'บันทึกในฐานข้อมูลของ Hub', state: logWriteFailures ? 'attention' : 'ok',
        detail: logWriteFailures ? `เขียนไม่สำเร็จ ${logWriteFailures} ครั้งตั้งแต่เริ่มแอป เหตุการณ์ช่วงนั้นอาจไม่ครบ` : 'อ่านได้ ยังไม่พบการเขียนล้มเหลวตั้งแต่เริ่มแอป' },
      { label: 'ระบบเก็บ Log ของบริษัท', state: destination ? 'unchecked' : 'attention',
        detail: destination ? `DevSecOps ระบุปลายทาง: ${destination} แอปส่งออกทาง stdout หน้านี้ตรวจว่าไปถึงจริงไม่ได้` : 'ยังไม่เชื่อมต่อ (ยังไม่ได้ตั้ง BAAI_LOG_DESTINATION)' },
      { label: 'รายละเอียดเหตุการณ์ของเซิร์ฟเวอร์', state: detailed ? 'ok' : 'unchecked',
        detail: detailed ? 'บัญชีนี้ได้รับสิทธิ์ดูรายละเอียด' : 'บัญชีนี้เห็นเฉพาะรหัส ระดับ ผล และเวลา รายละเอียดจำกัดตาม BAAI_LOG_VIEWER_SUBJECTS' },
    ],
    retention_days: Number.isInteger(days) && days >= 1 && days <= 3650 ? days : 30,
    modules: Object.entries(logModules).map(([value, label]) => ({ value, label })),
    levels: Object.entries(logLevels).map(([value, label]) => ({ value, label })),
    outcomes: Object.entries(logOutcomes).map(([value, label]) => ({ value, label })),
    loaded_at: new Date().toISOString(),
  };
}

async function readNotes(db: Transaction, user: Actor, clause: any, ...args: unknown[]) {
  const names = await readNames(db, user.team_id);
  const notes = await all(db, `SELECT n.* FROM admin_notes n WHERE n.team_id=?${clause} ORDER BY n.created_at DESC,n.id LIMIT 100`, user.team_id, ...args);
  const revisions = await all(db, `SELECT r.* FROM admin_note_revisions r JOIN admin_notes n ON n.id=r.note_id WHERE n.team_id=? ORDER BY r.id DESC LIMIT 500`, user.team_id);
  return notes.map((note: any) => ({
    id: note.id, body: note.body, event_id: note.event_id, reference: note.reference, author_name: names.get(note.author_id) ?? '-',
    created_at: note.created_at, updated_at: note.updated_at,
    revisions: revisions.filter((item: any) => item.note_id === note.id)
      .map((item: any) => ({ body: item.body, edited_at: item.edited_at, editor_name: names.get(item.edited_by) ?? '-' })),
  }));
}

async function readEvent(db: Transaction, user: Actor, params: any, env: Env) {
  const id = positive(params.get('id'), 'เหตุการณ์') ?? notFound();
  const row = await first(db, `SELECT e.* FROM system_events e WHERE ${ownEvents} AND e.id=?`, user.team_id, id);
  if (!row) notFound();
  const names = await readNames(db, user.team_id);
  const detailed = infraViewer(env, user.subject);
  const key = row.request_id ?? row.job_id;
  const related = key ? await all(db, `SELECT e.* FROM system_events e WHERE ${ownEvents} AND (e.request_id=? OR e.job_id=?) AND e.id<>? ORDER BY e.id LIMIT 20`,
    user.team_id, key, key, id) : [];
  const target = await findTarget(db, user.team_id, [row.target_id]);
  return { event: { ...eventView(row, names, detailed), target }, related: related.map((item: any) => eventView(item, names, detailed)),
    notes: await readNotes(db, user, ' AND (n.event_id=? OR n.reference=?)', id, key ?? '') };
}

async function listNotes(db: Transaction, user: Actor) {
  return { items: await readNotes(db, user, '') };
}

// A new note, or an edit that keeps the earlier text.
async function saveNote(db: Database, user: Actor, now: string, body: JsonBody) {
  const text = textField(body.body, 'บันทึก', 2000);
  const id = textField(body.id, 'บันทึก', 100, false);
  const reference = textField(body.reference, 'รหัสอ้างอิง', 80, false);
  if (reference && !/^[A-Za-z0-9_.:-]+$/.test(reference)) fail(400, 'รหัสอ้างอิงใช้ได้เฉพาะตัวอักษรอังกฤษ ตัวเลข และ _ . : -');
  const eventId = body.event_id === undefined || body.event_id === '' || body.event_id === null ? null : positive(String(body.event_id), 'เหตุการณ์');
  return db.transaction(async (tx: Transaction) => {
    await requireActor(tx, user, 'admin');
    if (id) {
      const old = await first(tx, 'SELECT body,updated_at FROM admin_notes WHERE team_id=? AND id=?', user.team_id, id);
      if (!old) notFound();
      if (body.version !== old.updated_at) conflict();
      if (old.body === text) return { id };
      await tx.prepare('INSERT INTO admin_note_revisions(note_id,body,edited_by,edited_at) VALUES (?,?,?,?)').bind(id, old.body, user.id, now).run();
      await tx.prepare('UPDATE admin_notes SET body=?,updated_at=? WHERE team_id=? AND id=?').bind(text, now, user.team_id, id).run();
      return { id };
    }
    if (eventId !== null && !await first(tx, `SELECT 1 FROM system_events e WHERE ${ownEvents} AND e.id=?`, user.team_id, eventId)) notFound();
    const created = crypto.randomUUID();
    await tx.prepare('INSERT INTO admin_notes(id,team_id,author_id,event_id,reference,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)')
      .bind(created, user.team_id, user.id, eventId, reference, text, now, now).run();
    return { id: created };
  });
}
