// Admin Center: the one permission gate, the audit log, CSV export and system status.
// What each capability needs, within the team this site serves.
const adminCapabilities: Record<string, any> = {
  read: managerRoles, edit: managerRoles, archive: managerRoles,
  members: ['admin'], export: ['admin'], audit: ['admin'], system: ['admin'], configure: ['admin'], logs: ['admin'],
};

function requireCapability(user: Actor, capability: any) {
  if (!adminCapabilities[capability]?.includes(user.role)) forbidden();
}

// Every audit action belongs to a module, so none can drop out of the log's filters.
const auditActions: Record<string, any> = {
  member_enrolled: ['members', 'เพิ่มสมาชิก'], member_permissions_changed: ['members', 'เปลี่ยนสิทธิ์สมาชิก'], admin_bootstrapped: ['members', 'ตั้งผู้ดูแลคนแรก'],
  'member.work.transfer': ['members', 'ย้ายงานที่รับผิดชอบ'],
  'ctc.site.create': ['ctc', 'เพิ่มไซต์'], 'ctc.site.edit': ['ctc', 'แก้ข้อมูลไซต์'], 'ctc.site.archive': ['ctc', 'เก็บไซต์ถาวร'], 'ctc.site.restore': ['ctc', 'กู้คืนไซต์'],
  'ctc.assignment': ['ctc', 'เปลี่ยนผู้รับผิดชอบไซต์'], 'ctc.period.create': ['ctc', 'เพิ่มรอบรายงาน'], 'ctc.period.edit': ['ctc', 'แก้รอบรายงาน'],
  'ctc.deadlines.shift': ['ctc', 'เลื่อนกำหนดส่ง'], 'ctc.report.admin_edit': ['ctc', 'ผู้ดูแลแก้รายงาน'], 'ctc.followup.change': ['ctc', 'เปลี่ยนวันติดตาม'],
  'ndp.proposal.admin_edit': ['ndp', 'ผู้ดูแลแก้ข้อเสนอ'], 'ndp.owner': ['ndp', 'เปลี่ยนผู้รับผิดชอบข้อเสนอ'], 'ndp.archive': ['ndp', 'เก็บข้อเสนอถาวร'], 'ndp.restore': ['ndp', 'กู้คืนข้อเสนอ'],
  'skills.demand.edit': ['skills', 'แก้หัวข้อทักษะ'], 'skills.assessment': ['skills', 'ประเมินตนเอง'], 'skills.archive': ['skills', 'เก็บหัวข้อทักษะถาวร'], 'skills.restore': ['skills', 'กู้คืนหัวข้อทักษะ'],
  'knowledge.draft': ['knowledge', 'บันทึกฉบับร่าง'], 'knowledge.edit': ['knowledge', 'แก้โพสต์'], 'knowledge.publish': ['knowledge', 'เผยแพร่โพสต์'],
  'knowledge.archive': ['knowledge', 'จัดเก็บโพสต์'], 'knowledge.restore': ['knowledge', 'กู้คืนโพสต์'], 'knowledge.classify': ['knowledge', 'จัดหมวดโพสต์'],
  'knowledge.tags.merge': ['knowledge', 'รวมแท็ก'], 'knowledge.comment.add': ['knowledge', 'แสดงความคิดเห็น'], 'knowledge.comment.edit': ['knowledge', 'แก้ความคิดเห็น'],
  'knowledge.comment.delete': ['knowledge', 'ลบความคิดเห็น'],
  'community.status': ['community', 'เปิดหรือปิดรับคำตอบ'], 'community.pin': ['community', 'ปักหมุด'], 'community.hide': ['community', 'ซ่อนหรือแสดงหัวข้อ'],
  'community.reply.hide': ['community', 'ซ่อนหรือแสดงคำตอบ'], 'portfolio.restrict': ['portfolio', 'จำกัดผู้ชมพอร์ต'],
  'team.setting': ['settings', 'ตั้งค่าทีม'], 'export.csv': ['export', 'ส่งออก CSV'],
  'trash.delete': ['trash', 'ย้ายลงถังขยะ'], 'trash.restore': ['trash', 'กู้คืนจากถังขยะ'],
};
const auditModules: Record<string, any> = { members: 'สมาชิกและสิทธิ์', ctc: 'CTC', ndp: 'NDP', skills: 'ทักษะ', knowledge: 'คลังความรู้', community: 'ชุมชน', portfolio: 'พอร์ต', settings: 'ตั้งค่า', export: 'ส่งออก', trash: 'ถังขยะ' };
const auditPageSize = 50;

// Only these details are ever shown. Self-assessment levels and anything unknown stay hidden.
const shownDetails: Record<string, any> = {
  role: 'บทบาท', active: 'ใช้งาน', can_propose: 'สิทธิ์ส่งข้อเสนอ', owners: 'ผู้รับผิดชอบ', owner: 'ผู้รับผิดชอบ', work: 'งานที่ถือ', transferred: 'งานที่ย้าย', to: 'ย้ายไป', from: 'จาก',
  status: 'สถานะ', archived: 'เก็บถาวร', audience: 'ผู้ชม', customer_name: 'ลูกค้า', customer_code: 'รหัสลูกค้า', tags: 'แท็ก', source: 'ที่มา', pinned_at: 'ปักหมุด', hidden_at: 'ซ่อน',
  starts_on: 'เริ่ม', ends_on: 'สิ้นสุด', due_at: 'กำหนดส่ง', waived: 'ยกเว้น', priority: 'ความต้องการ', scope: 'ขอบเขต', days: 'จำนวนวัน', site_code: 'รหัสไซต์', name: 'ชื่อ',
  cadence: 'ความถี่', assigned: 'มอบหมาย', count: 'จำนวนรายการ', section: 'รายการ', type: 'ประเภท', effects: 'ผลที่เกิด', columns: 'คอลัมน์', filter: 'ตัวกรอง',
};
const shownWords: Record<string, any> = {
  role: { member: 'สมาชิก', lead: 'หัวหน้าทีม', admin: 'ผู้ดูแล' },
  status: { open: 'เปิด', closed: 'ปิด', published: 'เผยแพร่', archived: 'จัดเก็บ' },
  cadence: { weekly: 'รายสัปดาห์', biweekly: 'ทุก 2 สัปดาห์', monthly: 'รายเดือน', custom: 'กำหนดเอง' },
  audience: { team: 'ทั้งทีม', lead: 'เจ้าของและหัวหน้าทีม' },
};
const yesNo = ['active', 'can_propose', 'archived', 'pinned_at', 'hidden_at', 'waived', 'assigned'];
// Where a record of each kind opens.
const targetPaths: Record<string, any> = { site: '#ctc?site=', period: '#ctc?id=', proposal: '#ndp?id=', skill: '#skills?id=', knowledge: '#knowledge?id=', topic: '#community?id=' };
const targetHref = (kind: string, id: string) => (targetPaths[kind] ? targetPaths[kind] + encodeURIComponent(id) : null);

const localTime = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ?
  bangkokMinute(value) : value);
const shownValue = (key: string, item: any) => {
  if (key === 'due_at') return Array.isArray(item) ? item.map(localTime).join(', ') || '-' : localTime(item) ?? '-';
  if (yesNo.includes(key)) return item ? 'ใช่' : 'ไม่';
  if (Array.isArray(item)) return item.join(', ') || '-';
  return shownWords[key]?.[item] ?? item ?? '-';
};
const shownValues = (value: unknown) => Object.entries(value ?? {}).filter(([key, item]) => Object.hasOwn(shownDetails, key) && item !== undefined)
  .map(([key, item]) => `${shownDetails[key]}: ${shownValue(key, item)}`).join(' · ');

function auditView(row: Row) {
  let details: Record<string, any> = {};
  try {
    details = row.details ? JSON.parse(row.details) : {};
  } catch {
    details = {};
  }
  const [module, label] = auditActions[row.action] ?? ['settings', row.action];
  const restricted = row.action === 'skills.assessment';
  const plain = !details.before && !details.after;
  const id = encodeURIComponent(row.target_id);
  const href = module === 'trash' ? '#trash?scope=team' : row.action === 'team.setting' ? '#admin?view=team' :
    row.target_kind === 'member' ? '#profile?member=' + id : targetHref(row.target_kind, row.target_id);
  return {
    href, id: row.id, at: row.created_at, actor: row.actor_name, module, module_name: auditModules[module], action: label,
    target: details.title ?? row.target_name ?? row.target_id, as_admin: details.as_admin === true || row.action.endsWith('admin_edit'),
    reason: details.reason ?? null,
    before: restricted ? 'ไม่แสดง (ผลประเมินเป็นข้อมูลจำกัด)' : typeof details.before === 'string' ? 'ค่าก่อนหน้า' : shownValues(details.before),
    after: restricted ? 'ไม่แสดง (ผลประเมินเป็นข้อมูลจำกัด)' : typeof details.after === 'string' ? 'บันทึกค่าใหม่' : shownValues(plain ? details : details.after),
  };
}

// Names come from items the whole team can see. Drafts and requests keep their identifiers.
const auditQuery = `SELECT e.id,e.action,e.target_id,e.details,e.created_at,u.display_name AS actor_name,
    COALESCE(m.display_name,s.site_code || ' · ' || s.name,n.title,d.title,k.title) AS target_name,
    CASE
      WHEN m.id IS NOT NULL THEN 'member'
      WHEN EXISTS (SELECT 1 FROM sites v WHERE v.team_id=e.team_id AND v.id=e.target_id) THEN 'site'
      WHEN EXISTS (SELECT 1 FROM reporting_periods v WHERE v.team_id=e.team_id AND v.id=e.target_id) THEN 'period'
      WHEN EXISTS (SELECT 1 FROM ndp_proposals v WHERE v.team_id=e.team_id AND v.id=e.target_id) THEN 'proposal'
      WHEN EXISTS (SELECT 1 FROM skill_demands v WHERE v.team_id=e.team_id AND v.id=e.target_id) THEN 'skill'
      WHEN EXISTS (SELECT 1 FROM knowledge_posts v WHERE v.team_id=e.team_id AND v.id=e.target_id AND v.status='published') THEN 'knowledge'
      WHEN EXISTS (SELECT 1 FROM community_topics v WHERE v.team_id=e.team_id AND v.id=e.target_id) THEN 'topic'
    END AS target_kind
  FROM audit_events e JOIN users u ON u.id=e.actor_id
  LEFT JOIN (SELECT x.team_id,y.id,y.display_name FROM memberships x JOIN users y ON y.id=x.user_id) m ON m.team_id=e.team_id AND m.id=e.target_id
  LEFT JOIN sites_all s ON s.team_id=e.team_id AND s.id=e.target_id
  LEFT JOIN ndp_proposals_all n ON n.team_id=e.team_id AND n.id=e.target_id
  LEFT JOIN skill_demands_all d ON d.team_id=e.team_id AND d.id=e.target_id
  LEFT JOIN knowledge_posts_all k ON k.team_id=e.team_id AND k.id=e.target_id AND k.status<>'draft'
  WHERE e.team_id=?`;

async function adminAudit(db: Transaction, user: Actor, params: any) {
  const actor = textField(params.get('person'), 'คน', 100, false);
  const module = textField(params.get('module'), 'โมดูล', 40, false);
  const target = textField(params.get('target'), 'รายการ', 100, false);
  const from = params.get('from') ? calendarDate(params.get('from'), 'วันเริ่ม') : null;
  const to = params.get('to') ? calendarDate(params.get('to'), 'วันสิ้นสุด') : null;
  const page = Number(params.get('page') || 1);
  if (!Number.isInteger(page) || page < 1 || page > 1000) fail(400, 'เลขหน้าไม่ถูกต้อง');
  if (module && !Object.hasOwn(auditModules, module)) fail(400, 'ไม่รู้จักโมดูล');
  const actions = module ? Object.keys(auditActions).filter((key: string) => auditActions[key][0] === module) : null;
  const where: any[] = [
    actor && ['e.actor_id=?', actor], target && ['e.target_id=?', target],
    actions && [`e.action IN (${actions.map(() => '?').join()})`, ...actions],
    from && ['e.created_at>=?', bangkokDayStart(from)],
    to && ['e.created_at<?', bangkokDayEnd(to)],
  ].filter(Boolean);
  const sql = auditQuery + where.map(([clause]) => ' AND ' + clause).join('') + ' ORDER BY e.created_at DESC,e.id LIMIT ? OFFSET ?';
  const rows = await all(db, sql, user.team_id, ...where.flatMap(([, ...values]) => values), auditPageSize + 1, (page - 1) * auditPageSize);
  const people = await all(db, 'SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY u.display_name,u.id', user.team_id);
  return { items: rows.slice(0, auditPageSize).map(auditView), has_more: rows.length > auditPageSize, page, people,
    modules: Object.entries(auditModules).map(([value, label]) => ({ value, label })) };
}

const exportColumns: Record<string, any> = {
  members: [['display_name', 'ชื่อ'], ['role', 'บทบาท'], ['active', 'สถานะ'], ['held_work', 'งานที่ถืออยู่']],
  sites: [['site_code', 'รหัสไซต์'], ['name', 'ชื่อไซต์'], ['customer_name', 'ลูกค้า'], ['customer_code', 'รหัสลูกค้า'], ['cadence', 'ความถี่'], ['status', 'สถานะ'], ['owners', 'ผู้รับผิดชอบ']],
  skills: [['title', 'ทักษะ'], ['status', 'สถานะ'], ['priority', 'ความต้องการ'], ['starts_on', 'เริ่ม'], ['ends_on', 'สิ้นสุด'], ['site', 'ไซต์'], ['confirmed', 'การยืนยัน'], ['proposed_by', 'ผู้เสนอ']],
};
// A leading =, +, -, @, tab or return would run as a formula in a spreadsheet.
const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return /[",\n\r]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
};

async function adminExport(db: Transaction, user: Actor, now: string, body: JsonBody) {
  requireCapability(user, 'export');
  const section = choice(body.section, Object.keys(exportColumns), 'รายการส่งออก');
  const preview = optionalBoolean(body.preview, 'การดูตัวอย่าง');
  const params = new URLSearchParams(textField(body.query, 'ตัวกรอง', 500, false) ?? '');
  const rows = await adminRowsOf(db, user, now, section, params);
  const columns = exportColumns[section];
  const scope: Record<string, any> = { count: rows.length, columns: columns.map(([, label]: [string, string]) => label) };
  if (preview) return scope;
  await requireActor(db, user, 'admin');
  const lines = [scope.columns, ...rows.map((row: Row) => columns.map(([key]: [string, string]) => row.csv[key]))].map((line: any) => line.map(csvCell).join(','));
  await auditEvent(db, user, now, 'export.csv', section, { section, count: rows.length, columns: scope.columns.join(', '), filter: params.toString() || undefined });
  return { ...scope, filename: `baai-${section}-${adminToday(now)}.csv`, csv: '﻿' + lines.join('\r\n') + '\r\n' };
}

// Reports only what was checked just now; secrets appear as set or not set, never as values.
async function systemStatus(db: Transaction, now: string, env: Env) {
  const item = (key: string, label: string, state: string, detail: string, checkedAt: string | null = now) => ({ key, label, state, detail, checked_at: checkedAt });
  const items = [];
  try {
    const { results } = await db.prepare('SELECT version FROM schema_migrations ORDER BY version').bind().all();
    const applied = results.map((row: Row) => row.version);
    const missing = MIGRATIONS.filter((file: any) => !applied.includes(file));
    items.push(item('database', 'ฐานข้อมูล', 'ok', 'เชื่อมต่อและอ่านได้'),
      item('migrations', 'Migration', missing.length ? 'attention' : 'ok', missing.length ? 'ยังไม่ได้รัน ' + missing.join(', ') : `ครบ ${applied.length} ไฟล์`));
  } catch {
    items.push(item('database', 'ฐานข้อมูล', 'attention', 'อ่านฐานข้อมูลหรือรายการ migration ไม่ได้'));
  }
  const entra = ['ENTRA_TENANT_ID', 'ENTRA_CLIENT_ID', 'ENTRA_CLIENT_SECRET', 'BAAI_SESSION_SECRET', 'BAAI_PUBLIC_ORIGIN'];
  const unset = entra.filter((key: string) => !env[key]);
  items.push(item('signin', 'การลงชื่อเข้าใช้ Microsoft', (env.BAAI_AUTH_MODE || 'entra') === 'entra' && !unset.length ? 'ok' : 'attention',
    (env.BAAI_AUTH_MODE || 'entra') !== 'entra' ? 'ไม่ได้ใช้ Entra ในสภาพแวดล้อมนี้' : unset.length ? 'ยังไม่ตั้ง ' + unset.join(', ') : 'ตั้งค่าครบ (ไม่ได้ยืนยันกับ Microsoft จากหน้านี้)'));
  const fetched = employeeCache?.expires ? new Date(employeeCache.expires - employeeTtl).toISOString() : null;
  items.push(item('sap', 'ข้อมูลพนักงาน SAP', !env.ZG_HUB_API_KEY ? 'attention' : fetched ? 'ok' : 'unchecked',
    !env.ZG_HUB_API_KEY ? 'ยังไม่ตั้ง ZG_HUB_API_KEY' : fetched ? 'อ่านข้อมูลสำเร็จล่าสุดตามเวลานี้' : 'ยังไม่ได้ตรวจ', fetched));
  items.push(item('uploads', 'อัปโหลดไฟล์', uploadsOn(env) ? 'ok' : 'attention', uploadsOn(env) ? 'เปิดใช้' : 'ปิดอยู่ (BAAI_FILE_UPLOADS) รอ IT ยืนยันวิธีสแกนและเก็บไฟล์'));
  items.push(item('support', 'ช่องทางรับแจ้งปัญหา', supportContact(env) ? 'ok' : 'attention', supportContact(env) || 'ยังไม่ตั้ง BAAI_SUPPORT_CONTACT'));
  items.push(item('bootstrap', 'ตัวแปรตั้งผู้ดูแลคนแรก', env.BAAI_BOOTSTRAP_ADMIN_SUBJECT ? 'attention' : 'ok',
    env.BAAI_BOOTSTRAP_ADMIN_SUBJECT ? 'ยังตั้งค้างอยู่ ให้ DevSecOps ลบออก' : 'ไม่ได้ตั้ง'));
  return { items, version: BUILD_ID, environment: String(env.BAAI_ENVIRONMENT || '').slice(0, 40) || 'ยังไม่ได้ระบุ',
    contact: supportContact(env) ?? null };
}

// All admin reads and writes pass this one gate.
async function adminRead(path: any, db: Transaction, user: Actor, now: string, params: any, env: Env) {
  requireCapability(user, 'read');
  await requireActor(db, user, 'manager');
  if (path === '/api/admin/audit') requireCapability(user, 'audit');
  if (path === '/api/admin/status') requireCapability(user, 'system');
  if (path === '/api/admin/overview') return adminOverview(db, user, now, env);
  if (path === '/api/admin/list') return adminList(db, user, now, params);
  if (path === '/api/admin/search') return adminSearch(db, user, now, params);
  if (path === '/api/admin/audit') return adminAudit(db, user, params);
  if (path === '/api/admin/status') return systemStatus(db, now, env);
  if (path.startsWith('/api/admin/logs')) {
    requireCapability(user, 'logs');
    await requireActor(db, user, 'admin');
    if (path === '/api/admin/logs') return listEvents(db, user, params, env);
    if (path === '/api/admin/logs/summary') return eventSummary(db, user, env);
    if (path === '/api/admin/logs/event') return readEvent(db, user, params, env);
    if (path === '/api/admin/logs/notes') return listNotes(db, user);
  }
  notFound();
}

async function adminWrite(path: any, db: Database, user: Actor, now: string, body: JsonBody) {
  requireCapability(user, 'read');
  if (path === '/api/admin/action') return runAdminAction(db, user, now, body);
  if (path === '/api/admin/export') return adminExport(db, user, now, body);
  if (path === '/api/admin/note') {
    requireCapability(user, 'logs');
    return saveNote(db, user, now, body);
  }
  notFound();
}
