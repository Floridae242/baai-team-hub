// Admin Center lists. A card number and the list it opens come from the same function, so they agree.
const adminToday = (now: string) => bangkokDay(now);

// Everything a member still holds. The preview, the guard and the transfer all read this.
// A follow-up stays open until a later round of the same site reports again, however old its date.
async function heldWork(db: Transaction, team: string, memberId: string) {
  const [sites, entries, followups, proposals, requests] = await Promise.all([
    all(db, `SELECT s.id,s.site_code || ' · ' || s.name AS title FROM site_assignments a
      JOIN sites s ON s.team_id=a.team_id AND s.id=a.site_id WHERE a.team_id=? AND a.user_id=? AND s.active=1 ORDER BY s.id`, team, memberId),
    all(db, "SELECT id,title FROM topic_entries WHERE team_id=? AND owner_id=? AND status='open' ORDER BY id", team, memberId),
    all(db, `SELECT r.id,s.site_code || ' · ' || r.followup_on AS title FROM site_updates r
      JOIN reporting_periods p ON p.team_id=r.team_id AND p.id=r.period_id JOIN sites s ON s.team_id=p.team_id AND s.id=p.site_id
      WHERE r.team_id=? AND r.followup_owner_id=? AND r.followup_on IS NOT NULL AND s.active=1
        AND NOT EXISTS (SELECT 1 FROM reporting_periods q JOIN site_updates v ON v.team_id=q.team_id AND v.period_id=q.id
          WHERE q.team_id=p.team_id AND q.site_id=p.site_id AND q.starts_on>p.starts_on)
      ORDER BY r.id`, team, memberId),
    all(db, 'SELECT id,title FROM ndp_proposals WHERE team_id=? AND owner_id=? AND archived_at IS NULL ORDER BY id', team, memberId),
    all(db, "SELECT id,requester_id FROM help_requests WHERE team_id=? AND recipient_id=? AND status IN ('waiting','info','active') ORDER BY id", team, memberId),
  ]);
  return { sites, entries, followups, proposals, requests,
    count: sites.length + entries.length + followups.length + proposals.length };
}

const pickOptions = (pairs: any) => pairs.map(([value, label]: [string, string]) => ({ value, label }));
const roleNames: Record<string, any> = { member: 'สมาชิก', lead: 'หัวหน้าทีม', admin: 'ผู้ดูแล' };
const badge = (text: string, color: any = '') => [text, color];
const found = (row: Row, q: any, keys: any) => !q || keys.some((key: string) => String(row[key] ?? '').toLowerCase().includes(q));
const hrefTo = (page: any, params: any) => '#' + page + (params ? '?' + new URLSearchParams(params) : '');
const memberNames = (db: Transaction, team: string) => all(db, `SELECT u.id,u.display_name,m.active FROM memberships m JOIN users u ON u.id=m.user_id
  WHERE m.team_id=? ORDER BY u.display_name,u.id`, team);

async function memberRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT u.id,u.display_name,u.identity_subject,m.role,m.active,m.can_propose
    FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? ORDER BY u.display_name,u.id`, user.team_id);
  const result = [];
  for (const row of rows) {
    const held = await heldWork(db, user.team_id, row.id);
    if (get('role') && row.role !== get('role')) continue;
    if (get('status') && (get('status') === 'active') !== Boolean(row.active)) continue;
    if (get('filter') === 'inactive_with_work' && (row.active || !(held.count + held.requests.length))) continue;
    if (!found(row, get('q'), ['display_name', 'identity_subject'])) continue;
    result.push({
      id: row.id, title: row.display_name,
      sub: `${roleNames[row.role]} · งานที่ถืออยู่ ${held.count} รายการ · ${row.identity_subject}`,
      badges: [row.active ? badge('ใช้งาน', 'green') : badge('ปิดใช้งาน')],
      href: hrefTo('profile', row.active ? { member: row.id } : null),
      actions: row.id === user.id ? ['member.edit', 'member.transfer'] :
        ['member.edit', 'member.role', row.active ? 'member.deactivate' : 'member.activate', 'member.transfer'],
      csv: { display_name: row.display_name, role: roleNames[row.role], active: row.active ? 'ใช้งาน' : 'ปิดใช้งาน', held_work: held.count },
    });
  }
  return result;
}

const siteSelect = `SELECT s.*,c.display_name AS created_by_name,e.display_name AS updated_by_name,
  (SELECT string_agg(u.display_name,', ' ORDER BY u.display_name) FROM site_assignments a
    JOIN memberships m ON m.team_id=a.team_id AND m.user_id=a.user_id AND m.active=1 JOIN users u ON u.id=a.user_id
    WHERE a.team_id=s.team_id AND a.site_id=s.id) AS owners,
  EXISTS (SELECT 1 FROM reporting_periods p WHERE p.team_id=s.team_id AND p.site_id=s.id AND p.ends_on>=?) AS has_upcoming
  FROM sites s LEFT JOIN users c ON c.id=s.created_by LEFT JOIN users e ON e.id=s.updated_by
  WHERE s.team_id=? ORDER BY s.active DESC,s.site_code`;

async function siteRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, siteSelect, adminToday(now), user.team_id);
  return rows.filter((row: Row) => (!get('status') || (get('status') === 'active') === Boolean(row.active)) &&
    (!get('customer') || row.customer_name === get('customer')) &&
    (get('filter') !== 'no_owner' || (row.active && !row.owners)) &&
    (get('filter') !== 'no_upcoming' || (row.active && row.cadence !== 'custom' && !row.has_upcoming)) &&
    found(row, get('q'), ['site_code', 'name', 'customer_name', 'customer_code', 'owners']))
    .map((row: Row) => ({
      id: row.id, title: row.site_code + ' · ' + row.name,
      sub: [row.customer_name, 'ผู้รับผิดชอบ: ' + (row.owners || 'ยังไม่มี'),
        row.created_by_name && 'ผู้สร้าง: ' + row.created_by_name, row.updated_by_name && 'แก้ล่าสุด: ' + row.updated_by_name]
        .filter(Boolean).join(' · '),
      badges: [row.active ? badge('ใช้งาน', 'green') : badge('เก็บถาวร'), ...(row.active && !row.owners ? [badge('ไม่มีผู้รับผิดชอบ', 'orange')] : [])],
      href: hrefTo('ctc', { site: row.id }),
      actions: ['site.edit', 'site.assign', 'site.owner', 'site.customer', row.active ? 'site.archive' : 'site.restore'], trash: 'site:' + row.id,
      csv: { site_code: row.site_code, name: row.name, customer_name: row.customer_name, customer_code: row.customer_code ?? '',
        cadence: row.cadence, status: row.active ? 'ใช้งาน' : 'เก็บถาวร', owners: row.owners ?? '' },
    }));
}

async function periodRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, periodQuery + ' ORDER BY p.due_at DESC,p.id', now, user.id, user.team_id);
  const today = adminToday(now);
  // A follow-up stays open until a later round of the same site reports again.
  const followupDue = (row: Row) => Boolean(row.site_active && row.followup_on && row.followup_on < today &&
    !rows.some((other: any) => other.site_id === row.site_id && other.update_id && other.starts_on > row.starts_on));
  const states: Record<string, any> = { submitted: ['ส่งแล้ว', 'green'], pending: ['ยังไม่ส่ง', 'orange'], overdue: ['เลยกำหนด', 'red'], waived: ['ยกเว้น', 'blue'] };
  return rows.filter((row: Row) => (!get('site') || row.site_id === get('site')) && (!get('status') || row.report_status === get('status')) &&
    (get('filter') !== 'overdue' || (row.report_status === 'overdue' && row.site_active)) &&
    (get('filter') !== 'followup_due' || followupDue(row)) &&
    found(row, get('q'), ['site_code', 'site_name', 'customer_name', 'followup_owner_name']))
    .map((row: Row) => ({
      id: row.id, title: `${row.site_code} · ${row.starts_on} ถึง ${row.ends_on}`,
      sub: [row.site_name, 'กำหนดส่ง ' + adminToday(row.due_at),
        row.followup_on && `ติดตาม ${row.followup_on} (${row.followup_owner_name})`].filter(Boolean).join(' · '),
      badges: [badge(...(states[row.report_status] as [string, string])), ...(followupDue(row) ? [badge('เลยวันติดตาม', 'red')] : [])],
      href: hrefTo('ctc', { id: row.id }), actions: ['period.edit'], trash: 'period:' + row.id,
    }));
}

async function proposalRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT p.id,p.title,p.type,p.archived_at,c.display_name AS author_name,o.display_name AS owner_name,e.display_name AS updated_by_name,
      (SELECT count(*) FROM topic_entries x WHERE x.team_id=p.team_id AND x.topic_kind='ndp' AND x.topic_id=p.id AND x.type='result' AND x.status<>'archived') AS results
    FROM ndp_proposals p JOIN users c ON c.id=p.author_id LEFT JOIN users o ON o.id=p.owner_id LEFT JOIN users e ON e.id=p.updated_by
    WHERE p.team_id=? ORDER BY p.updated_at DESC,p.id`, user.team_id);
  return rows.filter((row: Row) => (!get('status') || (get('status') === 'archived') === Boolean(row.archived_at)) &&
    (!get('type') || row.type === get('type')) && found(row, get('q'), ['title', 'author_name', 'owner_name']))
    .map((row: Row) => ({
      id: row.id, title: row.title,
      sub: ['ผู้สร้าง: ' + row.author_name, 'ผู้รับผิดชอบ: ' + (row.owner_name || 'ยังไม่ระบุ'),
        row.updated_by_name && 'แก้ล่าสุด: ' + row.updated_by_name, 'ผลทดลอง ' + row.results].filter(Boolean).join(' · '),
      badges: [row.archived_at ? badge('เก็บถาวร') : badge('ใช้งาน', 'green')],
      href: hrefTo('ndp', { id: row.id }),
      actions: row.archived_at ? ['ndp.restore'] : ['ndp.owner', 'ndp.archive'], trash: 'proposal:' + row.id,
    }));
}

async function skillRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT d.id,d.title,d.status,d.priority,d.starts_on,d.ends_on,d.confirmed_at,c.display_name AS created_by_name,
      e.display_name AS updated_by_name,s.name AS site_name
    FROM skill_demands d JOIN users c ON c.id=d.created_by LEFT JOIN users e ON e.id=d.updated_by
    LEFT JOIN sites s ON s.team_id=d.team_id AND s.id=d.site_id WHERE d.team_id=? ORDER BY d.status='open' DESC,d.starts_on,d.id`, user.team_id);
  const priority: Record<string, any> = { high: 'สูง', medium: 'กลาง', low: 'ต่ำ' };
  return rows.filter((row: Row) => (!get('status') || row.status === get('status')) && (!get('priority') || row.priority === get('priority')) &&
    (get('filter') !== 'unconfirmed' || (row.status === 'open' && !row.confirmed_at)) && found(row, get('q'), ['title', 'site_name', 'created_by_name']))
    .map((row: Row) => ({
      id: row.id, title: row.title,
      sub: [`${row.starts_on} ถึง ${row.ends_on}`, 'ความต้องการ' + priority[row.priority], row.site_name,
        'ผู้เสนอ: ' + row.created_by_name, row.updated_by_name && 'แก้ล่าสุด: ' + row.updated_by_name].filter(Boolean).join(' · '),
      badges: [row.status === 'open' ? badge('เปิด', 'green') : badge('เก็บถาวร'), ...(row.status === 'open' && !row.confirmed_at ? [badge('รอยืนยันช่วง', 'orange')] : [])],
      href: hrefTo('skills', { id: row.id }),
      actions: ['skill.edit', row.status === 'open' ? 'skill.archive' : 'skill.restore'], trash: 'skill:' + row.id,
      csv: { title: row.title, status: row.status === 'open' ? 'เปิด' : 'เก็บถาวร', priority: priority[row.priority], starts_on: row.starts_on,
        ends_on: row.ends_on, site: row.site_name ?? '', confirmed: row.confirmed_at ? 'ยืนยันแล้ว' : 'รอยืนยัน', proposed_by: row.created_by_name },
    }));
}

// Who asked whom and where it stands. The title and problem stay between the two people.
async function requestRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT r.id,r.kind,r.status,r.due_on,r.created_at,a.display_name AS requester,b.display_name AS recipient
    FROM help_requests r JOIN users a ON a.id=r.requester_id JOIN users b ON b.id=r.recipient_id
    WHERE r.team_id=? ORDER BY r.created_at DESC,r.id`, user.team_id);
  const states: Record<string, any> = { waiting: 'รอตอบรับ', info: 'ขอข้อมูลเพิ่ม', active: 'กำลังช่วย', done: 'เสร็จ', declined: 'ปฏิเสธ', cancelled: 'ยกเลิก' };
  return rows.filter((row: Row) => (!get('status') || row.status === get('status')) && (get('filter') !== 'waiting' || row.status === 'waiting') &&
    found(row, get('q'), ['requester', 'recipient']))
    .map((row: Row) => ({
      id: row.id, title: `${row.requester} → ${row.recipient}`,
      sub: [row.kind === 'assign' ? 'มอบหมายงาน' : 'ขอคำปรึกษา', 'ส่งเมื่อ ' + adminToday(row.created_at), row.due_on && 'กำหนด ' + row.due_on]
        .filter(Boolean).join(' · '),
      badges: [badge(states[row.status], row.status === 'waiting' ? 'orange' : '')], actions: [],
    }));
}

// Drafts belong to their author and are not listed.
async function knowledgeRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT p.id,p.title,p.type,p.source,p.status,p.archive_reason,u.display_name AS author_name,
      (SELECT string_agg(t.name,', ' ORDER BY t.tag_key) FROM post_tags x JOIN tags t ON t.team_id=x.team_id AND t.tag_key=x.tag_key
        WHERE x.team_id=p.team_id AND x.post_id=p.id) AS tags
    FROM knowledge_posts p JOIN users u ON u.id=p.author_id
    WHERE p.team_id=? AND p.status IN ('published','archived') ORDER BY p.updated_at DESC,p.id`, user.team_id);
  return rows.filter((row: Row) => (!get('status') || row.status === get('status')) && (!get('type') || row.type === get('type')) &&
    found(row, get('q'), ['title', 'author_name', 'tags']))
    .map((row: Row) => ({
      id: row.id, title: row.title,
      sub: [knowledgeTypeNames[row.type], 'ผู้เขียน: ' + row.author_name, 'แท็ก: ' + (row.tags || '-'), row.archive_reason && 'เหตุผล: ' + row.archive_reason]
        .filter(Boolean).join(' · '),
      badges: [row.status === 'published' ? badge('เผยแพร่', 'green') : badge('จัดเก็บ')],
      href: hrefTo('knowledge', { id: row.id }),
      actions: row.status === 'published' ? ['knowledge.classify', 'knowledge.archive'] : ['knowledge.restore'], trash: 'knowledge:' + row.id,
      data: { source: row.source ?? '', tags: row.tags ?? '' },
    }));
}

async function communityRows(db: Transaction, user: Actor, now: string, get: any) {
  const [topics, replies] = await Promise.all([
    all(db, `SELECT t.id,t.title,t.status,t.pinned_at,t.hidden_at,t.hidden_reason,u.display_name AS author_name
      FROM community_topics t JOIN users u ON u.id=t.author_id WHERE t.team_id=? ORDER BY t.last_activity_at DESC,t.id`, user.team_id),
    all(db, `SELECT r.id,r.topic_id,r.body,r.hidden_at,r.hidden_reason,u.display_name AS author_name,t.title
      FROM community_replies r JOIN users u ON u.id=r.author_id JOIN community_topics t ON t.team_id=r.team_id AND t.id=r.topic_id
      WHERE r.team_id=? ORDER BY r.created_at DESC,r.id LIMIT 300`, user.team_id),
  ]);
  const replyKind = get('kind') === 'reply';
  const state = get('status');
  const wanted = (row: Row) => (!state || (state === 'hidden' ? row.hidden_at : state === 'closed' ? row.status === 'closed' : !row.hidden_at)) &&
    found(row, get('q'), ['title', 'author_name', 'body']);
  if (replyKind) {
    return replies.filter(wanted).map((row: Row) => ({
      id: row.id, title: row.body.slice(0, 80), sub: [`คำตอบของ ${row.author_name}`, 'ในหัวข้อ ' + row.title, row.hidden_reason && 'เหตุผล: ' + row.hidden_reason]
        .filter(Boolean).join(' · '),
      badges: [row.hidden_at ? badge('ซ่อนอยู่', 'red') : badge('แสดง', 'green')], href: hrefTo('community', { id: row.topic_id }),
      actions: [row.hidden_at ? 'reply.unhide' : 'reply.hide'], trash: 'reply:' + row.id,
    }));
  }
  return topics.filter(wanted).map((row: Row) => ({
    id: row.id, trash: 'topic:' + row.id, title: row.title, sub: ['ผู้ตั้ง: ' + row.author_name, row.hidden_reason && 'เหตุผล: ' + row.hidden_reason].filter(Boolean).join(' · '),
    badges: [row.hidden_at ? badge('ซ่อนอยู่', 'red') : badge('แสดง', 'green'), ...(row.status === 'closed' ? [badge('ปิดรับคำตอบ')] : []),
      ...(row.pinned_at ? [badge('ปักหมุด', 'blue')] : [])],
    href: hrefTo('community', { id: row.id }),
    actions: [row.pinned_at ? 'community.unpin' : 'community.pin', row.status === 'closed' ? 'community.open' : 'community.close',
      row.hidden_at ? 'community.unhide' : 'community.hide'],
  }));
}

const topicHref = (kind: string, id: string) => hrefTo(kind === 'site' ? 'ctc' : kind === 'ndp' ? 'ndp' : 'skills', { [kind === 'site' ? 'site' : 'id']: id });

// The page that shows the item a file is attached to.
async function useHref(db: Transaction, team: string, use: any, ownerId: any) {
  if (use.kind === 'knowledge') return hrefTo('knowledge', { id: use.id });
  if (use.kind === 'ctc') return hrefTo('ctc', { id: use.id });
  if (use.kind === 'ndp') return hrefTo('ndp', { id: use.id });
  if (use.kind === 'demand') return hrefTo('skills', { id: use.id });
  if (use.kind === 'card' || use.kind === 'portfolio') return hrefTo('learning', { member: ownerId });
  if (use.kind === 'aar') {
    const card = await first(db, 'SELECT round_id FROM aar_cards WHERE team_id=? AND id=?', team, use.id);
    return card ? hrefTo('aar-round', { id: card.round_id }) : '';
  }
  const table = use.kind === 'entry' ? 'topic_entries' : 'topic_comments';
  const row = await first(db, `SELECT topic_kind,topic_id FROM ${table} WHERE team_id=? AND id=?`, team, use.id);
  return row ? topicHref(row.topic_kind, row.topic_id) : '';
}

// Only files this admin may already open; the rest stay private and are not named.
async function fileRows(db: Transaction, user: Actor, now: string, get: any) {
  const files = await all(db, `SELECT f.id,f.owner_id,f.name,f.mime,f.size,f.created_at,u.display_name AS owner_name FROM files f
    JOIN users u ON u.id=f.owner_id WHERE f.team_id=? ORDER BY f.created_at DESC,f.id LIMIT 300`, user.team_id);
  const places: Record<string, any> = { card: 'การ์ดพอร์ต', knowledge: 'โพสต์ความรู้', ctc: 'รอบ CTC', ndp: 'ข้อเสนอ NDP', entry: 'รายการในพื้นที่ทำงาน',
    comment: 'ความคิดเห็น', demand: 'หัวข้อทักษะ', portfolio: 'พอร์ต', aar: 'การ์ด AAR' };
  const result = [];
  for (const file of files) {
    if (!found(file, get('q'), ['name', 'owner_name']) || !await fileReadable(db, user, file)) continue;
    const uses = await all(db, `SELECT target_kind AS kind,target_id AS id FROM attachments WHERE team_id=? AND file_id=?
      UNION SELECT 'card',id FROM portfolio_cards WHERE team_id=? AND cover_file_id=?
      UNION SELECT 'portfolio',user_id FROM portfolios WHERE team_id=? AND (cover_file_id=? OR avatar_file_id=?)`,
    user.team_id, file.id, user.team_id, file.id, user.team_id, file.id, file.id);
    if (get('filter') === 'unused' && uses.length) continue;
    // Link only to the items this admin may open.
    const links = new Map();
    for (const use of uses) {
      if (!await mayRead(db, user, use.kind, use.id)) continue;
      const href = await useHref(db, user.team_id, use, file.owner_id);
      if (href) links.set(href, 'เปิด' + places[use.kind]);
    }
    result.push({
      links: [...links].map(([href, label]) => ({ href, label })),
      id: file.id, title: file.name,
      sub: [`ของ ${file.owner_name}`, `${Math.max(1, Math.round(file.size / 1024))} KB`,
        uses.length ? 'ใช้ใน ' + [...new Set(uses.map((use: any) => places[use.kind]))].join(', ') : 'ยังไม่มีรายการอ้างถึง'].join(' · '),
      badges: [], href: '/api/files/' + encodeURIComponent(file.id), actions: [],
    });
  }
  return result;
}

async function portfolioRows(db: Transaction, user: Actor, now: string, get: any) {
  const rows = await all(db, `SELECT u.id,u.display_name,COALESCE(p.audience,'team') AS audience FROM memberships m JOIN users u ON u.id=m.user_id
    LEFT JOIN portfolios p ON p.team_id=m.team_id AND p.user_id=m.user_id WHERE m.team_id=? AND m.active=1 ORDER BY u.display_name,u.id`, user.team_id);
  return rows.filter((row: Row) => (!get('audience') || row.audience === get('audience')) && found(row, get('q'), ['display_name']))
    .map((row: Row) => ({
      id: row.id, title: row.display_name, sub: 'ผู้ชม: ' + (row.audience === 'team' ? 'ทั้งทีม' : 'เจ้าของและหัวหน้าทีม'),
      badges: [], href: row.audience === 'team' || row.id === user.id || user.role === 'lead' ? hrefTo('learning', { member: row.id }) : undefined,
      actions: row.audience === 'team' && row.id !== user.id ? ['portfolio.restrict'] : [],
    }));
}

// Dated work by person, read only. Changing a date happens on the source page.
async function scheduleRows(db: Transaction, user: Actor, now: string, get: any) {
  const [periods, entries, skills] = await Promise.all([
    all(db, periodQuery + ' ORDER BY p.due_at,p.id', now, user.id, user.team_id),
    listTasks(db, user),
    all(db, "SELECT id,title,starts_on,ends_on FROM skill_demands WHERE team_id=? AND status='open'", user.team_id),
  ]);
  const owners = await all(db, `SELECT a.site_id,a.user_id,u.display_name FROM site_assignments a JOIN users u ON u.id=a.user_id
    JOIN memberships m ON m.team_id=a.team_id AND m.user_id=a.user_id AND m.active=1 WHERE a.team_id=?`, user.team_id);
  const names = (list: any[]) => list.map((item: any) => item.display_name).join(', ');
  const items = [
    ...periods.filter((row: Row) => row.site_active && !row.update_id && !row.waived).map((row: Row) => {
      const who = owners.filter((owner: any) => owner.site_id === row.site_id);
      return { id: 'p-' + row.id, date: adminToday(row.due_at), title: 'ส่งรายงาน ' + row.site_code, who: names(who), ids: who.map((item: any) => item.user_id), href: hrefTo('ctc', { id: row.id }) };
    }),
    ...periods.filter((row: Row) => row.site_active && row.followup_on).map((row: Row) => ({ id: 'f-' + row.id, date: row.followup_on, title: 'ติดตามลูกค้า ' + row.site_code,
      who: row.followup_owner_name, ids: [row.followup_owner_id], href: hrefTo('ctc', { id: row.id }) })),
    ...entries.filter((row: Row) => row.due_on && row.status === 'open').map((row: Row) => ({ id: 'e-' + row.id, date: row.due_on, title: row.title, who: row.owner_name ?? '',
      ids: [row.owner_id], href: hrefTo(row.topic_kind === 'site' ? 'ctc' : row.topic_kind === 'ndp' ? 'ndp' : 'skills', { [row.topic_kind === 'site' ? 'site' : 'id']: row.topic_id }) })),
    ...skills.map((row: Row) => ({ id: 's-' + row.id, date: row.ends_on, title: 'สิ้นสุดช่วงใช้ทักษะ ' + row.title, who: 'ทั้งทีม', ids: [], href: hrefTo('skills', { id: row.id }) })),
  ];
  const from = adminToday(new Date(Date.parse(now) - 30 * 86400000).toISOString());
  return items.filter((item: any) => item.date >= from && (!get('person') || item.ids.includes(get('person'))) && found(item, get('q'), ['title', 'who']))
    .sort((a: any, b: any) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((item: any) => ({ id: item.id, title: item.title, sub: [item.date, item.who || 'ยังไม่มีผู้รับผิดชอบ'].join(' · '), badges: [], href: item.href, actions: [] }));
}

const simple = (key: string, label: any, pairs: any) => ({ key, label, options: pickOptions(pairs) });
const adminSections: Record<string, any> = {
  members: { rows: memberRows, bulk: ['member.role', 'member.deactivate'], filters: () => [
    simple('role', 'บทบาท', Object.entries(roleNames)), simple('status', 'สถานะ', [['active', 'ใช้งาน'], ['inactive', 'ปิดใช้งาน']]),
    simple('filter', 'ที่ต้องจัดการ', [['inactive_with_work', 'ปิดแล้วแต่ยังถืองาน']])] },
  sites: { rows: siteRows, bulk: ['site.owner', 'site.customer', 'site.archive'], filters: async (db: Transaction, user: Actor) => [
    simple('status', 'สถานะ', [['active', 'ใช้งาน'], ['archived', 'เก็บถาวร']]),
    simple('customer', 'ลูกค้า', (await all(db, 'SELECT DISTINCT customer_name FROM sites WHERE team_id=? ORDER BY customer_name', user.team_id))
      .map((row: Row) => [row.customer_name, row.customer_name])),
    simple('filter', 'ที่ต้องจัดการ', [['no_owner', 'ไม่มีผู้รับผิดชอบ'], ['no_upcoming', 'ยังไม่มีรอบถัดไป']])] },
  periods: { rows: periodRows, filters: async (db: Transaction, user: Actor) => [
    simple('site', 'ไซต์', (await all(db, 'SELECT id,site_code FROM sites WHERE team_id=? ORDER BY site_code', user.team_id)).map((row: Row) => [row.id, row.site_code])),
    simple('status', 'สถานะรายงาน', [['submitted', 'ส่งแล้ว'], ['pending', 'ยังไม่ส่ง'], ['overdue', 'เลยกำหนด'], ['waived', 'ยกเว้น']]),
    simple('filter', 'ที่ต้องจัดการ', [['overdue', 'เลยกำหนดส่ง'], ['followup_due', 'เลยวันติดตาม']])] },
  proposals: { rows: proposalRows, bulk: ['ndp.owner', 'ndp.archive'], filters: () => [
    simple('status', 'สถานะ', [['active', 'ใช้งาน'], ['archived', 'เก็บถาวร']]), simple('type', 'ประเภท', [['skill', 'ทักษะ'], ['technology', 'เทคโนโลยี']])] },
  skills: { rows: skillRows, bulk: ['skill.archive'], filters: () => [
    simple('status', 'สถานะ', [['open', 'เปิด'], ['closed', 'เก็บถาวร']]), simple('priority', 'ความต้องการ', [['high', 'สูง'], ['medium', 'กลาง'], ['low', 'ต่ำ']]),
    simple('filter', 'ที่ต้องจัดการ', [['unconfirmed', 'รอยืนยันช่วง']])] },
  requests: { rows: requestRows, filters: () => [
    simple('status', 'สถานะ', [['waiting', 'รอตอบรับ'], ['info', 'ขอข้อมูลเพิ่ม'], ['active', 'กำลังช่วย'], ['done', 'เสร็จ'], ['declined', 'ปฏิเสธ'], ['cancelled', 'ยกเลิก']]),
    simple('filter', 'ที่ต้องจัดการ', [['waiting', 'รอตอบรับ']])] },
  knowledge: { rows: knowledgeRows, filters: () => [
    simple('status', 'สถานะ', [['published', 'เผยแพร่'], ['archived', 'จัดเก็บ']]), simple('type', 'ประเภท', Object.entries(knowledgeTypeNames))] },
  community: { rows: communityRows, filters: () => [
    simple('kind', 'ชนิด', [['reply', 'คำตอบ']]), simple('status', 'สถานะ', [['shown', 'แสดง'], ['hidden', 'ซ่อน'], ['closed', 'ปิดรับคำตอบ']])] },
  files: { rows: fileRows, filters: () => [simple('filter', 'การใช้งาน', [['unused', 'ยังไม่มีรายการอ้างถึง']])] },
  portfolios: { rows: portfolioRows, filters: () => [simple('audience', 'ผู้ชม', [['team', 'ทั้งทีม'], ['lead', 'เจ้าของและหัวหน้าทีม']])] },
  schedule: { rows: scheduleRows, filters: async (db: Transaction, user: Actor) => [
    simple('person', 'คน', (await memberNames(db, user.team_id)).filter((row: Row) => row.active).map((row: Row) => [row.id, row.display_name]))] },
};

// Sections about people are for the admin; the rest is content both managers look after.
const adminOnlySections = ['members'];
const maySee = (user: Actor, section: any) => user.role === 'admin' || !adminOnlySections.includes(section);

async function adminRowsOf(db: Transaction, user: Actor, now: string, section: any, params: any) {
  if (!Object.hasOwn(adminSections, section)) notFound();
  if (!maySee(user, section)) forbidden();
  const get = (key: string) => {
    const value = textField(params.get(key), 'ตัวกรอง', 120, false) ?? '';
    return key === 'q' ? value.toLowerCase() : value;
  };
  return adminSections[section].rows(db, user, now, get);
}

async function adminList(db: Transaction, user: Actor, now: string, params: any) {
  const section = params.get('section') || '';
  const rows = await adminRowsOf(db, user, now, section, params);
  const members = (await memberNames(db, user.team_id)).filter((row: Row) => row.active).map((row: Row) => ({ id: row.id, display_name: row.display_name }));
  return { section, total: rows.length, rows: rows.slice(0, 300).map(({ csv, ...row }: Row) => row), members,
    filters: await adminSections[section].filters(db, user), bulk: adminSections[section].bulk ?? [] };
}

// What needs attention, each with the list filter that shows exactly those items.
const attentionCards = [
  { key: 'site_no_owner', label: 'ไซต์ที่ไม่มีผู้รับผิดชอบ', section: 'sites', filter: 'no_owner' },
  { key: 'period_overdue', label: 'รอบรายงานเลยกำหนด', section: 'periods', filter: 'overdue' },
  { key: 'followup_due', label: 'การติดตามลูกค้าที่เลยวัน', section: 'periods', filter: 'followup_due' },
  { key: 'site_no_upcoming', label: 'ไซต์ที่ยังไม่มีรอบถัดไป', section: 'sites', filter: 'no_upcoming' },
  { key: 'request_waiting', label: 'คำขอช่วยงานที่รอตอบรับ', section: 'requests', filter: 'waiting' },
  { key: 'skill_unconfirmed', label: 'ทักษะที่รอยืนยันช่วง', section: 'skills', filter: 'unconfirmed' },
  { key: 'inactive_holding', label: 'สมาชิกที่ปิดแล้วแต่ยังถืองาน', section: 'members', filter: 'inactive_with_work' },
];

async function adminOverview(db: Transaction, user: Actor, now: string, env: Env) {
  const cards = [];
  for (const card of attentionCards.filter((item: any) => maySee(user, item.section))) {
    const rows = await adminRowsOf(db, user, now, card.section, new URLSearchParams({ filter: card.filter }));
    if (rows.length) cards.push({ ...card, count: rows.length });
  }
  return { cards, checked_at: now, status: user.role === 'admin' ? await systemStatus(db, now, env) : null };
}

// One box over everything the admin may open. Drafts and private requests are not searched.
async function adminSearch(db: Transaction, user: Actor, now: string, params: any) {
  const q = textField(params.get('q'), 'คำค้น', 120);
  const groups = [];
  for (const [section, label] of [['members', 'สมาชิก'], ['sites', 'ไซต์'], ['proposals', 'ข้อเสนอ NDP'], ['skills', 'ทักษะ'], ['knowledge', 'โพสต์'], ['community', 'ชุมชน']].filter(([name]) => maySee(user, name))) {
    const rows = await adminRowsOf(db, user, now, section, new URLSearchParams({ q }));
    if (rows.length) groups.push({ section, label, total: rows.length, rows: rows.slice(0, 5).map(({ id, title, sub, href }: Row) => ({ id, title, sub, href })) });
  }
  const records = await all(db, `SELECT e.id,e.title,e.topic_kind,e.topic_id FROM topic_entries e
    WHERE e.team_id=? AND e.status<>'archived' AND strpos(lower(e.title || ' ' || COALESCE(e.body,'')),lower(?::text COLLATE "C"))>0
    ORDER BY e.updated_at DESC,e.id LIMIT 6`, user.team_id, q);
  if (records.length) {
    groups.push({ label: 'บันทึกในพื้นที่ทำงาน', total: records.length, rows: records.map((row: Row) => ({ id: row.id, title: row.title, sub: '',
      href: row.topic_kind === 'site' ? hrefTo('ctc', { site: row.topic_id }) : hrefTo(row.topic_kind === 'ndp' ? 'ndp' : 'skills', { id: row.topic_id }) })) });
  }
  return { q, groups };
}
