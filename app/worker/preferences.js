// Personal view settings, team defaults, and moving several unsent deadlines at once.
const viewPages = ['calendar', 'ctc', 'knowledge', 'aar', 'ndp', 'community', 'learning', 'skills'];
const homeBlocks = ['next', 'recent', 'community', 'waiting', 'skills', 'updates', 'ndp'];
// These move with time or point at one record, so a saved view never keeps them.
const passingParams = ['month', 'day', 'id', 'page', 'edit', 'member', 'focus', 'from', 'to'];

function viewQuery(value) {
  const params = new URLSearchParams(textField(value, 'มุมมอง', 500, false) ?? '');
  for (const key of passingParams) params.delete(key);
  return params.toString();
}

function homeValue(value) {
  const order = Array.isArray(value?.order) ? value.order : [];
  const hidden = Array.isArray(value?.hidden) ? value.hidden : [];
  if (order.length !== homeBlocks.length || homeBlocks.some((key) => !order.includes(key)) ||
      hidden.some((key) => !homeBlocks.includes(key))) fail(400, 'การจัดหน้าแรกไม่ถูกต้อง');
  return { order, hidden: [...new Set(hidden)] };
}

// Which guided lessons were finished, and where to pick an unfinished one up.
function tourValue(value) {
  const id = (item) => textField(item, 'บทเรียน', 40);
  const done = Array.isArray(value?.done) ? value.done.slice(0, 30).map(id) : [];
  const step = Number.isInteger(value?.step) && value.step >= 0 && value.step < 30 ? value.step : 0;
  return { welcomed: value?.welcomed === true, lesson: value?.lesson ? id(value.lesson) : null, step, done: [...new Set(done)] };
}

function preferenceValue(key, value, team) {
  if (key === 'home') return homeValue(value);
  if (key === 'tour' && !team) return tourValue(value);
  if (key.startsWith('views:') && viewPages.includes(key.slice(6))) {
    const saved = Array.isArray(value?.saved) ? value.saved : [];
    if (saved.length > 10) fail(400, 'บันทึกมุมมองได้ไม่เกิน 10 รายการต่อหน้า');
    return {
      default: value?.default == null ? null : viewQuery(value.default),
      // A team shares only its default; named views are personal.
      saved: team ? [] : saved.map((item) => ({ name: textField(item?.name, 'ชื่อมุมมอง', 60), query: viewQuery(item?.query) })),
    };
  }
  if (team && key === 'templates') {
    return Object.fromEntries(knowledgeTypes.map((type) => [type, textField(value?.[type], 'เทมเพลต', 2000, false)]));
  }
  if (team && key === 'notification_defaults') {
    const muted = Array.isArray(value?.muted) ? value.muted : [];
    return { muted: noticeTypes.filter((type) => muted.includes(type)) };
  }
  if (team && key === 'help') {
    return { intro: textField(value?.intro, 'ข้อความช่วยเหลือ', 1000, false), contact: textField(value?.contact, 'ผู้ติดต่อ', 200, false) };
  }
  if (team && key === 'tags') {
    const tags = Array.isArray(value?.tags) ? value.tags : [];
    if (tags.length > 20) fail(400, 'แท็กแนะนำได้ไม่เกิน 20 รายการ');
    return { tags: tags.map((tag) => textField(tag, 'แท็ก', 50)) };
  }
  fail(400, 'ไม่รู้จักการตั้งค่านี้');
}

async function readPreferences(db, user) {
  const [mine, team] = await Promise.all([
    all(db, 'SELECT pref_key,value FROM user_preferences WHERE team_id=? AND user_id=?', user.team_id, user.id),
    all(db, 'SELECT setting_key,value,updated_at FROM team_settings WHERE team_id=?', user.team_id),
  ]);
  return {
    mine: Object.fromEntries(mine.map((row) => [row.pref_key, JSON.parse(row.value)])),
    team: Object.fromEntries(team.map((row) => [row.setting_key, { value: JSON.parse(row.value), updated_at: row.updated_at }])),
  };
}

// A null value removes the row, which returns that setting to the team or built-in default.
async function savePreference(db, user, now, body) {
  const key = textField(body.key, 'การตั้งค่า', 40);
  const value = body.value === null ? null : JSON.stringify(preferenceValue(key, body.value, false));
  await requireActor(db, user);
  if (value === null) {
    await db.prepare('DELETE FROM user_preferences WHERE team_id=? AND user_id=? AND pref_key=?').bind(user.team_id, user.id, key).run();
  } else {
    await db.prepare(`INSERT INTO user_preferences(team_id,user_id,pref_key,value,updated_at)
      SELECT ?,?,?,?,? WHERE ${actorAllowed()}
      ON CONFLICT(team_id,user_id,pref_key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`)
      .bind(user.team_id, user.id, key, value, now, ...actorBindings(user)).run();
  }
  return { ok: true };
}

const auditEvent = (tx, user, now, action, targetId, details) => tx.prepare(
  'INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at) VALUES (?,?,?,?,?,?,?)')
  .bind(crypto.randomUUID(), user.team_id, user.id, action, targetId, JSON.stringify(details), now).run();

async function saveTeamSetting(db, user, now, body) {
  if (!['lead', 'admin'].includes(user.role)) forbidden();
  const key = textField(body.key, 'การตั้งค่า', 40);
  if (['help', 'notification_defaults'].includes(key)) requireCapability(user, 'configure');
  const value = body.value === null ? null : JSON.stringify(preferenceValue(key, body.value, true));
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user, user.role);
    const old = await first(tx, 'SELECT value,updated_at FROM team_settings WHERE team_id=? AND setting_key=?', user.team_id, key);
    if ((old?.updated_at ?? null) !== version) conflict();
    if (value === null) {
      await tx.prepare('DELETE FROM team_settings WHERE team_id=? AND setting_key=?').bind(user.team_id, key).run();
    } else {
      await tx.prepare(`INSERT INTO team_settings(team_id,setting_key,value,updated_by,updated_at) VALUES (?,?,?,?,?)
        ON CONFLICT(team_id,setting_key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
        .bind(user.team_id, key, value, user.id, afterVersion(now, old?.updated_at)).run();
    }
    await auditEvent(tx, user, now, 'team.setting', key, { before: old?.value ?? null, after: value });
    return { ok: true };
  });
}

// Deadlines only, and only for rounds with no report; period ranges and submission times stay.
async function shiftDeadlines(db, user, now, body) {
  if (!isManager(user)) forbidden();
  const periodId = textField(body.period_id, 'รอบรายงาน', 100);
  const scope = choice(body.scope, ['one', 'following', 'all'], 'ขอบเขตการเลื่อน');
  const days = Number.isInteger(body.days) && body.days !== 0 && Math.abs(body.days) <= 60 ? body.days :
    fail(400, 'ระบุจำนวนวันที่เลื่อน -60 ถึง 60 และไม่เป็น 0');
  const expected = Array.isArray(body.expected) ? body.expected.map(String).sort().join() : '';
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'manager');
    const target = await first(tx, 'SELECT site_id,starts_on FROM reporting_periods WHERE team_id=? AND id=?', user.team_id, periodId);
    if (!target) notFound();
    const open = await all(tx, `SELECT p.id,p.starts_on,p.due_at FROM reporting_periods p
      WHERE p.team_id=? AND p.site_id=? AND p.waived=0
        AND NOT EXISTS (SELECT 1 FROM site_updates u WHERE u.team_id=p.team_id AND u.period_id=p.id)
      ORDER BY p.starts_on,p.id`, user.team_id, target.site_id);
    const affected = open.filter((row) => scope === 'all' || (scope === 'one' ? row.id === periodId : row.starts_on >= target.starts_on));
    if (!affected.length) fail(409, 'ไม่มีรอบที่ยังไม่ส่งให้เลื่อน');
    if (affected.map((row) => row.id).sort().join() !== expected) conflict();
    const changes = affected.map((row) => ({ id: row.id, from: row.due_at, to: new Date(Date.parse(row.due_at) + days * 86400000).toISOString() }));
    for (const change of changes) {
      await tx.prepare('UPDATE reporting_periods SET due_at=? WHERE team_id=? AND id=?').bind(change.to, user.team_id, change.id).run();
    }
    await auditEvent(tx, user, now, 'ctc.deadlines.shift', target.site_id, { scope, days, changes,
      before: { due_at: changes.map((change) => change.from) }, after: { due_at: changes.map((change) => change.to), days } });
    await notifyDeadline(tx, user, now, target.site_id, changes[0].id);
    return { changed: changes.length };
  });
}
