// Notices keep only what they point at; titles are read when shown, under the reader's access.
const noticeTypes = ['mention', 'reply', 'assigned', 'due', 'topic', 'help'];
// When one event concerns a person in two ways, the more direct one is sent.
const noticeRank = Object.fromEntries(noticeTypes.map((type, index) => [type, index]));

// A member's own choice wins; until they make one, the team default applies.
async function mutedTypes(db, team, member) {
  const mine = await first(db, 'SELECT muted FROM notification_settings WHERE team_id=? AND user_id=?', team, member);
  if (mine) return JSON.parse(mine.muted);
  const shared = await first(db, "SELECT value FROM team_settings WHERE team_id=? AND setting_key='notification_defaults'", team);
  return shared ? JSON.parse(shared.value).muted : [];
}

async function notify(tx, user, now, list, target) {
  const wanted = new Map();
  for (const [recipient, type] of list) {
    if (!recipient || recipient === user.id) continue;
    const old = wanted.get(recipient);
    if (!old || noticeRank[type] < noticeRank[old]) wanted.set(recipient, type);
  }
  try {
    await sendNotices(tx, user, now, wanted, target);
  } catch (error) {
    user.noticeFailed = true;
    throw error;
  }
}

async function sendNotices(tx, user, now, wanted, target) {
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
async function notifyDeadline(tx, user, now, siteId, periodId) {
  const assignees = await all(tx, 'SELECT user_id FROM site_assignments WHERE team_id=? AND site_id=?', user.team_id, siteId);
  await notify(tx, user, now, assignees.map((row) => [row.user_id, 'due']), { kind: 'site', id: siteId, anchor: 'p-' + periodId });
}

const noticeTitles = {
  site: "SELECT site_code || ' · ' || name AS title FROM sites WHERE team_id=? AND id=?",
  ndp: 'SELECT title FROM ndp_proposals WHERE team_id=? AND id=?',
  skill: 'SELECT title FROM skill_demands WHERE team_id=? AND id=?',
};

async function noticeTitle(db, user, row) {
  const found = row.topic_kind === 'help' ?
    await first(db, 'SELECT title,recipient_id FROM help_requests WHERE team_id=? AND id=? AND (requester_id=? OR recipient_id=?)',
      user.team_id, row.topic_id, user.id, user.id) :
    await first(db, noticeTitles[row.topic_kind], user.team_id, row.topic_id);
  return found && { title: found.title, received: found.recipient_id === user.id };
}

async function listNotifications(db, user) {
  await requireActor(db, user);
  const [rows, muted] = await Promise.all([
    all(db, `SELECT n.id,n.type,n.topic_kind,n.topic_id,n.anchor,n.events,n.created_at,n.read_at,u.display_name AS actor_name
      FROM notifications n JOIN users u ON u.id=n.actor_id WHERE n.team_id=? AND n.user_id=?
      ORDER BY n.created_at DESC,n.id LIMIT 100`, user.team_id, user.id),
    mutedTypes(db, user.team_id, user.id),
  ]);
  const items = [];
  for (const row of rows) {
    const found = await noticeTitle(db, user, row);
    if (found) items.push({ ...row, ...found });
  }
  return { items, muted };
}

const unreadCount = async (db, user) => Number((await first(db,
  `SELECT count(*) AS total FROM notifications n WHERE n.team_id=? AND n.user_id=? AND n.read_at IS NULL
    AND CASE n.topic_kind WHEN 'site' THEN EXISTS (SELECT 1 FROM sites t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      WHEN 'ndp' THEN EXISTS (SELECT 1 FROM ndp_proposals t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      WHEN 'skill' THEN EXISTS (SELECT 1 FROM skill_demands t WHERE t.team_id=n.team_id AND t.id=n.topic_id)
      ELSE TRUE END`, user.team_id, user.id)).total);

async function writeNotifications(db, user, now, operation, body) {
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
