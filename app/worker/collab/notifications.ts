// Notices keep only what they point at; titles are read when shown, under the reader's access.
const noticeTypes = ['mention', 'reply', 'assigned', 'due', 'topic', 'help', 'applied', 'flag', 'award'];
// When one event concerns a person in two ways, the more direct one is sent.
const noticeRank = Object.fromEntries(noticeTypes.map((type, index) => [type, index]));

// A member's own choice wins; until they make one, the team default applies.
async function mutedTypes(db: Transaction, team: string, member: string): Promise<string[]> {
  const mine = await first(db, 'SELECT muted FROM notification_settings WHERE team_id=? AND user_id=?', team, member);
  if (mine) return JSON.parse(mine.muted);
  const shared = await first(db, "SELECT value FROM team_settings WHERE team_id=? AND setting_key='notification_defaults'", team);
  return shared ? JSON.parse(shared.value).muted : [];
}

async function notify(tx: Transaction, user: Actor & { noticeFailed?: boolean; notices?: Set<string> }, now: string, list: Array<Array<string | null | undefined | false>>, target: { kind: string; id: string; anchor?: string }): Promise<void> {
  const wanted = new Map<string, string>();
  for (const [recipient, type] of list) {
    if (!recipient || recipient === user.id) continue;
    const old = wanted.get(recipient);
    if (!old || noticeRank[type as string]! < noticeRank[old]!) wanted.set(recipient as string, type as string);
  }
  try {
    await sendNotices(tx, user, now, wanted, target);
  } catch (error) {
    user.noticeFailed = true;
    throw error;
  }
}

async function sendNotices(tx: Transaction, user: Actor & { notices?: Set<string> }, now: string, wanted: Map<string, string>, target: { kind: string; id: string; anchor?: string }): Promise<void> {
  for (const [recipient, type] of wanted) {
    if ((await mutedTypes(tx, user.team_id, recipient)).includes(type)) continue;
    // Followed-topic updates collapse per topic; direct notices stay per item.
    const group = type === 'topic' ? `topic:${target.kind}:${target.id}` : `${type}:${target.anchor ?? target.id}`;
    await tx.prepare(`INSERT INTO notifications(id,team_id,user_id,type,topic_kind,topic_id,anchor,actor_id,group_key,created_at)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1)
      ON CONFLICT(team_id,user_id,group_key) WHERE read_at IS NULL DO UPDATE
        SET events=notifications.events+1,anchor=excluded.anchor,actor_id=excluded.actor_id,created_at=excluded.created_at`)
      .bind(crypto.randomUUID(), user.team_id, recipient, type, target.kind, target.id, target.anchor ?? null, user.id, group, now,
        user.team_id, recipient).run();
    // A set, so a retried transaction does not count the same notice twice.
    (user.notices ??= new Set()).add(recipient + '|' + group);
  }
}

// A moved report deadline matters to whoever looks after the site.
async function notifyDeadline(tx: Transaction, user: Actor, now: string, siteId: string, periodId: string): Promise<void> {
  const assignees = await all(tx, 'SELECT user_id FROM site_assignments WHERE team_id=? AND site_id=?', user.team_id, siteId);
  await notify(tx, user, now, assignees.map((row) => [row.user_id, 'due']), { kind: 'site', id: siteId, anchor: 'p-' + periodId });
}

// One statement for the whole page. Each title is joined under the reader's team, and a help request only
// when the reader is one of its two people, so a notice whose target they may not read has no title.
const noticeList = `
  SELECT n.id,n.type,n.topic_kind,n.topic_id,n.anchor,n.events,n.created_at,n.read_at,u.display_name AS actor_name,
    CASE n.topic_kind WHEN 'site' THEN s.site_code || ' · ' || s.name WHEN 'ndp' THEN p.title
      WHEN 'skill' THEN d.title WHEN 'knowledge' THEN k.title
      WHEN 'achievement' THEN CASE WHEN w.points > 0 THEN '+' || w.points || ' แต้ม · ' || w.reason ELSE w.reason END ELSE h.title END AS title,
    h.recipient_id
  FROM (SELECT * FROM notifications WHERE team_id=? AND user_id=? ORDER BY created_at DESC,id LIMIT 100) n
  JOIN users u ON u.id=n.actor_id
  LEFT JOIN sites s ON n.topic_kind='site' AND s.team_id=n.team_id AND s.id=n.topic_id
  LEFT JOIN ndp_proposals p ON n.topic_kind='ndp' AND p.team_id=n.team_id AND p.id=n.topic_id
  LEFT JOIN skill_demands d ON n.topic_kind='skill' AND d.team_id=n.team_id AND d.id=n.topic_id
  LEFT JOIN knowledge_posts k ON n.topic_kind='knowledge' AND k.team_id=n.team_id AND k.id=n.topic_id AND k.author_id=n.user_id
  LEFT JOIN achievement_awards w ON n.topic_kind='achievement' AND w.team_id=n.team_id AND w.id=n.topic_id AND w.user_id=n.user_id
  LEFT JOIN help_requests h ON n.topic_kind='help' AND h.team_id=n.team_id AND h.id=n.topic_id
    AND (h.requester_id=n.user_id OR h.recipient_id=n.user_id)
  ORDER BY n.created_at DESC,n.id`;

async function listNotifications(db: Transaction, user: Actor): Promise<Row> {
  await requireActor(db, user);
  const [rows, muted] = await Promise.all([
    all(db, noticeList, user.team_id, user.id),
    mutedTypes(db, user.team_id, user.id),
  ]);
  const items = rows.filter((row) => row.title !== null)
    // Readers who applied or flagged a post stay unnamed.
    .map(({ recipient_id, ...row }) => ({ ...row, actor_name: row.type === 'award' ? 'Hub' : row.type === 'applied' || row.type === 'flag' ? 'ผู้อ่าน' : row.actor_name,
      received: recipient_id === user.id }));
  return { items, muted };
}

const unreadCount = async (db: Transaction, user: Actor): Promise<number> => Number((await first(db,
  `SELECT count(*) AS total FROM notifications n WHERE n.team_id=? AND n.user_id=? AND n.read_at IS NULL
    AND CASE n.topic_kind WHEN 'site' THEN EXISTS (SELECT 1 FROM sites t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      WHEN 'ndp' THEN EXISTS (SELECT 1 FROM ndp_proposals t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      WHEN 'skill' THEN EXISTS (SELECT 1 FROM skill_demands t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      WHEN 'knowledge' THEN EXISTS (SELECT 1 FROM knowledge_posts t WHERE t.team_id=n.team_id AND t.id=n.topic_id AND t.author_id=n.user_id)
      WHEN 'achievement' THEN EXISTS (SELECT 1 FROM achievement_awards t WHERE t.team_id=n.team_id AND t.id=n.topic_id AND t.user_id=n.user_id)
      ELSE TRUE END`, user.team_id, user.id))!.total);

async function writeNotifications(db: Transaction, user: Actor, now: string, operation: string, body: JsonBody): Promise<Row> {
  await requireActor(db, user);
  const mine = [user.team_id, user.id];
  if (operation === 'read') {
    const id = textField(body.id, 'การแจ้งเตือน', 100, false);
    await db.prepare(`UPDATE notifications SET read_at=? WHERE team_id=? AND user_id=? AND read_at IS NULL AND (?::text IS NULL OR id=?)`)
      .bind(now, ...mine, id, id).run();
  } else if (operation === 'clear') {
    await db.prepare('DELETE FROM notifications WHERE team_id=? AND user_id=? AND read_at IS NOT NULL').bind(...mine).run();
  } else if (operation === 'settings') {
    const muted = noticeTypes.filter((type) => body['on_' + type] === false);
    await db.prepare(`INSERT INTO notification_settings(team_id,user_id,muted) VALUES (?,?,?)
      ON CONFLICT(team_id,user_id) DO UPDATE SET muted=excluded.muted`).bind(...mine, JSON.stringify(muted)).run();
  } else notFound();
  return { ok: true };
}
