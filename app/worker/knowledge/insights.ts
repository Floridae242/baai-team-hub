// Read-only summaries. Each uses the same membership or role check as the list it summarises.
const publishedMonth = "to_char(p.published_at::timestamptz AT TIME ZONE 'Asia/Bangkok','YYYY-MM')";

async function knowledgeTopics(db: Transaction, user: Actor): Promise<Row> {
  await requireActor(db, user);
  const rows = await all(db, `
    SELECT tag.name,p.type,COUNT(*) AS total
    FROM knowledge_posts p JOIN post_tags pt ON pt.team_id=p.team_id AND pt.post_id=p.id
    JOIN tags tag ON tag.team_id=pt.team_id AND tag.tag_key=pt.tag_key
    WHERE p.team_id=? AND p.status='published' AND ${actorAllowed()}
    GROUP BY tag.name,p.type`, user.team_id, ...actorBindings(user));
  return { topics: topicTotals(rows) };
}

function topicTotals(rows: Row[]): Row[] {
  return [...new Set(rows.map((row) => row.name))].map((tag) => {
    const by_type = Object.fromEntries(knowledgeTypes.map((type) =>
      [type, rows.filter((row) => row.name === tag && row.type === type).reduce((sum, row) => sum + row.total, 0)]));
    return { tag, by_type, total: Object.values(by_type).reduce((sum, count) => sum + count, 0) };
  }).sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag, 'th'));
}

async function knowledgeMonthly(db: Transaction, user: Actor, params: URLSearchParams, now: string): Promise<Row> {
  if (!['lead', 'admin'].includes(user.role)) forbidden();
  const last = contributionMonth(params.get('to'), now);
  const [year, month] = last.split('-').map(Number);
  const months = Array.from({ length: 6 }, (_, index) => new Date(Date.UTC(year!, month! - 6 + index, 1)).toISOString().slice(0, 7));
  const rows = await all(db, `
    SELECT ${publishedMonth} AS month,p.type,COUNT(*) AS total FROM knowledge_posts p
    WHERE p.team_id=? AND p.status='published' AND ${publishedMonth} BETWEEN ? AND ? AND ${actorAllowed(user.role)}
    GROUP BY 1,2`, user.team_id, months[0], last, ...actorBindings(user, user.role));
  const tagRows = await all(db, `
    SELECT tag.name,p.type,COUNT(*) AS total
    FROM knowledge_posts p JOIN post_tags pt ON pt.team_id=p.team_id AND pt.post_id=p.id
    JOIN tags tag ON tag.team_id=pt.team_id AND tag.tag_key=pt.tag_key
    WHERE p.team_id=? AND p.status='published' AND ${publishedMonth} BETWEEN ? AND ? AND ${actorAllowed(user.role)}
    GROUP BY tag.name,p.type`, user.team_id, months[0], last, ...actorBindings(user, user.role));
  return {
    from: months[0], to: last, tags: topicTotals(tagRows).slice(0, 8),
    months: months.map((key) => {
      const by_type = Object.fromEntries(knowledgeTypes.map((type) =>
        [type, rows.find((row) => row.month === key && row.type === type)?.total ?? 0]));
      return { month: key, by_type, total: Object.values(by_type).reduce((sum, count) => sum + count, 0) };
    }),
  };
}

// Follows the portfolio rule: your own, or any active member's for the team lead.
async function learningTimeline(db: Transaction, user: Actor, params: URLSearchParams): Promise<Row> {
  await requireActor(db, user);
  const member = textField(params.get('member'), 'รหัสสมาชิก', 100, false) ?? user.id;
  if (member !== user.id) {
    if (user.role !== 'lead') forbidden();
    await requireActor(db, user, 'lead');
    if (!await first(db, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', user.team_id, member)) notFound();
  }
  const [posts, records] = await Promise.all([
    all(db, `SELECT p.id,p.type,p.title,p.published_at,(${knowledgeTags})::text AS tags FROM knowledge_posts p
      WHERE p.team_id=? AND p.author_id=? AND p.status='published' ORDER BY p.published_at DESC,p.id LIMIT 200`, user.team_id, member),
    all(db, `SELECT ${learningColumns} FROM learning_records r
      WHERE r.team_id=? AND r.user_id=? ORDER BY r.completed_on DESC,r.id LIMIT 200`, user.team_id, member),
  ]);
  return { member, records, posts: posts.map((post) => ({ ...post, tags: JSON.parse(post.tags) })) };
}

// Level spread and latest assessment date, added to the lead's own view of the demands.
async function withLevelSpread(db: Transaction, user: Actor, demands: Row[]): Promise<Row[]> {
  if (user.role !== 'lead') return demands;
  const rows = await all(db, `
    SELECT a.demand_id,a.level,COUNT(*) AS total,max(a.updated_at) AS latest
    FROM skill_assessments a JOIN memberships m ON m.team_id=a.team_id AND m.user_id=a.user_id AND m.active=1
    WHERE a.team_id=? AND ${actorAllowed('lead')} GROUP BY a.demand_id,a.level`, user.team_id, ...actorBindings(user, 'lead'));
  return demands.map((demand) => {
    const mine = rows.filter((row) => row.demand_id === demand.id);
    return {
      ...demand,
      levels: [0, 1, 2, 3, 4, 5].map((level) => mine.find((row) => row.level === level)?.total ?? 0),
      last_assessed_at: mine.map((row) => row.latest).sort().at(-1) ?? null,
    };
  });
}
