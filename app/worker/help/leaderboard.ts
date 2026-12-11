// Sharing leaderboard. Nothing is stored per point: it is counted from what exists now,
// so editing or resending can never add a second point.
const scoreKinds = ['aar', 'poc', 'research', 'insight', 'solution', 'applied'];
// `applied` (a colleague marked your lesson applied) starts at 0, so nothing changes until the team sets a weight.
const defaultWeights: Record<string, number> = { aar: 3, poc: 3, research: 2, insight: 1, solution: 2, applied: 0 };
// Versions saved before a kind existed get that kind's default.
const withDefaults = (version: any) => ({ ...version, weights: { ...defaultWeights, ...version.weights } });
const shiftDate = (date: string, days: number) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);

function roundDates(period: any, back: any, today: any) {
  if (period === 'week') {
    const monday = shiftDate(today, -((new Date(today).getUTCDay() + 6) % 7) - back * 7);
    return { start: monday, end: shiftDate(monday, 6) };
  }
  const [year, month] = today.split('-').map(Number);
  const day = (offset: number) => new Date(Date.UTC(year, month - 1 - back + offset, offset ? 0 : 1)).toISOString().slice(0, 10);
  return { start: day(0), end: day(1) };
}

async function scoreSetting(db: Transaction, team: string) {
  const row = await first(db, "SELECT value,updated_at FROM team_settings WHERE team_id=? AND setting_key='leaderboard'", team);
  return row ? { ...JSON.parse(row.value), updated_at: row.updated_at } : { enabled: true, versions: [], updated_at: null };
}

// A change counts for rounds that start after the day it was made.
const rulesFor = (setting: any, start: string) => withDefaults(setting.versions.filter((version: any) => version.from <= start).at(-1) ?? { from: null, weights: defaultWeights });

// How many finished rounds can be opened; the page stops offering older ones there.
const oldestRound = 52;

async function readLeaderboard(db: Transaction, user: Actor, now: string, params: URLSearchParams) {
  await requireActor(db, user);
  const period = choice(params.get('period') || 'week', ['week', 'month'], 'ช่วงเวลา');
  const back = Number(params.get('back') || 0);
  if (!Number.isInteger(back) || back < 0 || back > oldestRound) fail(400, 'รอบย้อนหลังไม่ถูกต้อง');
  const { start, end } = roundDates(period, back, bangkokDay(now));
  const setting = await scoreSetting(db, user.team_id);
  const rules = rulesFor(setting, start);
  const latest = withDefaults(setting.versions.at(-1) ?? { from: null, weights: defaultWeights });
  const base = { period, back, max_back: oldestRound, start, end, enabled: setting.enabled, rules, latest, version: setting.updated_at };
  if (!setting.enabled) return { ...base, rows: [], me: null };
  const team = user.team_id;
  const [members, posts, answers, applied] = await Promise.all([
    all(db, 'SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.active=1', team),
    all(db, "SELECT id,author_id,type,title,published_at FROM knowledge_posts WHERE team_id=? AND status='published'", team),
    all(db, `SELECT r.author_id,t.id,t.title,COALESCE(e.first_selected_at,r.created_at) AS first_selected_at FROM community_solutions s
      LEFT JOIN community_solution_events e ON e.team_id=s.team_id AND e.topic_id=s.topic_id AND e.reply_id=s.reply_id
      JOIN community_replies r ON r.team_id=s.team_id AND r.id=s.reply_id
      JOIN community_topics t ON t.team_id=s.team_id AND t.id=s.topic_id
      WHERE s.team_id=? AND r.author_id<>t.author_id AND t.hidden_at IS NULL AND r.hidden_at IS NULL`, team),
    // One per reader and post, counted from what exists now; the author never applies their own post.
    all(db, `SELECT k.author_id,k.id,k.title,a.created_at FROM knowledge_applied a
      JOIN knowledge_posts k ON k.team_id=a.team_id AND k.id=a.post_id AND k.status='published' WHERE a.team_id=?`, team),
  ]);
  const events = [
    ...posts.map((post) => ({ user: post.author_id, kind: post.type, at: post.published_at, id: post.id, title: post.title, page: 'knowledge' })),
    ...applied.map((mark) => ({ user: mark.author_id, kind: 'applied', at: mark.created_at, id: mark.id, title: mark.title, page: 'knowledge' })),
    ...answers.map((answer) => ({ user: answer.author_id, kind: 'solution', at: answer.first_selected_at, id: answer.id, title: answer.title, page: 'community' })),
  ].filter((event) => { const day = bangkokDay(event.at); return day >= start && day <= end && rules.weights[event.kind] > 0; })
    .sort((a, b) => rules.weights[b.kind] - rules.weights[a.kind] || b.at.localeCompare(a.at));
  const scored = members.map((member) => {
    const mine = events.filter((event) => event.user === member.id);
    return {
      user_id: member.id, display_name: member.display_name,
      score: mine.reduce((total, event) => total + rules.weights[event.kind], 0),
      counts: Object.fromEntries(scoreKinds.map((kind) => [kind, mine.filter((event) => event.kind === kind).length])),
      highlight: mine[0] ? { page: mine[0].page, id: mine[0].id, title: mine[0].title, kind: mine[0].kind } : null,
    };
  }).sort((a, b) => b.score - a.score || a.display_name.localeCompare(b.display_name, 'th'));
  // Equal scores share a rank: 1, 1, 3. Everyone is listed; a zero score has no rank yet.
  const rows = scored.map((row) => ({ ...row, rank: row.score ? 1 + scored.filter((other) => other.score > row.score).length : null }));
  const source = params.get('source');
  if (source && user.role !== 'admin') forbidden();
  return { ...base, rows, me: rows.find((row) => row.user_id === user.id) ?? { user_id: user.id, score: 0, rank: null },
    ...(source ? { sources: events.filter((event) => event.user === source).map(({ kind, at, id, title, page }) =>
      ({ kind, at, id, title, page, points: rules.weights[kind] })) } : {}) };
}

async function saveScoreRules(db: Database, user: Actor, now: string, body: JsonBody) {
  if (user.role !== 'admin') forbidden();
  const previous = withDefaults((await scoreSetting(db, user.team_id)).versions.at(-1) ?? { weights: defaultWeights });
  const weights = Object.fromEntries(scoreKinds.map((kind) => {
    // Older clients do not send the newer kinds: keep what the team has.
    const sent = body['weight_' + kind];
    const value = sent === undefined && kind === 'applied' ? (previous.weights[kind] ?? 0) : Number(sent);
    if (!Number.isInteger(value) || value < 0 || value > 20) fail(400, 'คะแนนต้องเป็นจำนวนเต็ม 0 ถึง 20');
    return [kind, value];
  }));
  const enabled = optionalBoolean(body.enabled, 'การเปิดใช้');
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'admin');
    const setting = await scoreSetting(tx, user.team_id);
    if (setting.updated_at !== version) conflict();
    const from = shiftDate(bangkokDay(now), 1);
    const latest = withDefaults(setting.versions.at(-1) ?? {}).weights;
    const versions = scoreKinds.every((kind) => latest[kind] === weights[kind]) ? setting.versions :
      [...setting.versions.filter((item: any) => item.from !== from), { from, weights }];
    const value = JSON.stringify({ enabled: Boolean(enabled), versions });
    await tx.prepare(`INSERT INTO team_settings(team_id,setting_key,value,updated_by,updated_at) VALUES (?,'leaderboard',?,?,?)
      ON CONFLICT(team_id,setting_key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(user.team_id, value, user.id, afterVersion(now, setting.updated_at)).run();
    await auditEvent(tx, user, now, 'team.setting', 'leaderboard', { after: value });
    return { from };
  });
}
