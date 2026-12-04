// A site, NDP proposal or skill topic is shared work: every active team member adds to it.
const topicQueries = {
  site: `SELECT s.id,s.site_code || ' · ' || s.name AS title,s.active,NULL AS created_by_name,NULL AS updated_by_name FROM sites s
    WHERE s.team_id=? AND s.id=?`,
  ndp: `SELECT p.id,p.title,CASE WHEN p.archived_at IS NULL THEN 1 ELSE 0 END AS active,c.display_name AS created_by_name,e.display_name AS updated_by_name FROM ndp_proposals p
    JOIN users c ON c.id=p.author_id LEFT JOIN users e ON e.id=p.updated_by WHERE p.team_id=? AND p.id=?`,
  skill: `SELECT d.id,d.title,1 AS active,c.display_name AS created_by_name,e.display_name AS updated_by_name FROM skill_demands d
    JOIN users c ON c.id=d.created_by LEFT JOIN users e ON e.id=d.updated_by WHERE d.team_id=? AND d.id=?`,
};
const entryTypes = {
  site: ['update', 'issue', 'task', 'checklist', 'note'],
  ndp: ['opportunity', 'tools', 'experiment', 'result', 'decision', 'task', 'checklist', 'note'],
  skill: ['context', 'example', 'task', 'note'],
};
const detailFields = {
  issue: ['impact', 'tried', 'solution'], opportunity: ['audience', 'benefit'], result: ['limits', 'conclusion'],
  decision: ['next_step'], checklist: ['checklist'],
};
const importantTypes = ['update', 'issue', 'result', 'decision'];
const entryNames = {
  update: 'อัปเดต', issue: 'ปัญหา', task: 'งานติดตาม', checklist: ' Checklist', note: 'หัวข้อย่อย', opportunity: 'ปัญหาหรือโอกาส',
  tools: 'เครื่องมือและแนวทาง', experiment: 'แผนการทดลอง', result: 'ผล POC', decision: 'สิ่งที่ต้องตัดสินใจ', context: 'บริบท', example: 'ตัวอย่างงาน',
};
const canManage = (user) => user.role === 'lead' || user.role === 'admin';

async function topicOf(db, user, kind, id) {
  if (!Object.hasOwn(topicQueries, kind)) notFound();
  const topic = await first(db, topicQueries[kind], user.team_id, id);
  if (!topic) notFound();
  return topic;
}

const historyRow = (tx, user, now, kind, id, summary, before, after) => tx.prepare(
  `INSERT INTO topic_history(id,team_id,topic_kind,topic_id,actor_id,summary,before,after,created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
  .bind(crypto.randomUUID(), user.team_id, kind, id, user.id, summary, before && JSON.stringify(before), after && JSON.stringify(after), now).run();

// Writing in a topic follows it, unless the person has already chosen to unfollow.
const autoFollow = (tx, user, kind, id) => tx.prepare(`INSERT INTO topic_follows(team_id,topic_kind,topic_id,user_id,following)
  VALUES (?,?,?,?,1) ON CONFLICT(team_id,topic_kind,topic_id,user_id) DO NOTHING`).bind(user.team_id, kind, id, user.id).run();

const followers = async (tx, user, kind, id) => (await all(tx,
  'SELECT user_id FROM topic_follows WHERE team_id=? AND topic_kind=? AND topic_id=? AND following=1', user.team_id, kind, id))
  .map((row) => [row.user_id, 'topic']);

async function readTopic(db, user, kind, id) {
  await requireActor(db, user);
  const topic = await topicOf(db, user, kind, id);
  const where = [user.team_id, kind, id];
  const [entries, comments, history, follow, profile] = await Promise.all([
    all(db, `SELECT e.id,e.type,e.title,e.body,e.details,e.owner_id,e.due_on,e.status,e.source_comment_id,e.created_by,e.created_at,e.updated_at,
        c.display_name AS created_by_name,u.display_name AS updated_by_name,o.display_name AS owner_name
      FROM topic_entries e JOIN users c ON c.id=e.created_by JOIN users u ON u.id=e.updated_by LEFT JOIN users o ON o.id=e.owner_id
      WHERE e.team_id=? AND e.topic_kind=? AND e.topic_id=? ORDER BY e.created_at DESC,e.id LIMIT 200`, ...where),
    all(db, `SELECT m.id,m.parent_id,m.author_id,m.body,m.mentions,m.pinned_by,m.created_at,m.updated_at,u.display_name AS author_name
      FROM topic_comments m JOIN users u ON u.id=m.author_id WHERE m.team_id=? AND m.topic_kind=? AND m.topic_id=?
      ORDER BY m.created_at DESC,m.id DESC LIMIT 300`, ...where),
    all(db, `SELECT h.summary,h.created_at,h.before,h.after,u.display_name AS actor_name FROM topic_history h JOIN users u ON u.id=h.actor_id
      WHERE h.team_id=? AND h.topic_kind=? AND h.topic_id=? ORDER BY h.created_at DESC,h.id LIMIT 60`, ...where),
    first(db, 'SELECT following FROM topic_follows WHERE team_id=? AND topic_kind=? AND topic_id=? AND user_id=?', ...where, user.id),
    kind === 'site' ? first(db, `SELECT p.services,p.notes,p.updated_at,u.display_name AS updated_by_name FROM site_profiles p
      JOIN users u ON u.id=p.updated_by WHERE p.team_id=? AND p.site_id=?`, user.team_id, id) : null,
  ]);
  const evidence = {
    entry: await listEvidence(db, user, 'entry', entries.map((row) => row.id)),
    comment: await listEvidence(db, user, 'comment', comments.map((row) => row.id)),
  };
  const filesOf = (group, targetId) => evidence[group].filter((item) => item.target_id === targetId);
  return {
    topic: { ...topic, kind }, profile, following: Boolean(follow?.following), types: entryTypes[kind],
    can: { manage: canManage(user), write: Boolean(topic.active) },
    entries: entries.map((row) => ({ ...row, details: JSON.parse(row.details), evidence: filesOf('entry', row.id) })),
    comments: [...comments].reverse().map((row) => ({ ...row, mentions: JSON.parse(row.mentions), evidence: filesOf('comment', row.id), can_edit: row.author_id === user.id })),
    history: history.map((row) => ({ ...row, before: row.before && JSON.parse(row.before), after: row.after && JSON.parse(row.after) })),
  };
}

async function activeMember(tx, user, id) {
  return Boolean(await first(tx, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', user.team_id, id));
}

// Anyone may take or release their own follow-up; putting it on someone else needs a lead or admin.
async function checkOwner(tx, user, owner, previous) {
  if (owner === previous) return;
  const own = (owner === user.id && !previous) || (!owner && previous === user.id);
  if (!own && !canManage(user)) fail(403, 'การมอบหมายให้คนอื่นทำได้เฉพาะหัวหน้าทีมหรือผู้ดูแล');
  if (owner && !await activeMember(tx, user, owner)) fail(400, 'ผู้รับผิดชอบต้องเป็นสมาชิกที่ใช้งานอยู่ในทีม');
}

function entryInput(kind, body) {
  const type = choice(body.type, entryTypes[kind], 'ประเภทข้อมูล');
  const details = Object.fromEntries((detailFields[type] ?? []).map((key) => [key, textField(body[key], 'รายละเอียด', 2000, false)])
    .filter(([, value]) => value));
  return {
    type,
    title: textField(body.title, 'หัวข้อ', 150),
    body: textField(body.body, 'รายละเอียด', 4000, false),
    details,
    owner_id: textField(body.owner_id, 'ผู้รับผิดชอบ', 100, false),
    due_on: body.due_on ? calendarDate(body.due_on, 'วันติดตาม') : null,
    status: choice(body.status ?? 'open', ['open', 'done', 'archived'], 'สถานะ'),
  };
}

async function createEntry(db, user, now, kind, id, body) {
  const input = entryInput(kind, body);
  const key = textField(body.request_key, 'รหัสคำขอ', 64);
  const items = evidenceInput(body.items ?? []);
  const source = textField(body.source_comment_id, 'ความคิดเห็นต้นทาง', 100, false);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const topic = await topicOf(tx, user, kind, id);
    if (!topic.active) fail(409, 'รายการนี้ปิดใช้งานแล้ว');
    const old = await first(tx, 'SELECT id FROM topic_entries WHERE team_id=? AND created_by=? AND request_key=?', user.team_id, user.id, key);
    if (old) return old;
    if (source && !await first(tx, 'SELECT 1 FROM topic_comments WHERE team_id=? AND id=? AND topic_kind=? AND topic_id=?',
      user.team_id, source, kind, id)) notFound();
    await checkOwner(tx, user, input.owner_id, null);
    const entryId = crypto.randomUUID();
    await tx.prepare(`INSERT INTO topic_entries(id,team_id,topic_kind,topic_id,type,title,body,details,owner_id,due_on,status,
      source_comment_id,request_key,created_by,updated_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,'open',?,?,?,?,?,?)
      ON CONFLICT(team_id,created_by,request_key) DO NOTHING`)
      .bind(entryId, user.team_id, kind, id, input.type, input.title, input.body, JSON.stringify(input.details), input.owner_id,
        input.due_on, source, key, user.id, user.id, now, now).run();
    await replaceEvidence(tx, user, now, 'entry', entryId, items);
    await historyRow(tx, user, now, kind, id, `เพิ่ม${entryNames[input.type]}: ${input.title}`, null, input);
    await autoFollow(tx, user, kind, id);
    const watching = importantTypes.includes(input.type) ? await followers(tx, user, kind, id) : [];
    await notify(tx, user, now, [[input.owner_id, 'assigned'], ...watching], { kind, id, anchor: 'e-' + entryId });
    return { id: entryId };
  });
}

async function saveEntry(db, user, now, entryId, body) {
  const version = textField(body.version, 'รุ่นข้อมูล', 40);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT * FROM topic_entries WHERE team_id=? AND id=?', user.team_id, entryId);
    if (!old) notFound();
    const { topic_kind: kind, topic_id: id } = old;
    const input = entryInput(kind, { ...body, type: old.type });
    if (old.updated_at !== version) conflict();
    if ((input.status === 'archived') !== (old.status === 'archived') && !canManage(user)) forbidden();
    await checkOwner(tx, user, input.owner_id, old.owner_id);
    const when = afterVersion(now, old.updated_at);
    await tx.prepare(`UPDATE topic_entries SET title=?,body=?,details=?,owner_id=?,due_on=?,status=?,updated_by=?,updated_at=? WHERE team_id=? AND id=?`)
      .bind(input.title, input.body, JSON.stringify(input.details), input.owner_id, input.due_on, input.status, user.id, when, user.team_id, entryId).run();
    if (body.items !== undefined) await replaceEvidence(tx, user, when, 'entry', entryId, evidenceInput(body.items));
    const before = { type: old.type, title: old.title, body: old.body, details: JSON.parse(old.details), owner_id: old.owner_id, due_on: old.due_on, status: old.status };
    const changed = [input.owner_id !== old.owner_id && 'เปลี่ยนผู้รับผิดชอบ', input.due_on !== old.due_on && 'เปลี่ยนวันติดตาม',
      input.status !== old.status && { done: 'ทำเสร็จ', open: 'เปิดใหม่', archived: 'เก็บถาวร' }[input.status]].filter(Boolean);
    await historyRow(tx, user, when, kind, id, `${changed.join(', ') || 'แก้ไข' + entryNames[old.type]}: ${input.title}`, before, input);
    const target = { kind, id, anchor: 'e-' + entryId };
    await notify(tx, user, when, [
      input.owner_id !== old.owner_id && [input.owner_id, 'assigned'],
      input.due_on !== old.due_on && [input.owner_id, 'due'],
    ].filter(Boolean), target);
    return { id: entryId };
  });
}

// Mentions are chosen from the member list, so each one is a real person in this team.
async function mentionList(tx, user, value) {
  const ids = [...new Set(Array.isArray(value) ? value.map(String) : [])];
  if (ids.length > 20) fail(400, 'กล่าวถึงได้ไม่เกิน 20 คน');
  for (const id of ids) if (!await activeMember(tx, user, id)) fail(400, 'กล่าวถึงได้เฉพาะสมาชิกที่ใช้งานอยู่ในทีม');
  return ids;
}

async function createComment(db, user, now, kind, id, body) {
  const text = textField(body.body, 'ความคิดเห็น', 2000);
  const key = textField(body.request_key, 'รหัสคำขอ', 64);
  const parent = textField(body.parent_id, 'ความคิดเห็นที่ตอบ', 100, false);
  const items = evidenceInput(body.items ?? []);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const topic = await topicOf(tx, user, kind, id);
    if (!topic.active) fail(409, 'รายการนี้ปิดใช้งานแล้ว');
    const old = await first(tx, 'SELECT id FROM topic_comments WHERE team_id=? AND author_id=? AND request_key=?', user.team_id, user.id, key);
    if (old) return old;
    const answered = parent && await first(tx, 'SELECT id,parent_id,author_id FROM topic_comments WHERE team_id=? AND id=? AND topic_kind=? AND topic_id=?',
      user.team_id, parent, kind, id);
    if (parent && !answered) notFound();
    const mentions = await mentionList(tx, user, body.mentions);
    const commentId = crypto.randomUUID();
    // One level of replies: answering a reply joins the same thread.
    await tx.prepare(`INSERT INTO topic_comments(id,team_id,topic_kind,topic_id,parent_id,author_id,body,mentions,request_key,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(team_id,author_id,request_key) DO NOTHING`).bind(commentId, user.team_id, kind, id, answered ? answered.parent_id ?? answered.id : null,
      user.id, text, JSON.stringify(mentions), key, now, now).run();
    await replaceEvidence(tx, user, now, 'comment', commentId, items);
    await autoFollow(tx, user, kind, id);
    await notify(tx, user, now, [...mentions.map((member) => [member, 'mention']), [answered?.author_id, 'reply'],
      ...await followers(tx, user, kind, id)], { kind, id, anchor: 'c-' + commentId });
    return { id: commentId };
  });
}

async function writeComment(db, user, now, commentId, operation, body) {
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT * FROM topic_comments WHERE team_id=? AND id=?', user.team_id, commentId);
    if (!old) notFound();
    const { topic_kind: kind, topic_id: id } = old;
    const target = { kind, id, anchor: 'c-' + commentId };
    if (operation === 'pin') {
      if (!canManage(user)) forbidden();
      const pinned = choice(body.pinned, [true, false], 'การปักหมุด');
      await tx.prepare('UPDATE topic_comments SET pinned_by=? WHERE team_id=? AND id=?').bind(pinned ? user.id : null, user.team_id, commentId).run();
      await historyRow(tx, user, now, kind, id, pinned ? 'ปักหมุดข้อสรุป' : 'เลิกปักหมุด', null, { body: old.body });
      if (pinned) await notify(tx, user, now, await followers(tx, user, kind, id), target);
      return { id: commentId };
    }
    if (operation !== undefined) notFound();
    if (old.author_id !== user.id) forbidden();
    const text = textField(body.body, 'ความคิดเห็น', 2000);
    if (old.updated_at !== textField(body.version, 'รุ่นข้อมูล', 40)) conflict();
    const mentions = body.mentions === undefined ? JSON.parse(old.mentions) : await mentionList(tx, user, body.mentions);
    const when = afterVersion(now, old.updated_at);
    await tx.prepare('UPDATE topic_comments SET body=?,mentions=?,updated_at=? WHERE team_id=? AND id=?')
      .bind(text, JSON.stringify(mentions), when, user.team_id, commentId).run();
    await historyRow(tx, user, when, kind, id, 'แก้ไขความคิดเห็น', { body: old.body }, { body: text });
    const before = JSON.parse(old.mentions);
    await notify(tx, user, when, mentions.filter((member) => !before.includes(member)).map((member) => [member, 'mention']), target);
    return { id: commentId };
  });
}

async function followTopic(db, user, kind, id, body) {
  const following = Number(choice(body.following, [true, false], 'การติดตาม'));
  await requireActor(db, user);
  await topicOf(db, user, kind, id);
  await db.prepare(`INSERT INTO topic_follows(team_id,topic_kind,topic_id,user_id,following) VALUES (?,?,?,?,?)
    ON CONFLICT(team_id,topic_kind,topic_id,user_id) DO UPDATE SET following=excluded.following`)
    .bind(user.team_id, kind, id, user.id, following).run();
  return { ok: true };
}

async function saveSiteProfile(db, user, now, siteId, body) {
  const services = textField(body.services, 'บริการที่ใช้', 2000, false);
  const notes = textField(body.notes, 'ข้อมูลไซต์', 4000, false);
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    await topicOf(tx, user, 'site', siteId);
    const old = await first(tx, 'SELECT services,notes,updated_at FROM site_profiles WHERE team_id=? AND site_id=?', user.team_id, siteId);
    if ((old?.updated_at ?? null) !== version) conflict();
    const when = afterVersion(now, old?.updated_at);
    await tx.prepare(`INSERT INTO site_profiles(team_id,site_id,services,notes,updated_by,updated_at) VALUES (?,?,?,?,?,?)
      ON CONFLICT(team_id,site_id) DO UPDATE SET services=excluded.services,notes=excluded.notes,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(user.team_id, siteId, services, notes, user.id, when).run();
    await historyRow(tx, user, when, 'site', siteId, 'แก้ข้อมูลไซต์และบริการ', old && { services: old.services, notes: old.notes }, { services, notes });
    await notify(tx, user, when, await followers(tx, user, 'site', siteId), { kind: 'site', id: siteId });
    return { id: siteId };
  });
}

// Tasks with a date or an owner, for the calendar and "my work".
const listTasks = (db, user) => all(db, `
  SELECT e.id,e.topic_kind,e.topic_id,e.title,e.type,e.owner_id,e.due_on,e.status,o.display_name AS owner_name,
    COALESCE(s.site_code || ' · ' || s.name,p.title,d.title) AS topic_title
  FROM topic_entries e LEFT JOIN users o ON o.id=e.owner_id
  LEFT JOIN sites s ON e.topic_kind='site' AND s.team_id=e.team_id AND s.id=e.topic_id
  LEFT JOIN ndp_proposals p ON e.topic_kind='ndp' AND p.team_id=e.team_id AND p.id=e.topic_id
  LEFT JOIN skill_demands d ON e.topic_kind='skill' AND d.team_id=e.team_id AND d.id=e.topic_id
  WHERE e.team_id=? AND e.status<>'archived' AND (e.due_on IS NOT NULL OR e.owner_id IS NOT NULL)
  ORDER BY e.due_on NULLS LAST,e.id LIMIT 500`, user.team_id);
