// Evidence on any item: uploaded files, outside links and Hub posts, under that item's own rules.
const evidenceKinds = ['card', 'knowledge', 'ctc', 'ndp', 'entry', 'comment', 'demand', 'aar'];
const evidenceLimit = 10;
const postVisibleTo = `(k.status='published' OR (k.status='draft' AND k.author_id=?))`;

// Portfolios keep their existing audience: the owner, and the team lead for active members.
async function portfolioAudience(db: Transaction, user: Actor, ownerId: any) {
  if (ownerId === user.id) return true;
  // Published portfolios are open to the team; the owner may narrow theirs to the lead.
  return Boolean(await first(db, `SELECT 1 FROM memberships m LEFT JOIN portfolios p ON p.team_id=m.team_id AND p.user_id=m.user_id
    WHERE m.team_id=? AND m.user_id=? AND m.active=1 AND (COALESCE(p.audience,'team')='team' OR ?='lead')`, user.team_id, ownerId, user.role));
}

async function mayRead(db: Transaction, user: Actor, kind: string, id: string) {
  const team = user.team_id;
  if (kind === 'portfolio') return portfolioAudience(db, user, id);
  if (kind === 'aar') return aarCardVisible(db, user, id);
  if (kind === 'card') {
    const card = await first(db, 'SELECT user_id,hidden FROM portfolio_cards WHERE team_id=? AND id=?', team, id);
    return Boolean(card) && (card!.user_id === user.id || (!card!.hidden && await portfolioAudience(db, user, card!.user_id)));
  }
  if (kind === 'knowledge') {
    const post = await first(db, 'SELECT status,author_id FROM knowledge_posts WHERE team_id=? AND id=?', team, id);
    return Boolean(post) && (post!.status === 'published' || (post!.status === 'draft' && post!.author_id === user.id) ||
      (post!.status === 'archived' && isManager(user)));
  }
  const table = { ctc: 'reporting_periods', ndp: 'ndp_proposals', entry: 'topic_entries', comment: 'topic_comments', demand: 'skill_demands' }[kind];
  return Boolean(await first(db, `SELECT 1 FROM ${table} WHERE team_id=? AND id=?`, team, id));
}

async function mayEdit(db: Transaction, user: Actor, kind: string, id: string) {
  const team = user.team_id;
  if (kind === 'card') {
    return Boolean(await first(db, 'SELECT 1 FROM portfolio_cards WHERE team_id=? AND id=? AND user_id=?', team, id, user.id));
  }
  if (kind === 'knowledge') {
    return Boolean(await first(db, `SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND status<>'archived'
      AND (author_id=? OR (status='published' AND ?::int=1))`, team, id, user.id, isManager(user) ? 1 : 0));
  }
  if (kind === 'aar') {
    return await aarCardVisible(db, user, id) && Boolean(await first(db, 'SELECT 1 FROM aar_cards WHERE team_id=? AND id=? AND author_id=?', team, id, user.id));
  }
  if (kind === 'ctc') return Boolean((await readItem(db, user, new Date().toISOString(), 'periods', id)).can_edit);
  // Shared items: every member may add to them. Comment files belong to the comment's author.
  if (kind === 'comment') {
    return Boolean(await first(db, 'SELECT 1 FROM topic_comments WHERE team_id=? AND id=? AND author_id=?', team, id, user.id));
  }
  if (kind === 'ndp' && !(user.team_open || user.can_propose || isManager(user))) return false;
  if (kind === 'ndp' && await first(db, 'SELECT 1 FROM ndp_proposals WHERE team_id=? AND id=? AND archived_at IS NOT NULL', team, id)) return false;
  return mayRead(db, user, kind, id);
}

// A Hub post the viewer may not open is left out entirely, title included.
async function listEvidence(db: Transaction, user: Actor, kind: string, ids: any) {
  if (!ids.length) return [];
  return all(db, `
    SELECT a.id,a.target_id,a.kind,a.file_id,a.url,a.post_id,a.label,a.note,
      f.name AS file_name,f.mime,f.size,k.title AS post_title,k.type AS post_type
      ,CASE WHEN a.file_id IS NULL THEN 0 ELSE (SELECT count(*) FROM attachments o WHERE o.team_id=a.team_id AND o.file_id=a.file_id AND o.id<>a.id) END AS other_refs
    FROM attachments a
    LEFT JOIN files f ON f.team_id=a.team_id AND f.id=a.file_id
    LEFT JOIN knowledge_posts k ON k.team_id=a.team_id AND k.id=a.post_id AND ${postVisibleTo}
    WHERE a.team_id=? AND a.target_kind=? AND a.target_id IN (SELECT value FROM json_array_elements_text(?::json))
      AND (a.kind<>'hub' OR k.id IS NOT NULL)
    ORDER BY a.target_id,a.position`, user.id, user.team_id, kind, JSON.stringify(ids));
}

function evidenceInput(value: unknown) {
  if (!Array.isArray(value) || value.length > evidenceLimit) fail(400, `แนบหลักฐานได้ไม่เกิน ${evidenceLimit} รายการ`);
  return value.map((item) => {
    const kind = choice(item?.kind, ['file', 'link', 'hub'], 'ชนิดหลักฐาน');
    const url = kind === 'link' ? safeLink(item.url) : null;
    if (kind === 'link' && !url) fail(400, 'กรุณาใส่ลิงก์หลักฐาน');
    return {
      kind,
      url,
      file_id: kind === 'file' ? textField(item.file_id, 'ไฟล์', 100) : null,
      post_id: kind === 'hub' ? textField(item.post_id, 'รายการใน Hub', 100) : null,
      label: textField(item.label, 'ชื่อที่แสดง', 150, false),
      note: textField(item.note, 'คำอธิบาย', 300, false),
    };
  });
}

// Runs inside the caller's transaction. Only your own uploads, or files already on this item, can be attached.
async function replaceEvidence(tx: Transaction, user: Actor, now: string, kind: string, targetId: string, items: any) {
  const team = user.team_id;
  const current = await all(tx, `SELECT kind,file_id,url,post_id,created_by,created_at FROM attachments
    WHERE team_id=? AND target_kind=? AND target_id=?`, team, kind, targetId);
  const keyOf = (row: Row): string => [row.kind, row.file_id, row.url, row.post_id].join('|');
  const kept = new Set(items.map(keyOf));
  // Only whoever attached something, or a lead or admin, may take it off a shared item.
  const mayRemoveOthers = isManager(user);
  for (const row of current) {
    if (mayRemoveOthers || row.created_by === user.id || kept.has(keyOf(row))) continue;
    const visible = !row.post_id || await first(tx, `SELECT 1 FROM knowledge_posts k WHERE k.team_id=? AND k.id=? AND ${postVisibleTo}`,
      team, row.post_id, user.id);
    if (visible) fail(403, 'เอาออกได้เฉพาะไฟล์หรือลิงก์ที่คุณแนบเอง');
  }
  const origin = new Map(current.map((row) => [keyOf(row), row]));
  for (const item of items) {
    if (item.file_id && !current.some((row) => row.file_id === item.file_id) &&
        !await first(tx, 'SELECT 1 FROM files WHERE team_id=? AND id=? AND owner_id=?', team, item.file_id, user.id)) {
      fail(400, 'ไม่พบไฟล์ที่เลือก กรุณาอัปโหลดอีกครั้ง');
    }
    if (item.post_id && !current.some((row) => row.post_id === item.post_id) &&
        !await first(tx, `SELECT 1 FROM knowledge_posts k WHERE k.team_id=? AND k.id=? AND ${postVisibleTo}`, team, item.post_id, user.id)) {
      fail(400, 'ไม่พบรายการใน Hub ที่เลือก');
    }
  }
  // Hub entries this person cannot open were never shown to them, so saving must not remove them.
  const unseen = `kind='hub' AND NOT EXISTS (SELECT 1 FROM knowledge_posts k
    WHERE k.team_id=attachments.team_id AND k.id=attachments.post_id AND ${postVisibleTo})`;
  // What was taken off goes to the trash; what stays is rewritten in its new order.
  const shown = await all(tx, `SELECT id,kind,file_id,url,post_id,label FROM attachments
    WHERE team_id=? AND target_kind=? AND target_id=? AND NOT (${unseen})`, team, kind, targetId, user.id);
  const named = kind !== 'card' && kind !== 'aar' && !(kind === 'knowledge' &&
    await first(tx, "SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND status='draft'", team, targetId));
  for (const row of shown.filter((item) => !kept.has(keyOf(item)))) {
    await markDeleted(tx, user, now, 'attachment', row.id, null);
    await auditEvent(tx, user, now, 'trash.delete', row.id, { type: (trashTypes.attachment as any).label, title: named ? row.label || 'ไฟล์หรือลิงก์แนบ' : undefined, role: user.role });
  }
  // The limit counts what the item will hold, including what this person cannot see and so keeps.
  const hidden = await first(tx, `SELECT count(*) AS total FROM attachments WHERE team_id=? AND target_kind=? AND target_id=? AND ${unseen}`,
    team, kind, targetId, user.id);
  if (items.length && Number(hidden!.total) + items.length > evidenceLimit) {
    fail(400, `รายการนี้มีไฟล์และลิงก์ที่คุณไม่มีสิทธิ์เห็นอยู่ด้วย แนบได้อีกรวมไม่เกิน ${Math.max(0, evidenceLimit - Number(hidden!.total))} รายการ`);
  }
  await tx.prepare(`DELETE FROM attachments WHERE team_id=? AND target_kind=? AND target_id=? AND NOT (${unseen})`)
    .bind(team, kind, targetId, user.id).run();
  for (const [position, item] of items.entries()) {
    await tx.prepare(`INSERT INTO attachments(id,team_id,target_kind,target_id,kind,file_id,url,post_id,label,note,position,created_by,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(), team, kind, targetId, item.kind, item.file_id, item.url, item.post_id,
        item.label, item.note, position, origin.get(keyOf(item))?.created_by ?? user.id, origin.get(keyOf(item))?.created_at ?? now).run();
  }
}

async function readEvidence(db: Transaction, user: Actor, kind: string, id: string) {
  await requireActor(db, user);
  if (!evidenceKinds.includes(kind) || !await mayRead(db, user, kind, id)) notFound();
  return { items: await listEvidence(db, user, kind, [id]), can_edit: await mayEdit(db, user, kind, id) };
}

// `expected` is the list the editor opened with; a different list means someone else saved first.
async function saveEvidence(db: Database, user: Actor, now: string, kind: string, id: string, body: JsonBody) {
  if (!['knowledge', 'ctc', 'ndp', 'demand'].includes(kind)) notFound();
  const items = evidenceInput(body.items);
  const expected = Array.isArray(body.expected) ? body.expected.map(String).sort().join() : null;
  await db.transaction(async (tx) => {
    await requireActor(tx, user);
    if (!await mayRead(tx, user, kind, id)) notFound();
    if (!await mayEdit(tx, user, kind, id)) forbidden();
    const seen = (await listEvidence(tx, user, kind, [id])).map((row) => row.id).sort().join();
    if (expected !== seen) conflict();
    await replaceEvidence(tx, user, now, kind, id, items);
  });
  return { id };
}
