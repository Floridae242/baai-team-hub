const categoryList = ['question', 'knowledge', 'idea'];
const topicsPerPage = 18;
const repliesPerPage = 30;

// Hidden content stays readable for admins only, so every query that shows it carries this test.
const seesHidden = (team: string): string => `EXISTS (SELECT 1 FROM memberships h WHERE h.team_id=${team} AND h.user_id=? AND h.active=1 AND h.role IN ('admin','lead'))`;

const topicQuery = `
  SELECT t.id,t.author_id,t.category,t.title,t.body,t.status,t.created_at,t.last_activity_at,
    u.display_name AS author_name,s.reply_id AS solution_reply_id,t.pinned_at,t.hidden_at,t.hidden_reason,
    (SELECT COUNT(*) FROM community_replies r WHERE r.team_id=t.team_id AND r.topic_id=t.id AND r.hidden_at IS NULL) AS reply_count,
    (SELECT COUNT(*) FROM community_helpful_votes v WHERE v.team_id=t.team_id AND v.topic_id=t.id) AS helpful_count,
    EXISTS (SELECT 1 FROM community_helpful_votes v WHERE v.team_id=t.team_id AND v.topic_id=t.id AND v.user_id=?) AS helpful_by_me
  FROM community_topics t JOIN users u ON u.id=t.author_id
  LEFT JOIN community_solutions s ON s.team_id=t.team_id AND s.topic_id=t.id
    AND EXISTS (SELECT 1 FROM community_replies live WHERE live.team_id=s.team_id AND live.id=s.reply_id)
  WHERE t.team_id=? AND ${actorAllowed()}
    AND (t.hidden_at IS NULL OR ${seesHidden('t.team_id')})`;

function communityPage(value: string | null): number {
  if (value == null) return 1;
  if (!/^[1-9][0-9]{0,3}$/.test(value)) fail(400, 'เลขหน้าไม่ถูกต้อง');
  return Number(value);
}

async function listCommunity(db: Transaction, user: Actor, params: URLSearchParams, limit = topicsPerPage): Promise<Row> {
  const category = params.get('category');
  const query = textField(params.get('q'), 'คำค้นหา', 120, false) ?? '';
  const page = communityPage(params.get('page'));
  const resolution = params.get('resolution') || '';
  if (resolution && !['unresolved', 'resolved'].includes(resolution)) fail(400, 'สถานะคำตอบไม่ถูกต้อง');
  if (category && !categoryList.includes(category)) fail(400, 'หมวดกระทู้ไม่ถูกต้อง');
  const answers = params.get('answers') || '';
  if (answers && !['none', 'replied', 'solved'].includes(answers)) fail(400, 'ตัวกรองคำตอบไม่ถูกต้อง');
  const matched = topicQuery + `
    AND (?::text IS NULL OR t.category=?)
    AND (?='' OR (t.category='question' AND
      ((?='resolved' AND s.reply_id IS NOT NULL) OR (?='unresolved' AND t.status='open' AND s.reply_id IS NULL))))
    AND (strpos(lower(t.title),lower(?::text COLLATE "C"))>0 OR strpos(lower(t.body),lower(?::text COLLATE "C"))>0)`;
  const bindings = [user.id, user.team_id, ...actorBindings(user), user.id, category || null, category || null,
    resolution, resolution, resolution, query, query];
  // The same rows are counted and filtered, so the numbers on the filters match the list.
  const [rows, counts] = await Promise.all([
    all(db, `SELECT * FROM (${matched}) x WHERE (?='' OR (?='none' AND x.reply_count=0) OR
      (?='replied' AND x.reply_count>0 AND x.solution_reply_id IS NULL) OR (?='solved' AND x.solution_reply_id IS NOT NULL))
      ORDER BY x.pinned_at IS NULL,x.last_activity_at DESC,x.id DESC LIMIT ? OFFSET ?`,
    ...bindings, answers, answers, answers, answers, limit + 1, (page - 1) * limit),
    first(db, `SELECT COUNT(*) AS "all",
      COUNT(*) FILTER (WHERE x.reply_count=0) AS none,
      COUNT(*) FILTER (WHERE x.reply_count>0 AND x.solution_reply_id IS NULL) AS replied,
      COUNT(*) FILTER (WHERE x.solution_reply_id IS NOT NULL) AS solved FROM (${matched}) x`, ...bindings),
  ]);
  return { topics: rows.slice(0, limit), has_more: rows.length > limit, page, answer_counts: counts };
}

const replyQuery = `
  SELECT r.id,r.author_id,r.body,r.created_at,r.hidden_at,r.hidden_reason,u.display_name AS author_name
  FROM community_replies r JOIN users u ON u.id=r.author_id
  WHERE r.team_id=? AND r.topic_id=? AND ${actorAllowed()} AND (r.hidden_at IS NULL OR ${seesHidden('r.team_id')})`;

async function readCommunityTopic(db: Transaction, user: Actor, id: string, params: URLSearchParams): Promise<Row> {
  const topic = await first(db, topicQuery + ' AND t.id=?', user.id, user.team_id, ...actorBindings(user), user.id, id);
  if (!topic) notFound();
  const page = communityPage(params.get('replies'));
  const bindings = [user.team_id, id, ...actorBindings(user), user.id];
  const [rows, solution] = await Promise.all([
    all(db, replyQuery + ' ORDER BY r.created_at DESC,r.id DESC LIMIT ? OFFSET ?',
      ...bindings, repliesPerPage + 1, (page - 1) * repliesPerPage),
    topic.solution_reply_id ? first(db, replyQuery + ' AND r.id=?', ...bindings, topic.solution_reply_id) : null,
  ]);
  return { topic, solution, replies: rows.slice(0, repliesPerPage), has_more: rows.length > repliesPerPage, page };
}

async function saveCommunityTopic(db: Transaction, user: Actor, now: string, body: JsonBody & Partial<import('../../shared/types/api.js').CommunityTopicBody>): Promise<Row> {
  const category = choice(body.category, categoryList, 'หมวดกระทู้');
  const title = textField(body.title, 'หัวข้อ', 150);
  const content = textField(body.body, 'ข้อความ', 6000);
  const created = await first(db, `
    INSERT INTO community_topics(id,team_id,author_id,category,title,body,created_at,last_activity_at)
    SELECT ?,?,?,?,?,?,?,? WHERE ${actorAllowed()} RETURNING id`,
    crypto.randomUUID(), user.team_id, user.id, category, title, content, now, now, ...actorBindings(user));
  if (!created) forbidden();
  return created;
}

async function writeCommunityTopic(db: Transaction, user: Actor, now: string, id: string, operation: string | undefined, body: JsonBody): Promise<{ id: string }> {
  const topic = await first(db, 'SELECT id,author_id,category,status,hidden_at FROM community_topics WHERE team_id=? AND id=?', user.team_id, id);
  if (!topic || (topic.hidden_at && !isManager(user))) notFound();
  const team = user.team_id;
  switch (operation) {
    case 'reply': {
      if (topic.status !== 'open') fail(409, 'กระทู้นี้ปิดรับคำตอบแล้ว');
      const reply = textField(body.body, 'คำตอบ', 2000);
      const inserted = await first(db, `
        INSERT INTO community_replies(id,team_id,topic_id,author_id,body,created_at)
        SELECT ?,t.team_id,t.id,?,?,? FROM community_topics t WHERE t.team_id=? AND t.id=? AND t.status='open'
          AND ${actorAllowed()} RETURNING id`, crypto.randomUUID(), user.id, reply, now, team, id, ...actorBindings(user));
      if (!inserted) {
        await requireActor(db, user);
        fail(409, 'กระทู้นี้ปิดรับคำตอบแล้ว');
      }
      break;
    }
    case 'helpful': {
      const enabled = choice(body.enabled, [true, false], 'การกดเป็นประโยชน์');
      const sql = enabled ? `
        INSERT INTO community_helpful_votes(team_id,topic_id,user_id)
        SELECT team_id,id,? FROM community_topics WHERE team_id=? AND id=? AND ${actorAllowed()}
        ON CONFLICT(team_id,topic_id,user_id) DO NOTHING` : `
        DELETE FROM community_helpful_votes WHERE user_id=? AND team_id=? AND topic_id=? AND ${actorAllowed()}`;
      await db.prepare(sql).bind(user.id, team, id, ...actorBindings(user)).run();
      await requireActor(db, user);
      break;
    }
    case 'solution':
      await selectCommunitySolution(db, user, topic, body);
      break;
    case 'status': {
      if (!['lead', 'admin'].includes(user.role)) forbidden();
      const status = choice(body.status, ['open', 'closed'], 'สถานะกระทู้');
      const edited = await first(db, `UPDATE community_topics SET status=?
        WHERE team_id=? AND id=? AND ${actorAllowed(user.role)} RETURNING id`, status, team, id, ...actorBindings(user, user.role));
      if (!edited) forbidden();
      await auditEvent(db, user, now, 'community.status', id, { before: { status: topic.status }, after: { status } });
      break;
    }
    default:
      notFound();
  }
  return { id };
}


async function selectCommunitySolution(db: Transaction, user: Actor, topic: Row, body: JsonBody): Promise<void> {
  if (topic.author_id !== user.id) forbidden();
  if (topic.category !== 'question') fail(409, 'เลือกคำตอบที่ช่วยได้เฉพาะกระทู้ถาม–ตอบ');
  const replyId = textField(body.reply_id, 'รหัสคำตอบ', 100);
  const accepted = choice(body.accepted, [true, false], 'การเลือกคำตอบ');
  const team = user.team_id;

  if (accepted) {
    const saved = await first(db, `
      INSERT INTO community_solutions(team_id,topic_id,reply_id)
      SELECT t.team_id,t.id,r.id
      FROM community_topics t JOIN community_replies r
        ON r.team_id=t.team_id AND r.topic_id=t.id AND r.id=? AND r.hidden_at IS NULL
      WHERE t.team_id=? AND t.id=? AND t.author_id=? AND t.category='question' AND ${actorAllowed()}
      ON CONFLICT(team_id,topic_id) DO UPDATE SET reply_id=excluded.reply_id
      RETURNING reply_id`, replyId, team, topic.id, user.id, ...actorBindings(user));
    if (saved) {
      // Only the first time counts, so choosing again later does not move or repeat a point.
      await db.prepare(`INSERT INTO community_solution_events(team_id,topic_id,reply_id,first_selected_at) VALUES (?,?,?,?)
        ON CONFLICT(team_id,topic_id,reply_id) DO NOTHING`).bind(team, topic.id, replyId, new Date().toISOString()).run();
      // The reply's author is credited once per reply (never for answering your own question).
      const reply = await first(db, 'SELECT author_id FROM community_replies WHERE team_id=? AND id=?', team, replyId);
      if (reply && reply.author_id !== user.id) {
        await grantAchievement(db, user, new Date().toISOString(), { recipient: reply.author_id, rule: 'answer_selected', key: replyId,
          kind: 'community_reply', id: replyId, by: user.id, reason: 'คำตอบของคุณถูกเลือกว่าช่วยแก้ปัญหา' });
      }
      return;
    }
    await requireActor(db, user);
    notFound();
  }

  await db.prepare(`DELETE FROM community_solutions
    WHERE team_id=? AND topic_id=? AND reply_id=? AND ${actorAllowed()}
      AND EXISTS (SELECT 1 FROM community_topics t
        WHERE t.team_id=community_solutions.team_id AND t.id=community_solutions.topic_id
          AND t.author_id=? AND t.category='question')`)
    .bind(team, topic.id, replyId, ...actorBindings(user), user.id).run();
  await requireActor(db, user);
}
