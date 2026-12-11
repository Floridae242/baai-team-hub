// Shared AAR rounds. Only participants see a round: to everyone else, managers included, it does not exist.
// The summary is an ordinary knowledge post (saveKnowledgePost with `aar_round_id`), so search and reading stay in one place.
const aarSections = ['expected', 'actual', 'well', 'improve', 'next'];
// Only the titles and hints of the sections differ between formats (kept in the pages), never the cards or the summary.
const aarFormats = ['debrief', 'working', 'interview'] as const;
const aarPeople = 20;
const aarListed = 50;

const aarMember = (db: Transaction, team: string, id: string) =>
  first(db, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', team, id);

// The round, only for someone taking part in it.
async function aarRoundFor(db: Transaction, user: Actor, id: string): Promise<Row> {
  const round = await first(db, `SELECT r.* FROM aar_rounds r
    JOIN aar_participants p ON p.team_id=r.team_id AND p.round_id=r.id AND p.user_id=?
    WHERE r.team_id=? AND r.id=?`, user.id, user.team_id, id);
  if (!round) notFound();
  return round;
}

async function aarCardVisible(db: Transaction, user: Actor, cardId: string): Promise<boolean> {
  return Boolean(await first(db, `SELECT 1 FROM aar_cards c
    JOIN aar_participants p ON p.team_id=c.team_id AND p.round_id=c.round_id AND p.user_id=?
    WHERE c.team_id=? AND c.id=?`, user.id, user.team_id, cardId));
}

const aarSummaryState = (post: string | null, status: string | null): 'none' | 'draft' | 'published' | 'unavailable' =>
  !post ? 'none' : status === 'draft' || status === 'published' ? status : 'unavailable';

async function listAarRounds(db: Transaction, user: Actor) {
  const rows = await all(db, `SELECT r.id,r.title,r.project,r.owner_id,r.post_id,r.updated_at,u.display_name AS owner_name,k.status AS post_status,
      (SELECT count(*) FROM aar_cards c WHERE c.team_id=r.team_id AND c.round_id=r.id) AS cards
    FROM aar_rounds r
    JOIN aar_participants p ON p.team_id=r.team_id AND p.round_id=r.id AND p.user_id=?
    JOIN users u ON u.id=r.owner_id
    LEFT JOIN knowledge_posts k ON k.team_id=r.team_id AND k.id=r.post_id
    WHERE r.team_id=? ORDER BY r.updated_at DESC,r.id LIMIT ?`, user.id, user.team_id, aarListed);
  return { rounds: rows.map((row) => ({
    id: row.id, title: row.title, project: row.project, owner_id: row.owner_id, owner_name: row.owner_name, updated_at: row.updated_at,
    cards: Number(row.cards), summary_state: aarSummaryState(row.post_id, row.post_status),
  })) };
}

async function readAarRound(db: Transaction, user: Actor, id: string) {
  const round = await aarRoundFor(db, user, id);
  const team = user.team_id;
  const [participants, cards, site, post, owner] = await Promise.all([
    all(db, `SELECT p.user_id AS id,u.display_name AS name FROM aar_participants p JOIN users u ON u.id=p.user_id
      WHERE p.team_id=? AND p.round_id=? ORDER BY u.display_name,p.user_id`, team, id),
    all(db, `SELECT c.id,c.section,c.body,c.author_id,a.display_name AS author_name,c.owner_id,o.display_name AS owner_name,c.due_on,c.created_at,c.updated_at
      FROM aar_cards c JOIN users a ON a.id=c.author_id LEFT JOIN users o ON o.id=c.owner_id
      WHERE c.team_id=? AND c.round_id=? ORDER BY c.created_at,c.id`, team, id),
    round.site_id ? first(db, 'SELECT id,site_code,name FROM sites WHERE team_id=? AND id=?', team, round.site_id) : null,
    round.post_id ? first(db, 'SELECT id,status,author_id FROM knowledge_posts WHERE team_id=? AND id=?', team, round.post_id) : null,
    first(db, 'SELECT display_name FROM users WHERE id=?', round.owner_id),
  ]);
  const items = await listEvidence(db, user, 'aar', cards.map((card) => card.id));
  const state = aarSummaryState(round.post_id, post?.status ?? null);
  // A draft summary is the owner's alone, like every other draft.
  const openable = post && (post.status === 'published' || (post.status === 'draft' && post.author_id === user.id));
  return {
    id: round.id, title: round.title, project: round.project, format: round.format, company: round.company, period: round.period, site: site ?? null,
    technologies: JSON.parse(round.technologies), skills: JSON.parse(round.skills), updated_at: round.updated_at,
    owner_id: round.owner_id, owner_name: owner!.display_name, is_owner: round.owner_id === user.id,
    participants, summary_state: state, post: openable ? { id: post!.id, status: post!.status } : null,
    cards: cards.map((card) => ({ ...card, items: items.filter((item) => item.target_id === card.id) })),
  };
}

function aarTags(value: unknown, label: string): string[] {
  const list = value ?? [];
  if (!Array.isArray(list)) fail(400, `กรุณาระบุ${label}ให้ถูกต้อง`);
  return [...new Map(list.map((item: unknown) => {
    const name = textField(item, label, 50);
    return [knowledgeTagKey(name), knowledgeTagName(name)];
  })).values()];
}

async function aarRoundInput(db: Transaction, user: Actor, body: JsonBody, keptSite: string | null) {
  const input = {
    title: textField(body.title, 'ชื่อรอบ', 150),
    project: textField(body.project, 'ชื่อโปรเจกต์', 100),
    company: textField(body.company, 'บริษัทหรือลูกค้า', 80, false),
    period: textField(body.period, 'ช่วงเวลา', 60, false),
    site: textField(body.site_id, 'ไซต์', 100, false),
    technologies: aarTags(body.technologies, 'เทคโนโลยี'),
    skills: aarTags(body.skills, 'ทักษะ'),
    owner: textField(body.owner_id, 'ผู้รับผิดชอบรอบ', 100, false) ?? user.id,
    format: choice(body.format ?? 'debrief', aarFormats, 'รูปแบบการทบทวน'),
  };
  // Both lists become the post's tags, which stop at eight.
  if (new Set([...input.technologies, ...input.skills].map(knowledgeTagKey)).size > 8) fail(400, 'เทคโนโลยีและทักษะรวมกันได้ไม่เกิน 8 รายการ');
  if (input.site && input.site !== keptSite && !await first(db, 'SELECT 1 FROM sites WHERE team_id=? AND id=?', user.team_id, input.site)) {
    fail(400, 'ไม่พบไซต์ที่เลือก');
  }
  const chosen = Array.isArray(body.participants) ? body.participants.map(String) : [];
  const people = [...new Set([...chosen, input.owner])];
  if (people.length > aarPeople) fail(400, `เลือกผู้ร่วมทบทวนได้ไม่เกิน ${aarPeople} คน`);
  for (const id of people) if (!await aarMember(db, user.team_id, id)) fail(400, 'เลือกได้เฉพาะสมาชิกที่ใช้งานอยู่ในทีม');
  return { ...input, people };
}

const aarSetPeople = async (tx: Transaction, team: string, round: string, people: string[]) => {
  await tx.prepare('DELETE FROM aar_participants WHERE team_id=? AND round_id=?').bind(team, round).run();
  for (const id of people) await tx.prepare('INSERT INTO aar_participants(team_id,round_id,user_id) VALUES (?,?,?)').bind(team, round, id).run();
};

async function createAarRound(db: Database, user: Actor, now: string, body: JsonBody) {
  const key = textField(body.request_key, 'รหัสคำขอ', 64);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT id FROM aar_rounds_all WHERE team_id=? AND created_by=? AND request_key=?', user.team_id, user.id, key);
    if (old) return { id: old.id };
    const input = await aarRoundInput(tx, user, body, null);
    const id = crypto.randomUUID();
    await tx.prepare(`INSERT INTO aar_rounds(id,team_id,owner_id,title,project,format,company,period,site_id,technologies,skills,request_key,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, user.team_id, input.owner, input.title, input.project, input.format, input.company, input.period, input.site, JSON.stringify(input.technologies),
        JSON.stringify(input.skills), key, user.id, now, now).run();
    // Whoever opens the round stays on it even after naming someone else to run it.
    await aarSetPeople(tx, user.team_id, id, [...new Set([...input.people, user.id])]);
    await auditEvent(tx, user, now, 'knowledge.aar.open', id, {});
    return { id };
  });
}

async function saveAarRound(db: Database, user: Actor, now: string, id: string, body: JsonBody) {
  const version = textField(body.version, 'รุ่นข้อมูล', 40);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await aarRoundFor(tx, user, id);
    if (old.owner_id !== user.id) forbidden();
    if (old.updated_at !== version) conflict();
    const input = await aarRoundInput(tx, user, { owner_id: old.owner_id, format: old.format, ...body }, old.site_id);
    await tx.prepare(`UPDATE aar_rounds SET owner_id=?,title=?,project=?,format=?,company=?,period=?,site_id=?,technologies=?,skills=?,updated_at=? WHERE team_id=? AND id=?`)
      .bind(input.owner, input.title, input.project, input.format, input.company, input.period, input.site, JSON.stringify(input.technologies),
        JSON.stringify(input.skills), afterVersion(now, old.updated_at), user.team_id, id).run();
    await aarSetPeople(tx, user.team_id, id, input.people);
    return { id };
  });
}

async function aarCardInput(db: Transaction, user: Actor, body: JsonBody, keptOwner: string | null) {
  const section = choice(body.section, aarSections, 'หัวข้อ');
  const text = textField(body.body, 'ข้อความ', 2000);
  const follow = section === 'next';
  const owner = follow ? textField(body.owner_id, 'ผู้รับผิดชอบ', 100, false) : null;
  const due = follow && body.due_on ? calendarDate(body.due_on, 'กำหนดเวลา') : null;
  if (owner && owner !== keptOwner && !await aarMember(db, user.team_id, owner)) fail(400, 'ผู้รับผิดชอบต้องเป็นสมาชิกที่ใช้งานอยู่ในทีม');
  return { section, body: text, owner, due };
}

async function createAarCard(db: Database, user: Actor, now: string, roundId: string, body: JsonBody) {
  const key = textField(body.request_key, 'รหัสคำขอ', 64);
  const items = evidenceInput(body.items ?? []);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    await aarRoundFor(tx, user, roundId);
    const old = await first(tx, 'SELECT id FROM aar_cards_all WHERE team_id=? AND author_id=? AND request_key=?', user.team_id, user.id, key);
    if (old) return { id: old.id };
    const input = await aarCardInput(tx, user, body, null);
    const id = crypto.randomUUID();
    await tx.prepare(`INSERT INTO aar_cards(id,team_id,round_id,section,body,owner_id,due_on,author_id,request_key,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, user.team_id, roundId, input.section, input.body, input.owner, input.due, user.id, key, now, now).run();
    await replaceEvidence(tx, user, now, 'aar', id, items);
    return { id };
  });
}

// The author changes anything; the round owner may move a card and set who follows up, never rewrite it.
async function saveAarCard(db: Database, user: Actor, now: string, cardId: string, body: JsonBody) {
  const version = textField(body.version, 'รุ่นข้อมูล', 40);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT * FROM aar_cards WHERE team_id=? AND id=?', user.team_id, cardId);
    if (!old) notFound();
    const round = await aarRoundFor(tx, user, old.round_id);
    const author = old.author_id === user.id;
    if (!author && round.owner_id !== user.id) forbidden();
    if (old.updated_at !== version) conflict();
    const input = await aarCardInput(tx, user, body, old.owner_id);
    if (!author && (input.body !== old.body || body.items !== undefined)) forbidden();
    const when = afterVersion(now, old.updated_at);
    await tx.prepare('UPDATE aar_cards SET section=?,body=?,owner_id=?,due_on=?,updated_at=? WHERE team_id=? AND id=?')
      .bind(input.section, input.body, input.owner, input.due, when, user.team_id, cardId).run();
    if (body.items !== undefined) await replaceEvidence(tx, user, when, 'aar', cardId, evidenceInput(body.items));
    return { id: cardId };
  });
}

// Inside the post's own transaction: the row lock makes a second summary of one round wait, then be refused.
async function aarClaimSummary(tx: Transaction, user: Actor, roundId: string) {
  const round = await aarRoundFor(tx, user, roundId);
  if (round.owner_id !== user.id) forbidden();
  const locked = await first(tx, 'SELECT post_id FROM aar_rounds_all WHERE team_id=? AND id=? FOR UPDATE', user.team_id, roundId);
  if (locked!.post_id) fail(409, 'รอบนี้มีบทสรุปแล้ว เปิดบทสรุปเดิมเพื่อแก้ไข');
}

// The cards the owner chose, kept by the server so each card's author can be credited. Only cards of this round count.
async function aarLinkCards(tx: Transaction, user: Actor, roundId: string, postId: string, cardIds: unknown): Promise<void> {
  const ids = Array.isArray(cardIds) ? [...new Set(cardIds.map((id) => textField(id, 'การ์ด', 100)))] : [];
  if (ids.length > 100) fail(400, 'เลือกการ์ดเข้าบทสรุปได้ไม่เกิน 100 ใบ');
  for (const id of ids) {
    await tx.prepare(`INSERT INTO aar_summary_cards(team_id,post_id,card_id)
      SELECT ?,?,c.id FROM aar_cards c WHERE c.team_id=? AND c.round_id=? AND c.id=? ON CONFLICT DO NOTHING`)
      .bind(user.team_id, postId, user.team_id, roundId, id).run();
  }
}

const aarLinkSummary = (tx: Transaction, user: Actor, now: string, roundId: string, postId: string) =>
  tx.prepare('UPDATE aar_rounds SET post_id=?,updated_at=? WHERE team_id=? AND id=?').bind(postId, now, user.team_id, roundId).run();
