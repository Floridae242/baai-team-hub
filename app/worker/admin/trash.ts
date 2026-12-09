// Trash bin: one path for delete and restore, used by every page and the Admin Center.
// Deleted rows live on in <table>_all; the plain table name is a view of what is not deleted.
const trashDays = 30;
const trashCap = 300;
const trashTypes: Record<string, any> = {
  site: { label: 'ไซต์', table: 'sites', title: "t.site_code || ' · ' || t.name", creator: 't.created_by' },
  period: { label: 'รอบรายงาน', table: 'reporting_periods', creator: 'NULL::text',
    title: "(SELECT s.site_code FROM sites_all s WHERE s.team_id=t.team_id AND s.id=t.site_id) || ' · ' || t.starts_on || ' – ' || t.ends_on" },
  update: { label: 'อัปเดตไซต์', table: 'site_updates', title: 'left(t.summary,80)', creator: 't.author_id' },
  proposal: { label: 'ข้อเสนอ NDP', table: 'ndp_proposals', title: 't.title', creator: 't.author_id' },
  skill: { label: 'หัวข้อทักษะ', table: 'skill_demands', title: 't.title', creator: 't.created_by' },
  entry: { label: 'หัวข้อย่อย', table: 'topic_entries', title: 't.title', creator: 't.created_by' },
  comment: { label: 'ความคิดเห็นในพื้นที่ทำงาน', table: 'topic_comments', title: 'left(t.body,80)', creator: 't.author_id' },
  knowledge: { label: 'โพสต์ความรู้', table: 'knowledge_posts', title: 't.title', creator: 't.author_id', own: true },
  knowledge_comment: { label: 'ความคิดเห็นโพสต์', table: 'knowledge_comments', title: 'left(t.body,80)', creator: 't.author_id', own: true },
  topic: { label: 'หัวข้อชุมชน', table: 'community_topics', title: 't.title', creator: 't.author_id', own: true },
  reply: { label: 'คำตอบชุมชน', table: 'community_replies', title: 'left(t.body,80)', creator: 't.author_id' },
  card: { label: 'การ์ดผลงาน', table: 'portfolio_cards', title: 't.title', creator: 't.user_id', own: true },
  aar_round: { label: 'รอบ AAR', table: 'aar_rounds', title: 't.title', creator: 't.owner_id', own: true },
  aar_card: { label: 'การ์ด AAR', table: 'aar_cards', title: 'left(t.body,80)', creator: 't.author_id', own: true },
  attachment: { label: 'ไฟล์หรือลิงก์แนบ', table: 'attachments', creator: 't.created_by',
    title: "COALESCE(NULLIF(t.label,''),(SELECT f.name FROM files f WHERE f.team_id=t.team_id AND f.id=t.file_id),t.url,'รายการแนบ')" },
};
const topicTypes: Record<string, any> = { site: 'site', ndp: 'proposal', skill: 'skill' };
const attachedTypes: Record<string, any> = { card: 'card', knowledge: 'knowledge', ctc: 'period', ndp: 'proposal', entry: 'entry', comment: 'comment', demand: 'skill', aar: 'aar_card' };

function trashType(value: unknown) {
  const name = textField(value, 'ประเภท', 30);
  if (!Object.hasOwn(trashTypes, name)) notFound();
  return name;
}

// `live` reads the view, so a row hidden by its parent counts as not there.
async function trashRow(db: Transaction, user: Actor, type: any, id: string, live: any = false): Promise<Row | null> {
  const { table, title, creator } = trashTypes[type];
  return first(db, `SELECT t.*,${title} AS trash_title,${creator} AS creator_id FROM ${live ? table : table + '_all'} t
    WHERE t.team_id=? AND t.id=?`, user.team_id, id);
}

// What each item sits under, so a restore can say what has to come back first.
function trashParent(type: any, row: Row): [string, string] | null {
  if (type === 'period') return ['site', row.site_id];
  if (type === 'update') return ['period', row.period_id];
  if (type === 'entry') return [topicTypes[row.topic_kind], row.topic_id];
  if (type === 'comment') return row.parent_id ? ['comment', row.parent_id] : [topicTypes[row.topic_kind], row.topic_id];
  if (type === 'knowledge_comment') return ['knowledge', row.post_id];
  if (type === 'reply') return ['topic', row.topic_id];
  if (type === 'aar_card') return ['aar_round', row.round_id];
  if (type === 'attachment') return [attachedTypes[row.target_kind], row.target_id];
  return null;
}

// The highest ancestor still in the trash, or null.
async function trashedAncestor(db: Transaction, user: Actor, type: any, row: Row) {
  let found = null;
  for (let parent = trashParent(type, row); parent;) {
    const [parentType, parentId] = parent;
    const above = await trashRow(db, user, parentType, parentId);
    if (!above) break;
    if (above.deleted_at) found = { type: parentType, id: parentId, title: above.trash_title };
    parent = trashParent(parentType, above);
  }
  return found;
}

// Whether this person may see the item at all, deleted or not. Private drafts and restricted portfolios stay private.
async function trashVisible(db: Transaction, user: Actor, type: any, row: Row): Promise<boolean> {
  const own = row.creator_id === user.id;
  // A round and its cards are for the people taking part, deleted or not.
  if (type === 'aar_round' || type === 'aar_card') {
    return Boolean(await first(db, 'SELECT 1 FROM aar_participants WHERE team_id=? AND round_id=? AND user_id=?',
      user.team_id, type === 'aar_round' ? row.id : row.round_id, user.id));
  }
  if (type === 'knowledge') return own || row.status === 'published' || (row.status === 'archived' && isManager(user));
  if (type === 'knowledge_comment') {
    const post = await trashRow(db, user, 'knowledge', row.post_id);
    return Boolean(post) && trashVisible(db, user, 'knowledge', post!);
  }
  if (type === 'topic') return !row.hidden_at || isManager(user);
  if (type === 'reply') {
    const topic = await trashRow(db, user, 'topic', row.topic_id);
    return (!row.hidden_at || isManager(user)) && Boolean(topic) && trashVisible(db, user, 'topic', topic!);
  }
  if (type === 'card') return own || (!row.hidden && await portfolioAudience(db, user, row.user_id));
  if (type === 'attachment') {
    const [targetType, targetId] = trashParent(type, row)!;
    const target = await trashRow(db, user, targetType, targetId);
    return Boolean(target) && trashVisible(db, user, targetType, target!);
  }
  return true;
}

const ownsTrash = (user: Actor, type: any, row: Row) => Boolean(trashTypes[type].own) && row.creator_id === user.id;
const trashCutoff = (now: string) => new Date(Date.parse(now) - trashDays * 86400000).toISOString();
// An owner takes back only what they removed themselves, within the window; a manager's removal stands.
const ownerMayRestore = (user: Actor, now: string, type: any, row: Row) => ownsTrash(user, type, row) && row.deleted_by === user.id && row.deleted_at >= trashCutoff(now);

async function countOf(db: Transaction, sql: any, ...args: unknown[]) {
  return Number((await first(db, sql, ...args))!.total);
}

// What goes out of sight together with this item, counted from what is live right now.
async function trashImpact(db: Transaction, user: Actor, type: any, row: Row) {
  const team = user.team_id;
  const id = row.id;
  const lines: string[] = [];
  // `marks` tells which records were counted, so that one swapped for another is noticed.
  const marks: string[] = [];
  const addBy = async (key: string, label: string, unit: string, sql: string, ...args: unknown[]) => {
    const found = await first(db, `SELECT count(*) AS total,md5(COALESCE(string_agg(${key},',' ORDER BY ${key}),'')) AS mark FROM ${sql}`, ...args);
    if (Number(found!.total)) lines.push(`${label} ${Number(found!.total)} ${unit}`);
    marks.push(found!.mark);
  };
  const add = (label: string, unit: string, sql: string, ...args: unknown[]) => addBy('id', label, unit, sql, ...args);
  const files = (kind: any) => add('ไฟล์หรือลิงก์แนบ', 'รายการ', 'attachments WHERE team_id=? AND target_kind=? AND target_id=?', team, kind, id);
  const workspace = async (kind: any) => {
    await add('หัวข้อย่อยและงาน', 'รายการ', 'topic_entries WHERE team_id=? AND topic_kind=? AND topic_id=?', team, kind, id);
    await add('ความคิดเห็น', 'รายการ', 'topic_comments WHERE team_id=? AND topic_kind=? AND topic_id=?', team, kind, id);
  };
  if (type === 'site') {
    await add('รอบรายงาน', 'รอบ', 'reporting_periods WHERE team_id=? AND site_id=?', team, id);
    await addBy('u.id', 'อัปเดตไซต์', 'รายการ', 'site_updates u JOIN reporting_periods p ON p.team_id=u.team_id AND p.id=u.period_id WHERE p.team_id=? AND p.site_id=?', team, id);
    await workspace('site');
    await add('หัวข้อทักษะที่ผูกกับไซต์นี้', 'รายการ จะยังอยู่ แต่ไม่แสดงชื่อไซต์จนกว่าจะกู้คืน', 'skill_demands WHERE team_id=? AND site_id=?', team, id);
  } else if (type === 'period') {
    await add('อัปเดตไซต์', 'รายการ', 'site_updates WHERE team_id=? AND period_id=?', team, id);
    await files('ctc');
  } else if (type === 'update') {
    lines.push('รอบรายงานนี้จะกลับเป็น “ยังไม่ส่ง”');
  } else if (type === 'proposal') {
    await workspace('ndp');
    await files('ndp');
  } else if (type === 'skill') {
    await workspace('skill');
    await addBy('user_id', 'ผลประเมินตนเอง', 'รายการ', 'skill_assessments WHERE team_id=? AND demand_id=?', team, id);
    await files('demand');
  } else if (type === 'entry') {
    await files('entry');
  } else if (type === 'comment') {
    await add('คำตอบใต้ความคิดเห็นนี้', 'รายการ', 'topic_comments WHERE team_id=? AND parent_id=?', team, id);
    await files('comment');
  } else if (type === 'knowledge') {
    await add('ความคิดเห็น', 'รายการ', 'knowledge_comments WHERE team_id=? AND post_id=?', team, id);
    await files('knowledge');
    await add('มีรายการอื่นอ้างถึงโพสต์นี้', 'แห่ง จะไม่เห็นลิงก์จนกว่าจะกู้คืน', "attachments WHERE team_id=? AND kind='hub' AND post_id=?", team, id);
  } else if (type === 'topic') {
    await add('คำตอบ', 'รายการ', 'community_replies WHERE team_id=? AND topic_id=?', team, id);
  } else if (type === 'reply') {
    await addBy('topic_id', 'คำตอบนี้ถูกเลือกเป็นคำตอบที่ช่วยได้', 'ครั้ง', 'community_solutions WHERE team_id=? AND reply_id=?', team, id);
  } else if (type === 'card') {
    await files('card');
  } else if (type === 'aar_round') {
    await add('การ์ด', 'ใบ', 'aar_cards WHERE team_id=? AND round_id=?', team, id);
    if (row.post_id) lines.push('บทสรุปในคลังความรู้ยังอยู่ตามเดิม');
  } else if (type === 'aar_card') {
    await files('aar');
  } else if (type === 'attachment') {
    if (row.kind === 'file') {
      const others = await countOf(db, `SELECT (SELECT count(*) FROM attachments_all WHERE team_id=? AND file_id=? AND id<>?)
        +(SELECT count(*) FROM portfolio_cards_all WHERE team_id=? AND cover_file_id=?)
        +(SELECT count(*) FROM portfolios WHERE team_id=? AND (cover_file_id=? OR avatar_file_id=?)) AS total`,
      team, row.file_id, id, team, row.file_id, team, row.file_id, row.file_id);
      lines.push(others ? `ไฟล์นี้ยังมีรายการอื่นอ้างถึง ${others} แห่ง รายการเหล่านั้นยังเปิดได้ตามสิทธิ์` : 'ไม่มีรายการอื่นอ้างถึงไฟล์นี้');
      lines.push('ไฟล์ต้นฉบับยังเก็บไว้');
    } else {
      lines.push('นำออกเฉพาะการอ้างอิงใน Hub เอกสารต้นทางไม่ถูกแตะ');
    }
  }
  return { lines, marks };
}

const markDeleted = (tx: Transaction, user: Actor, now: string, type: any, id: string, reason: any) => tx.prepare(
  `UPDATE ${trashTypes[type].table}_all SET deleted_at=?,deleted_by=?,deleted_role=?,deleted_reason=? WHERE team_id=? AND id=? AND deleted_at IS NULL`)
  .bind(now, user.id, user.role, reason, user.team_id, id).run();

// Managers read the history, so names of drafts, portfolio cards and what hangs on them never go into it.
async function historyTitle(db: Transaction, user: Actor, type: any, row: Row): Promise<string | undefined> {
  if (type === 'card' || type === 'aar_round' || type === 'aar_card') return undefined;
  if (type === 'knowledge') return row.status === 'draft' ? undefined : row.trash_title;
  if (type === 'attachment') {
    const [targetType, targetId] = trashParent(type, row)!;
    const target = await trashRow(db, user, targetType, targetId);
    return target && await historyTitle(db, user, targetType, target) !== undefined ? row.trash_title : undefined;
  }
  return row.trash_title;
}

// A repeat or a simultaneous second delete changes nothing and writes no second history row.
async function deleteItem(db: Database, user: Actor, now: string, body: JsonBody) {
  const type = trashType(body.type);
  const id = textField(body.id, 'รายการ', 100);
  const preview = optionalBoolean(body.preview, 'การดูตัวอย่าง');
  const reason = textField(body.reason, 'เหตุผล', 500, false);
  const expected = textField(body.expected, 'ผลที่ยืนยัน', 64, false);
  return db.transaction(async (tx: Transaction) => {
    await requireActor(tx, user);
    const row = await trashRow(tx, user, type, id, true) ?? await trashRow(tx, user, type, id);
    if (!row || !await trashVisible(tx, user, type, row)) notFound();
    const own = ownsTrash(user, type, row);
    if (!isManager(user) && !own) forbidden();
    if (row.deleted_at) return { id, already: true };
    // Hidden by a parent already in the trash.
    if (await trashedAncestor(tx, user, type, row)) notFound();
    await requireActor(tx, user, own ? undefined : 'manager');
    const { lines, marks } = await trashImpact(tx, user, type, row);
    const token = await planToken('trash.' + type, [{ target: id, state: [lines, marks] }]);
    const needsReason = row.creator_id !== user.id;
    if (preview) return { title: row.trash_title, type_label: trashTypes[type].label, lines, needs_reason: needsReason, expected: token };
    if (needsReason && !reason) fail(400, 'กรุณาระบุเหตุผลที่ลบ');
    if (expected !== token) fail(409, 'ข้อมูลเปลี่ยนระหว่างยืนยัน กรุณาตรวจผลกระทบอีกครั้ง');
    // The featured slot is unique per person, so a deleted card gives it up.
    if (type === 'card') await tx.prepare('UPDATE portfolio_cards_all SET featured=0 WHERE team_id=? AND id=?').bind(user.team_id, id).run();
    await markDeleted(tx, user, now, type, id, reason);
    await auditEvent(tx, user, now, 'trash.delete', id, { type: trashTypes[type].label, title: await historyTitle(tx, user, type, row), reason, role: user.role, effects: lines.join(' · ') || '-' });
    return { id };
  });
}

async function restoreBlocker(tx: Transaction, user: Actor, type: any, row: Row) {
  const above = await trashedAncestor(tx, user, type, row);
  if (above) return `กู้คืน${trashTypes[above.type].label} “${above.title}” ก่อน แล้วลองอีกครั้ง`;
  if (type === 'period' && await first(tx, `SELECT 1 FROM reporting_periods WHERE team_id=? AND site_id=? AND starts_on<=? AND ends_on>=?`,
    user.team_id, row.site_id, row.ends_on, row.starts_on)) {
    return 'กู้คืนไม่ได้ เพราะมีรอบของไซต์นี้ที่ช่วงวันทับกัน แก้ช่วงวันหรือลบรอบนั้นก่อน';
  }
  if (type === 'attachment') {
    const live = await all(tx, 'SELECT kind,file_id,url,post_id FROM attachments WHERE team_id=? AND target_kind=? AND target_id=?',
      user.team_id, row.target_kind, row.target_id);
    if (live.some((item: any) => ['kind', 'file_id', 'url', 'post_id'].every((key: string) => item[key] === row[key]))) return 'รายการนี้แนบอยู่แล้ว ไม่ต้องกู้คืน';
    if (live.length >= 10) return 'รายการปลายทางมีไฟล์และลิงก์ครบ 10 แล้ว นำออกหนึ่งรายการก่อน';
  }
  return null;
}

async function restoreItem(db: Database, user: Actor, now: string, body: JsonBody) {
  const type = trashType(body.type);
  const id = textField(body.id, 'รายการ', 100);
  return db.transaction(async (tx: Transaction) => {
    await requireActor(tx, user);
    const row = await trashRow(tx, user, type, id);
    if (!row || !await trashVisible(tx, user, type, row)) notFound();
    if (!isManager(user) && !ownsTrash(user, type, row)) forbidden();
    if (!row.deleted_at) return { id, already: true };
    const asManager = isManager(user);
    if (!asManager && !ownerMayRestore(user, now, type, row)) {
      fail(403, row.deleted_by === user.id ? `เกิน ${trashDays} วันแล้ว ติดต่อผู้ดูแลหรือหัวหน้าทีม` : 'ผู้ดูแลหรือหัวหน้าทีมเป็นผู้ลบ ติดต่อผู้ลบเพื่อกู้คืน');
    }
    await requireActor(tx, user, asManager ? 'manager' : undefined);
    const blocker = await restoreBlocker(tx, user, type, row);
    if (blocker) fail(409, blocker);
    await tx.prepare(`UPDATE ${trashTypes[type].table}_all SET deleted_at=NULL,deleted_by=NULL,deleted_role=NULL,deleted_reason=NULL WHERE team_id=? AND id=?`)
      .bind(user.team_id, id).run();
    await auditEvent(tx, user, now, 'trash.restore', id, { type: trashTypes[type].label, title: await historyTitle(tx, user, type, row), role: user.role });
    return { id };
  });
}

async function trashEntry(db: Transaction, user: Actor, now: string, type: any, row: Row, names: any) {
  const above = await trashedAncestor(db, user, type, row);
  return {
    id: row.id, type, type_label: trashTypes[type].label, title: row.trash_title,
    creator_name: names.get(row.creator_id) ?? null, deleted_at: row.deleted_at, deleted_by: row.deleted_by,
    deleted_by_name: names.get(row.deleted_by) ?? null, reason: row.deleted_reason,
    can_restore: isManager(user) || ownerMayRestore(user, now, type, row),
    blocked: above ? `กู้คืน${trashTypes[above.type].label} “${above.title}” ก่อน` : null,
  };
}

const trashNames = async (db: Transaction, team: string) => new Map((await all(db,
  'SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=?', team)).map((row: Row) => [row.id, row.display_name]));

async function listTrash(db: Transaction, user: Actor, now: string, params: any) {
  await requireActor(db, user);
  const scope = choice(params.get('scope') || 'mine', ['mine', 'team'], 'ถังขยะ');
  if (scope === 'team' && !isManager(user)) forbidden();
  const wanted = params.get('type') ? trashType(params.get('type')) : null;
  const by = textField(params.get('by'), 'ผู้ลบ', 100, false);
  const q = (textField(params.get('q'), 'คำค้น', 120, false) ?? '').toLowerCase();
  const from = params.get('from') ? bangkokDayStart(calendarDate(params.get('from'), 'วันเริ่ม')) : null;
  const to = params.get('to') ? bangkokDayEnd(calendarDate(params.get('to'), 'วันสิ้นสุด')) : null;
  const names = await trashNames(db, user.team_id);
  const found: Array<[string, Row]> = [];
  for (const [type, { table, title, creator }] of Object.entries(trashTypes)) {
    if (wanted && type !== wanted) continue;
    const rows = await all(db, `SELECT t.*,${title} AS trash_title,${creator} AS creator_id FROM ${table}_all t
      WHERE t.team_id=? AND t.deleted_at IS NOT NULL ORDER BY t.deleted_at DESC,t.id`, user.team_id);
    for (const row of rows) {
      if (scope === 'mine' && !(row.creator_id === user.id && row.deleted_by === user.id && row.deleted_at >= trashCutoff(now))) continue;
      // A member's own removed attachments need a manager; their trash lists what they can take back.
      if (scope === 'mine' && !trashTypes[type].own) continue;
      if ((by && row.deleted_by !== by) || (from && row.deleted_at < from) || (to && row.deleted_at >= to)) continue;
      if (q && !String(row.trash_title).toLowerCase().includes(q)) continue;
      if (await trashVisible(db, user, type, row)) found.push([type, row]);
    }
  }
  found.sort(([, a], [, b]) => b.deleted_at.localeCompare(a.deleted_at) || a.id.localeCompare(b.id));
  const items: Row[] = [];
  for (const [type, row] of found.slice(0, trashCap)) items.push(await trashEntry(db, user, now, type, row, names));
  return { scope, total: found.length, days: trashDays, items,
    types: Object.entries(trashTypes).filter(([, value]) => scope === 'team' || value.own).map(([value, { label }]) => ({ value, label })),
    people: [...names].map(([id, display_name]) => ({ id, display_name })) };
}

// For a direct link to something deleted: shown to managers and the owner, "not found" to everyone else.
async function trashState(db: Transaction, user: Actor, now: string, params: any) {
  await requireActor(db, user);
  const type = trashType(params.get('type'));
  const row = await trashRow(db, user, type, textField(params.get('id'), 'รายการ', 100));
  if (!row || !(isManager(user) || ownsTrash(user, type, row)) || !await trashVisible(db, user, type, row)) notFound();
  const above = row.deleted_at ? null : await trashedAncestor(db, user, type, row);
  if (!row.deleted_at && !above) notFound();
  const names = await trashNames(db, user.team_id);
  if (above) {
    const parent = await trashRow(db, user, above.type, above.id);
    return trashEntry(db, user, now, above.type, parent!, names);
  }
  return trashEntry(db, user, now, type, row, names);
}
