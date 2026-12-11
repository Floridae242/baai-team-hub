const knowledgeTypes = ['insight', 'research', 'poc', 'aar'];
const knowledgeTypeNames: Record<string, string> = { insight: 'Insight', research: 'Research', poc: 'POC', aar: 'AAR' };
const knowledgeSources = ['ctc', 'ndp'];
const knowledgePerPage = 18;

const knowledgeTagName = (value: unknown) => {
  const name = (value as string).normalize('NFKC').trim().replace(/\s+/gu, ' ');
  return /^power ?bi$/i.test(name) ? 'Power BI' : name;
};
const knowledgeTagKey = (value: unknown) => knowledgeTagName(value).toLowerCase();

const knowledgeVisible = `
  SELECT p.*, author.display_name AS author_name, author_member.active AS author_active,
    contact.display_name AS contact_name, viewer.role AS viewer_role
  FROM knowledge_posts p
  JOIN memberships viewer ON viewer.team_id=p.team_id AND viewer.user_id=? AND viewer.active=1
  JOIN users author ON author.id=p.author_id
  JOIN memberships author_member ON author_member.team_id=p.team_id AND author_member.user_id=p.author_id
  LEFT JOIN memberships contact_member
    ON contact_member.team_id=p.team_id AND contact_member.user_id=p.contact_id AND contact_member.active=1
  LEFT JOIN users contact ON contact.id=contact_member.user_id
  WHERE p.team_id=?`;

const knowledgeTags = `SELECT COALESCE(json_agg(tag.name ORDER BY tag.tag_key),'[]')
  FROM post_tags pt
  JOIN tags tag ON tag.team_id=pt.team_id AND tag.tag_key=pt.tag_key
  WHERE pt.team_id=p.team_id AND pt.post_id=p.id`;

const knowledgeLinks = `SELECT COALESCE(json_agg(url ORDER BY position),'[]')
  FROM post_links WHERE team_id=p.team_id AND post_id=p.id`;

function knowledgePost(row: Row, detail: any = false) {
  const post = {
    id: row.id, title: row.title, type: row.type, summary: row.summary, tags: Array.isArray(row.tags) ? row.tags : JSON.parse(row.tags),
    source: row.source, status: row.status, author_id: row.author_id, author_name: row.author_name,
    created_at: row.created_at, published_at: row.published_at, updated_at: row.updated_at,
  };
  if (!detail && (row.context || row.contact_name)) {
    Object.assign(post, { context: row.context, contact_id: row.contact_name ? row.contact_id : null, contact_name: row.contact_name });
  }
  if (detail) {
    Object.assign(post, {
      body: row.body, context: row.context, links: JSON.parse(row.links),
      contact_id: row.contact_name ? row.contact_id : null,
      contact_name: row.contact_name, business_idea: row.business_idea,
    });
    if (managerRoles.includes(row.viewer_role)) (post as Row).archive_reason = row.archive_reason;
  }
  return post;
}

const knowledgeTagSearch = `EXISTS (
  SELECT 1 FROM post_tags pt
  JOIN tags tag ON tag.team_id=pt.team_id AND tag.tag_key=pt.tag_key
  LEFT JOIN tag_aliases alias ON alias.team_id=tag.team_id AND alias.tag_key=tag.tag_key
  WHERE pt.team_id=p.team_id AND pt.post_id=p.id
    AND (strpos(tag.tag_key, term.value)>0 OR strpos(alias.alias_key, term.value)>0)
)`;

async function listKnowledge(db: Transaction, user: Actor, params: URLSearchParams) {
  const page = communityPage(params.get('page'));
  const type = params.get('type') || null;
  const source = params.get('source') || null;
  const author = textField(params.get('author'), 'รหัสผู้แชร์', 100, false);
  const tag = textField(params.get('tag'), 'แท็ก', 50, false);
  const query = textField(params.get('q'), 'คำค้นหา', 120, false) ?? '';
  const terms = [...new Set(query.normalize('NFKC').toLowerCase().replace(/\bpowerbi\b/g, 'power bi').split(/\s+/u).filter(Boolean))];
  const mine = params.get('mine') === '1';
  const archived = params.get('status') === 'archived';
  const saved = params.get('saved') === '1';
  const month = params.get('month') ? contributionMonth(params.get('month'), '') : null; // a month was given, so no clock is read
  if (type) choice(type, knowledgeTypes, 'ประเภทเนื้อหา');
  if (source) choice(source, knowledgeSources, 'ที่มา');
  if (archived && !isManager(user)) forbidden();

  const scope = archived
    ? "p.status='archived' AND viewer.role IN ('admin','lead')"
    : mine ? "p.author_id=viewer.user_id AND p.status IN ('published','draft')"
      : saved ? `p.status='published' AND EXISTS (SELECT 1 FROM knowledge_bookmarks b
        WHERE b.team_id=p.team_id AND b.post_id=p.id AND b.user_id=viewer.user_id)` : "p.status='published'";
  const scoped = knowledgeVisible + ' AND ' + scope;
  const [result, tags] = await Promise.all([
    first(db, `
      WITH scoped AS (${scoped}),
      terms AS (SELECT value FROM json_array_elements_text(?::json) AS items(value)),
      candidates AS (
        SELECT p.*,
          (SELECT COALESCE(SUM(CASE WHEN strpos(lower(p.title),term.value)>0 THEN 3
            WHEN ${knowledgeTagSearch} THEN 2
            WHEN strpos(lower(p.author_name),term.value)>0 THEN 1 ELSE 0 END),0) FROM terms term) AS relevance
        FROM scoped p
        WHERE (?::text IS NULL OR to_char(p.published_at::timestamptz AT TIME ZONE 'Asia/Bangkok','YYYY-MM')=?)
          AND (?::text IS NULL OR p.type=?) AND (?::text IS NULL OR p.source=?) AND (?::text IS NULL OR p.author_id=?)
          AND (?::text IS NULL OR EXISTS (
            SELECT 1 FROM post_tags pt
            WHERE pt.team_id=p.team_id AND pt.post_id=p.id AND pt.tag_key=COALESCE(
              (SELECT tag_key FROM tag_aliases WHERE team_id=p.team_id AND alias_key=?), ?)))
          AND NOT EXISTS (
            SELECT 1 FROM terms term
            WHERE strpos(lower(p.title),term.value)=0 AND strpos(lower(p.summary),term.value)=0
              AND strpos(lower(p.body),term.value)=0 AND strpos(lower(p.author_name),term.value)=0
              AND strpos(lower(COALESCE(p.context,'')),term.value)=0
              AND NOT ${knowledgeTagSearch}
          )
      )
      SELECT (SELECT COUNT(*) FROM candidates) AS total,
        (SELECT COALESCE(json_agg(item ORDER BY position),'[]')::text FROM (
          SELECT ROW_NUMBER() OVER (ORDER BY p.relevance DESC,p.updated_at DESC,p.id DESC) AS position,
            json_build_object('id',p.id,'title',p.title,'type',p.type,'summary',p.summary,
              'source',p.source,'status',p.status,'author_id',p.author_id,'author_name',p.author_name,
              'created_at',p.created_at,'published_at',p.published_at,'updated_at',p.updated_at,
              'context',p.context,'contact_id',CASE WHEN p.contact_name IS NULL THEN NULL ELSE p.contact_id END,'contact_name',p.contact_name,
              'tags',(${knowledgeTags})) AS item
          FROM candidates p ORDER BY position LIMIT ? OFFSET ?
        ) listed) AS posts,
        (SELECT COALESCE(json_agg(item ORDER BY position),'[]')::text FROM (
          SELECT ROW_NUMBER() OVER (ORDER BY p.relevance DESC,p.updated_at DESC,p.id DESC) AS position,
            json_build_object('id',p.author_id,'name',p.author_name,'type',p.type,'title',p.title) AS item
          FROM (
            SELECT c.*, ROW_NUMBER() OVER (
              PARTITION BY c.author_id ORDER BY c.relevance DESC,c.updated_at DESC,c.id DESC
            ) AS author_rank
            FROM candidates c WHERE c.status='published' AND c.author_active=1
          ) p WHERE p.author_rank=1 AND ?=1
          ORDER BY position LIMIT 3
        ) suggested) AS recommended`,
    user.id, user.team_id, JSON.stringify(terms), month, month, type, type, source, source, author, author,
    tag, tag && knowledgeTagKey(tag), tag && knowledgeTagKey(tag),
    knowledgePerPage, (page - 1) * knowledgePerPage, terms.length || tag || type ? 1 : 0),
    all(db, `
      WITH scoped AS (${scoped})
      SELECT name FROM (
        SELECT DISTINCT tag.name
        FROM scoped p JOIN post_tags pt ON pt.team_id=p.team_id AND pt.post_id=p.id
        JOIN tags tag ON tag.team_id=pt.team_id AND tag.tag_key=pt.tag_key
      ) names ORDER BY lower(name),name`, user.id, user.team_id),
  ]);
  const recommended = JSON.parse(result!.recommended).map(({ id, name, type: postType, title }: Row) =>
    ({ id, name, reason: `เคยแชร์ ${knowledgeTypeNames[postType as string]} เรื่อง ${title}` }));
  // Facts about my own published lessons, only on my own list. They are counts, not a ranking.
  const facts = mine ? await first(db, `SELECT
      (SELECT COUNT(*) FROM knowledge_applied a JOIN knowledge_posts k ON k.team_id=a.team_id AND k.id=a.post_id
        WHERE k.team_id=? AND k.author_id=? AND k.status='published') AS applied,
      (SELECT COUNT(DISTINCT f.post_id) FROM knowledge_flags f JOIN knowledge_posts k ON k.team_id=f.team_id AND k.id=f.post_id
        WHERE k.team_id=? AND k.author_id=? AND k.status='published') AS flagged_posts`,
    user.team_id, user.id, user.team_id, user.id) : null;
  return {
    posts: JSON.parse(result!.posts).map((row: Row) => knowledgePost(row)),
    tags: tags.map((item) => item.name), total: result!.total, page,
    per_page: knowledgePerPage, recommended,
    ...(facts ? { facts: { applied: Number(facts.applied), flagged_posts: Number(facts.flagged_posts) } } : {}),
  };
}

async function readKnowledgePost(db: Transaction, user: Actor, id: string) {
  const row = await first(db, `
    WITH visible AS (${knowledgeVisible} AND p.id=? AND (
      p.status='published' OR (p.status='draft' AND p.author_id=viewer.user_id)
      OR (p.status='archived' AND viewer.role IN ('admin','lead'))
    ))
    SELECT p.*, (${knowledgeTags})::text AS tags, (${knowledgeLinks})::text AS links FROM visible p`, user.id, user.team_id, id);
  if (!row) notFound();
  return { ...knowledgePost(row, true), ...await readKnowledgeSocial(db, user, id) };
}

async function knowledgeMetrics(db: Transaction, user: Actor) {
  if (!['lead', 'admin'].includes(user.role)) forbidden();
  const rows = await all(db, `
    SELECT type, COUNT(*) AS total FROM knowledge_posts
    WHERE team_id=? AND status='published' AND ${actorAllowed(user.role)}
    GROUP BY type`, user.team_id, ...actorBindings(user, user.role));
  const by_type = knowledgeTypes.map((type) =>
    ({ type, total: rows.find((row) => row.type === type)?.total ?? 0 }));
  return { total: by_type.reduce((sum, row) => sum + row.total, 0), by_type };
}

function contributionMonth(value: string | null, now: string): string {
  const month = value || bangkokDay(now).slice(0, 7);
  if (!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month)) fail(400, 'เดือนไม่ถูกต้อง');
  return month;
}

async function knowledgeContributions(db: Transaction, user: Actor, params: URLSearchParams, now: string) {
  if (!['lead', 'admin'].includes(user.role)) forbidden();
  const month = contributionMonth(params.get('month'), now);
  const rows = await all(db, `
    SELECT m.user_id,u.display_name,p.type,COUNT(p.id) AS total
    FROM memberships m JOIN users u ON u.id=m.user_id
    LEFT JOIN knowledge_posts p ON p.team_id=m.team_id AND p.author_id=m.user_id
      AND p.status='published' AND to_char(p.published_at::timestamptz AT TIME ZONE 'Asia/Bangkok','YYYY-MM')=?
    WHERE m.team_id=? AND m.active=1 AND ${actorAllowed(user.role)}
    GROUP BY m.user_id,u.display_name,p.type
    ORDER BY u.display_name,m.user_id`, month, user.team_id, ...actorBindings(user, user.role));
  const members = [...new Map(rows.map((row) => [row.user_id, row])).values()].map(({ user_id, display_name }) => {
    const by_type = Object.fromEntries(knowledgeTypes.map((type) =>
      [type, rows.find((row) => row.user_id === user_id && row.type === type)?.total ?? 0]));
    return { user_id, display_name, by_type, total: Object.values(by_type).reduce((sum, count) => sum + count, 0) };
  });
  return { month, members };
}

function knowledgeInput(body: JsonBody, existing: any) {
  const status = choice(body.status ?? existing?.status ?? 'draft', ['draft', 'published'], 'สถานะโพสต์');
  if (existing?.status === 'published' && status === 'draft') fail(409, 'โพสต์ที่เผยแพร่แล้วไม่สามารถกลับเป็นฉบับร่าง');
  const required = status === 'published';
  const input = {
    status,
    title: textField(body.title, 'หัวข้อ', 150),
    type: choice(body.type, knowledgeTypes, 'ประเภทเนื้อหา'),
    summary: textField(body.summary, 'สรุปสั้น', 500, required) ?? '',
    content: textField(body.body, 'เนื้อหา', 7000, required) ?? '',
    source: body.source == null || body.source === '' ? null : choice(body.source, knowledgeSources, 'ที่มา'),
    context: textField(body.context, 'บริบทโครงการ', 250, false),
    businessIdea: textField(body.business_idea, 'ไอเดียต่อยอด', 500, false),
    contact: textField(body.contact_id, 'รหัสผู้ติดต่อ', 100, false),
  };
  const tags: any = body.tags ?? [];
  if (!Array.isArray(tags) || tags.length > 8 || (required && tags.length === 0)) {
    fail(400, required ? 'กรุณาระบุ 1 ถึง 8 แท็ก' : 'กรุณาระบุไม่เกิน 8 แท็ก');
  }
  (input as Row).tags = [...new Map(tags.map((tag: unknown) => {
    const name = textField(knowledgeTagName(textField(tag, 'แท็ก', 50)), 'แท็ก', 50);
    return [knowledgeTagKey(name), name];
  }))];
  const links: any = body.links ?? [];
  if (!Array.isArray(links) || links.length > 5) fail(400, 'กรุณาระบุไม่เกิน 5 ลิงก์');
  (input as Row).links = [...new Set(links.map((link: unknown) =>
    textField(safeLink(textField(link, 'ลิงก์อ้างอิง', 1000)), 'ลิงก์อ้างอิง', 1000)))];
  return input;
}

// A failed optimistic update must leave tags, links and audit rows untouched.
const knowledgeMutation = `EXISTS (
  SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND mutation_id=?
)`;

const knowledgeActiveContact = `(?::text IS NULL OR EXISTS (
  SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1
))`;

function knowledgeAudit(db: Transaction, user: Actor, action: string, id: string, now: string, details: object | string | null, mutation: any) {
  return db.prepare(`
    INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
    SELECT ?,?,?,?,?,?,? WHERE ${knowledgeMutation}`)
    .bind(crypto.randomUUID(), user.team_id, user.id, action, id, details, now, ...mutation);
}

function knowledgeRelations(db: Transaction, user: Actor, id: string, mutation: any, input: any) {
  const statements = [
    db.prepare(`DELETE FROM post_tags WHERE team_id=? AND post_id=? AND ${knowledgeMutation}`)
      .bind(user.team_id, id, ...mutation),
    db.prepare(`DELETE FROM post_links WHERE team_id=? AND post_id=? AND ${knowledgeMutation}`)
      .bind(user.team_id, id, ...mutation),
  ];
  for (const [key, name] of input.tags) {
    statements.push(
      db.prepare(`
        INSERT INTO tags(team_id,tag_key,name)
        SELECT ?,?,? WHERE ${knowledgeMutation}
          AND NOT EXISTS (SELECT 1 FROM tag_aliases WHERE team_id=? AND alias_key=?)
        ON CONFLICT(team_id,tag_key) DO NOTHING`)
        .bind(user.team_id, key, name, ...mutation, user.team_id, key),
      db.prepare(`
        INSERT INTO post_tags(team_id,post_id,tag_key)
        SELECT ?,?,COALESCE((SELECT tag_key FROM tag_aliases WHERE team_id=? AND alias_key=?),?)
        WHERE ${knowledgeMutation} ON CONFLICT(team_id,post_id,tag_key) DO NOTHING`)
        .bind(user.team_id, id, user.team_id, key, key, ...mutation),
    );
  }
  for (const [position, url] of input.links.entries()) {
    statements.push(db.prepare(`
      INSERT INTO post_links(team_id,post_id,position,url) SELECT ?,?,?,? WHERE ${knowledgeMutation}`)
      .bind(user.team_id, id, position, url, ...mutation));
  }
  return statements;
}

async function saveKnowledgePost(db: Database, user: Actor, now: string, existingId: any, body: JsonBody) {
  const team = user.team_id;
  let existing = null;
  if (existingId) {
    existing = await first(db, `${knowledgeVisible} AND p.id=? AND (
      p.status='published' OR (p.status='draft' AND p.author_id=viewer.user_id)
    )`, user.id, team, existingId);
    if (!existing) notFound();
    if (existing.author_id !== user.id && !isManager(user)) forbidden();
    if (textField(body.version, 'เวอร์ชันข้อมูล', 64) !== existing.updated_at) conflict();
  }
  const input = knowledgeInput(body, existing);
  const round = existing ? null : textField(body.aar_round_id, 'รอบ AAR', 100, false);
  if (round && input.type !== 'aar') fail(400, 'บทสรุปของรอบ AAR ต้องเป็นประเภท AAR');
  // Managers may correct a published post written by someone else; the write re-checks their role.
  const editor = existing && existing.author_id !== user.id ? 'manager' : undefined;
  const id = existingId || crypto.randomUUID();
  const when = afterVersion(now, existing?.updated_at);
  const mutationId = crypto.randomUUID();
  const mutation = [team, id, mutationId];
  const publishedAt = existing?.published_at ?? (input.status === 'published' ? when : null);
  const fields = [input.contact, input.type, input.title, input.summary, input.content, input.source,
    input.context, input.businessIdea, input.status, publishedAt, when, mutationId];
  const contact = [input.contact, team, input.contact];
  const action = publishedAt && !existing?.published_at ? 'knowledge.publish' : existing ? 'knowledge.edit' : 'knowledge.draft';
  const write = (handle: Transaction) => [existing
    ? handle.prepare(`UPDATE knowledge_posts
        SET contact_id=?,type=?,title=?,summary=?,body=?,source=?,context=?,business_idea=?,status=?,published_at=?,updated_at=?,mutation_id=?
        WHERE team_id=? AND id=? AND author_id=? AND updated_at=?
          AND status<>'archived' AND ${actorAllowed(editor)} AND ${knowledgeActiveContact}`)
      .bind(...fields, team, id, existing.author_id, existing.updated_at, ...actorBindings(user, editor), ...contact)
    : handle.prepare(`INSERT INTO knowledge_posts
        (id,team_id,author_id,created_at,contact_id,type,title,summary,body,source,context,business_idea,status,published_at,updated_at,mutation_id)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${actorAllowed()} AND ${knowledgeActiveContact}`)
      .bind(id, team, user.id, when, ...fields, ...actorBindings(user), ...contact),
    ...knowledgeRelations(handle, user, id, mutation, input),
    knowledgeAudit(handle, user, action, id, when, null, mutation),
  ];
  // A round's summary is written and linked in one transaction, so a round never ends up with two posts.
  const [saved] = round ? [await db.transaction(async (tx) => {
    await aarClaimSummary(tx, user, round);
    const results = [];
    for (const statement of write(tx)) results.push(await statement.run());
    if (results[0]!.meta.changes) {
      await aarLinkSummary(tx, user, when, round, id);
      await aarLinkCards(tx, user, round, id, body.aar_card_ids);
    }
    return results[0]!;
  })] : await db.batch(write(db));
  if (!saved.meta.changes) {
    await requireActor(db, user, editor);
    if (input.contact && !await first(db, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', team, input.contact)) {
      fail(400, 'กรุณาเลือกผู้ติดต่อที่เป็นสมาชิกของทีม');
    }
    conflict();
  }
  // The first time a post is published it may earn awards. A failure here must not undo the publish.
  const award = publishedAt && !existing?.published_at ? await awardOnPublish(db, user, when, id, input.type) : null;
  return { id, ...(award ? { award } : {}) };
}

// First AAR you publish, and the cards other people wrote that the owner chose for the summary.
async function awardOnPublish(db: Database, user: Actor & { noticeFailed?: boolean }, now: string, postId: string, type: string): Promise<AchievementGiven | null> {
  try {
    return await db.transaction(async (tx) => {
      let mine: AchievementGiven | null = null;
      if (type === 'aar') {
        mine = await grantAchievement(tx, user, now, { recipient: user.id, rule: 'first_aar', key: postId, kind: 'knowledge_post', id: postId,
          by: null, reason: 'เผยแพร่บทเรียน AAR ของคุณเป็นครั้งแรก' });
      }
      const cards = await all(tx, `SELECT c.id,c.author_id FROM aar_summary_cards l JOIN aar_cards c ON c.team_id=l.team_id AND c.id=l.card_id
        WHERE l.team_id=? AND l.post_id=? AND c.author_id<>?`, user.team_id, postId, user.id);
      for (const card of cards) {
        await grantAchievement(tx, user, now, { recipient: card.author_id, rule: 'aar_card_selected', key: card.id, kind: 'aar_card', id: card.id,
          by: user.id, reason: 'การ์ดของคุณถูกเลือกเข้าบทสรุปที่เผยแพร่แล้ว' });
      }
      return mine;
    });
  } catch (error) {
    console.error('achievement award failed', error);
    return null;
  }
}

async function archiveKnowledgePost(db: Database, user: Actor, now: string, id: string, body: JsonBody) {
  if (!isManager(user)) forbidden();
  const existing = await first(db, `${knowledgeVisible} AND p.id=? AND viewer.role IN ('admin','lead') AND p.status='published'`,
    user.id, user.team_id, id);
  if (!existing) notFound();
  if (textField(body.version, 'เวอร์ชันข้อมูล', 64) !== existing.updated_at) conflict();
  const reason = textField(body.reason, 'เหตุผลที่จัดเก็บ', 500);
  const when = afterVersion(now, existing.updated_at);
  const mutationId = crypto.randomUUID();
  const [saved] = await db.batch([
    db.prepare(`UPDATE knowledge_posts SET status='archived',archive_reason=?,updated_at=?,mutation_id=?
      WHERE team_id=? AND id=? AND status='published' AND updated_at=? AND ${actorAllowed('manager')}`)
      .bind(reason, when, mutationId, user.team_id, id, existing.updated_at, ...actorBindings(user, 'manager')),
    knowledgeAudit(db, user, 'knowledge.archive', id, when, JSON.stringify({ reason }), [user.team_id, id, mutationId]),
  ]);
  if (!saved.meta.changes) {
    await requireActor(db, user, 'manager');
    conflict();
  }
  return { id };
}

async function mergeKnowledgeTags(db: Database, user: Actor, now: string, body: JsonBody) {
  if (!isManager(user)) forbidden();
  const from = knowledgeTagKey(textField(body.from, 'แท็กต้นทาง', 50));
  const to = knowledgeTagKey(textField(body.to, 'แท็กปลายทาง', 50));
  if (from === to) fail(400, 'กรุณาเลือกแท็กต้นทางและปลายทางคนละแท็ก');
  const event = crypto.randomUUID();
  const team = user.team_id;
  const checked = 'EXISTS (SELECT 1 FROM audit_events WHERE id=? AND team_id=?)';
  const visibleTag = (alias: string) => `EXISTS (
    SELECT 1 FROM post_tags pt JOIN knowledge_posts p ON p.team_id=pt.team_id AND p.id=pt.post_id
    WHERE pt.team_id=${alias}.team_id AND pt.tag_key=${alias}.tag_key
      AND p.status IN ('published','archived')
  )`;
  const [started] = await db.batch([
    db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,?,?,'knowledge.tags.merge',destination.tag_key,
        json_build_object('from',source.name,'to',destination.name)::text,?
      FROM tags source JOIN tags destination ON destination.team_id=source.team_id
      WHERE source.team_id=? AND source.tag_key=? AND destination.tag_key=? AND ${actorAllowed('manager')}
        AND ${visibleTag('source')} AND ${visibleTag('destination')}`)
      .bind(event, team, user.id, now, team, from, to, ...actorBindings(user, 'manager')),
    db.prepare(`INSERT INTO post_tags(team_id,post_id,tag_key)
      SELECT team_id,post_id,? FROM post_tags WHERE team_id=? AND tag_key=? AND ${checked}
      ON CONFLICT(team_id,post_id,tag_key) DO NOTHING`)
      .bind(to, team, from, event, team),
    db.prepare(`UPDATE tag_aliases SET tag_key=? WHERE team_id=? AND tag_key=? AND ${checked}`)
      .bind(to, team, from, event, team),
    db.prepare(`DELETE FROM tags WHERE team_id=? AND tag_key=? AND ${checked}`)
      .bind(team, from, event, team),
    db.prepare(`INSERT INTO tag_aliases(team_id,alias_key,tag_key) SELECT ?,?,? WHERE ${checked}`)
      .bind(team, from, to, event, team),
  ]);
  if (!started.meta.changes) {
    await requireActor(db, user, 'manager');
    notFound();
  }
  return { id: to };
}
