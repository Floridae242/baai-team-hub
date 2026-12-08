// "หาคนช่วย": matches people from what this viewer may already see. Scores are never used here.
const wordList = (value: unknown): string[] => [...new Set(String(value ?? '').split(/[,\n]/).map((item) => item.trim().replace(/\s+/gu, ' ')).filter(Boolean))].slice(0, 8);

// Latin words must stand alone, so "SAP" does not match "WhatsApp"; Thai has no word spaces.
function mentions(text: unknown, word: string): boolean {
  const haystack = String(text ?? '').normalize('NFKC').toLowerCase();
  const needle = word.normalize('NFKC').toLowerCase();
  if (!/^[\x20-\x7e]+$/.test(needle)) return haystack.includes(needle);
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(haystack);
}

interface Term { name: string; key: string; variants: string[] }

async function vocabulary(db: Transaction, team: string): Promise<{ term: (name: string) => Term; known: string[] }> {
  const [tags, aliases, demands] = await Promise.all([
    all(db, 'SELECT tag_key,name FROM tags WHERE team_id=?', team),
    all(db, 'SELECT alias_key,tag_key FROM tag_aliases WHERE team_id=?', team),
    all(db, 'SELECT title FROM skill_demands WHERE team_id=?', team),
  ]);
  const alias = new Map(aliases.map((row) => [row.alias_key, row.tag_key]));
  const term = (name: string): Term => {
    const key = knowledgeTagKey(name);
    const canonical = alias.get(key) ?? key;
    const variants = [...new Set([key, canonical, ...aliases.filter((row) => row.tag_key === canonical).map((row) => row.alias_key)])];
    return { name, key: canonical, variants };
  };
  const known = [...tags.map((row) => row.name), ...aliases.map((row) => row.alias_key), ...demands.map((row) => row.title)];
  return { term, known };
}

// Known tag, alias and skill names found in the text become suggestions the searcher can edit.
function suggested(vocab: { term: (name: string) => Term; known: string[] }, text: string): string[] {
  const found = new Map<string, string>();
  for (const name of vocab.known) {
    if (mentions(text, name)) found.set(vocab.term(name).key, found.get(vocab.term(name).key) ?? name);
  }
  return [...found.values()].slice(0, 6);
}

interface Facts { members: Row[]; posts: Row[]; answers: Row[]; proposals: Row[]; availability: Row[]; cards: Row[]; showcases: Row[]; records: Row[]; assessments: Row[] }

async function finderFacts(db: Transaction, user: Actor): Promise<Facts> {
  const team = user.team_id;
  const [members, posts, answers, proposals, availability] = await Promise.all([
    all(db, `SELECT u.id,u.display_name,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.active=1 AND u.id<>?`, team, user.id),
    all(db, `SELECT p.id,p.author_id,p.contact_id,p.type,p.title,p.summary,p.published_at,
        (SELECT COALESCE(json_agg(tag_key),'[]') FROM post_tags WHERE team_id=p.team_id AND post_id=p.id) AS tags
      FROM knowledge_posts p WHERE p.team_id=? AND p.status='published'`, team),
    all(db, `SELECT r.author_id,t.id,t.title,t.body,r.body AS reply,r.created_at FROM community_solutions s
      JOIN community_replies r ON r.team_id=s.team_id AND r.id=s.reply_id
      JOIN community_topics t ON t.team_id=s.team_id AND t.id=s.topic_id
      WHERE s.team_id=? AND r.author_id<>t.author_id AND t.hidden_at IS NULL AND r.hidden_at IS NULL`, team),
    all(db, 'SELECT id,author_id,title,problem,team_use,updated_at FROM ndp_proposals WHERE team_id=?', team),
    all(db, 'SELECT user_id,status,until_on,topics,note,updated_at FROM help_availability WHERE team_id=?', team),
  ]);
  // Portfolios follow their owner's audience; learning records and self-assessments stay with the lead.
  const lead = user.role === 'lead';
  const guard = [team, ...actorBindings(user, 'lead')];
  const opened = lead ? [] : (await all(db, "SELECT user_id FROM portfolios WHERE team_id=? AND audience='lead'", team)).map((row) => row.user_id);
  const [everyCard, everyShowcase] = await Promise.all([
    all(db, 'SELECT id,user_id,title,role_text,outcome,happened_on FROM portfolio_cards WHERE team_id=? AND hidden=0', team),
    all(db, 'SELECT user_id,skills,ask_me FROM portfolios WHERE team_id=?', team),
  ]);
  const cards = everyCard.filter((row) => !opened.includes(row.user_id));
  const showcases = everyShowcase.filter((row) => !opened.includes(row.user_id));
  const [records, assessments] = lead ? await Promise.all([
    all(db, `SELECT user_id,title,issuer,completed_on FROM learning_records WHERE team_id=? AND ${actorAllowed('lead')}`, ...guard),
    all(db, `SELECT a.user_id,d.title,a.level,a.updated_at FROM skill_assessments a JOIN skill_demands d ON d.team_id=a.team_id AND d.id=a.demand_id
      WHERE a.team_id=? AND a.level>0 AND ${actorAllowed('lead')} ORDER BY a.updated_at DESC`, ...guard),
  ]) : [[], []];
  return { members, posts, answers, proposals, availability, cards, showcases, records, assessments };
}

const typeLabel = (type: string): string => knowledgeTypeNames[type]!;

// Every entry says where it came from, so the reason shown can be checked.
function personEvidence(facts: Facts, person: Row, terms: Term[]): Row {
  const works: Row[] = [];
  const claims: Row[] = [];
  const matched = new Set<string>();
  const hits = (test: (term: Term) => boolean): string[] => terms.filter(test).map((term) => term.name);
  const textHit = (...texts: unknown[]): string[] => hits((term) => term.variants.some((word) => mentions(texts.join(' '), word)));
  const work = (list: Row[], entry: Row): void => {
    if (!entry.skills.length) return;
    entry.skills.forEach((skill: string) => matched.add(skill));
    list.push(entry);
  };
  for (const post of facts.posts) {
    const shared = post.author_id === person.id;
    if (!shared && post.contact_id !== person.id) continue;
    const tags = typeof post.tags === 'string' ? JSON.parse(post.tags) : post.tags;
    const skills = [...new Set([...hits((term) => tags.includes(term.key)), ...textHit(post.title, post.summary)])];
    work(works, { kind: 'post', id: post.id, title: post.title, detail: post.summary, skills, date: post.published_at,
      role: shared ? `เป็นผู้แชร์ ${typeLabel(post.type)}` : `เป็นผู้ติดต่อของ ${typeLabel(post.type)}`, label: typeLabel(post.type) });
  }
  for (const card of facts.cards.filter((row) => row.user_id === person.id)) {
    work(works, { kind: 'portfolio', id: card.id, title: card.title, detail: card.outcome, date: card.happened_on, label: 'ผลงานในพอร์ต',
      skills: textHit(card.title, card.role_text, card.outcome), role: card.role_text ? `บทบาท: ${card.role_text}` : 'ยังไม่ระบุบทบาท' });
  }
  for (const answer of facts.answers.filter((row) => row.author_id === person.id)) {
    work(works, { kind: 'community', id: answer.id, title: answer.title, detail: answer.reply, date: answer.created_at,
      skills: textHit(answer.title, answer.body, answer.reply), role: 'คำตอบถูกเลือกว่าช่วยได้', label: 'ชุมชน' });
  }
  for (const proposal of facts.proposals.filter((row) => row.author_id === person.id)) {
    work(works, { kind: 'ndp', id: proposal.id, title: proposal.title, detail: proposal.team_use, date: proposal.updated_at,
      skills: textHit(proposal.title, proposal.problem, proposal.team_use), role: 'เป็นผู้เสนอ', label: 'ข้อเสนอ NDP' });
  }
  const available = facts.availability.find((row) => row.user_id === person.id);
  const showcase = facts.showcases.find((row) => row.user_id === person.id);
  work(claims, { kind: 'declared', title: available?.topics, role: 'เจ้าตัวระบุว่าช่วยได้', skills: textHit(available?.topics ?? '') });
  work(claims, { kind: 'showcase', title: [showcase?.skills, showcase?.ask_me].filter(Boolean).join(' · '), role: 'ระบุในพอร์ต',
    skills: textHit(showcase?.skills ?? '', showcase?.ask_me ?? '') });
  for (const record of facts.records.filter((row) => row.user_id === person.id)) {
    work(claims, { kind: 'learning', title: `${record.title} · ${record.issuer}`, date: record.completed_on,
      role: 'บันทึกการเรียนรู้ (สมาชิกแจ้งเอง ยังไม่ยืนยัน)', skills: textHit(record.title) });
  }
  const assessments = facts.assessments.filter((row) => row.user_id === person.id).map((row) =>
    ({ title: row.title, level: row.level, date: row.updated_at, skills: textHit(row.title) })).filter((row) => row.skills.length);
  assessments.forEach((row) => row.skills.forEach((skill) => matched.add(skill)));
  return { works, claims, assessments, matched, available };
}

const readiness: Record<string, number> = { available: 0, limited: 1, busy: 3 };

async function findPeople(db: Transaction, user: Actor, params: URLSearchParams, now: string): Promise<Row> {
  await requireActor(db, user);
  const sourceParam = textField(params.get('from'), 'รายการต้นทาง', 120, false);
  const [sourceKind, sourceId] = sourceParam ? sourceParam.split(':') : [];
  const source = sourceKind ? await helpSource(db, user, sourceKind, sourceId) : null;
  const q = textField(params.get('q'), 'ปัญหาหรือคำค้น', 300, false) ?? '';
  // A skill demand brings its own period; dates already past are not offered.
  const today = bangkokDay(now);
  const upcoming = source?.ends_on >= today;
  const start = params.get('start') ? calendarDate(params.get('start'), 'วันที่เริ่ม') : upcoming ? source!.starts_on : null;
  const end = params.get('end') ? calendarDate(params.get('end'), 'วันที่สิ้นสุด') : upcoming ? source!.ends_on : null;
  const vocab = await vocabulary(db, user.team_id);
  // An explicit list, even an empty one, is the searcher's edit and is kept as typed.
  let must = params.has('must') ? wordList(params.get('must')) : suggested(vocab, [q, source?.text].join(' '));
  const nice = wordList(params.get('nice'));
  if (!must.length && !nice.length && q) must = wordList(q);
  const skills = { must, nice };
  const found = { source: source && { kind: source.kind, id: source.id, title: source.title, parent: source.parent }, skills, q, start, end };
  if (!must.length && !nice.length) return { ...found, people: [] };
  const terms = [...must, ...nice].map(vocab.term);
  const facts = await finderFacts(db, user);
  const neededFrom = start > today ? start : today;
  const people = facts.members.map((person) => {
    const { works, claims, assessments, matched, available } = personEvidence(facts, person, terms);
    // A note that expired before the help is needed counts as not stated.
    const current = available?.status && !(available.until_on && available.until_on < neededFrom) ? available : null;
    return {
      id: person.id, display_name: person.display_name, role: person.role, team_name: user.team_name,
      matched_must: must.filter((name) => matched.has(name)), missing: must.filter((name) => !matched.has(name)),
      matched_nice: nice.filter((name) => matched.has(name)),
      works: works.sort((a: Row, b: Row) => b.skills.length - a.skills.length || String(b.date).localeCompare(String(a.date))).slice(0, 3),
      work_count: works.length, claims, assessments,
      availability: current && { status: current.status, until_on: current.until_on, note: current.note, updated_at: current.updated_at },
    };
  }).filter((person) => person.matched_must.length || person.matched_nice.length);
  people.sort((a, b) => b.matched_must.length - a.matched_must.length || b.work_count - a.work_count ||
    (readiness[a.availability?.status] ?? 2) - (readiness[b.availability?.status] ?? 2) ||
    b.matched_nice.length - a.matched_nice.length || a.display_name.localeCompare(b.display_name, 'th'));
  return { ...found, people: people.slice(0, 30) };
}
