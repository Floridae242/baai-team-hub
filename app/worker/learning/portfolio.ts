// Portfolio showcase: decoration and card layout. Learning records and posts stay where they were.
const scenes = ['office', 'aar', 'ctc', 'ndp'];
const accents = ['violet', 'mint', 'peach', 'rose'];
const frameChoices = ['plain', 'pixel', 'double'];
const focuses = ['top', 'center', 'bottom'];
const cardTypes = ['project', 'poc', 'aar', 'certificate', 'learning'];
const sectionKeys = ['featured', 'collection', 'projects', 'certificates', 'learning', 'timeline'];
const defaultSections = sectionKeys.map((key) => ({ key, shown: ['featured', 'collection', 'timeline'].includes(key) }));
const themes = ['honey', 'midnight', 'mountain', 'datalab'];
const avatarRings = [...themes, ...themes.map((theme) => theme + '-deco')];
const maxStickers = 8;
// The Pixel Art look added by migration 016. A portfolio saved before it has none of this, and a save that does not
// send these fields (the old screen) keeps what is stored.
const art = { cover_art: null, focus_x: null, focus_y: null, card_frame: null, divider: null, avatar_ring: null, stickers: '[]' };
const decoration = { scene: 'office', accent: 'violet', frame: 'plain', focus: 'center', cover_mode: 'scene', ...art };
const blankProfile = { intro: null, ask_me: null, skills: null, ...decoration, cover_file_id: null, avatar_file_id: null, audience: 'team', updated_at: null };

const optionalChoice = (value: unknown, allowed: string[], label: string): string | null => value === null || value === '' ? null : choice(value, allowed, label);
const percent = (value: unknown, label: string, low = 0, high = 100): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) fail(400, `${label}ต้องอยู่ระหว่าง ${low} ถึง ${high}`);
  return Math.round(value * 10) / 10;
};
const stickerArt = themes.flatMap((theme) => [1, 2, 3, 4].map((number) => `sticker-${theme}-${number}`));

function stickersInput(value: unknown): string {
  if (!Array.isArray(value) || value.length > maxStickers) fail(400, `วางสติกเกอร์ได้ไม่เกิน ${maxStickers} ชิ้น`);
  const seen = new Set<string>();
  return JSON.stringify(value.map((item) => {
    const id = textField(item?.id, 'รหัสสติกเกอร์', 36);
    if (seen.has(id)) fail(400, 'รหัสสติกเกอร์ซ้ำกัน');
    seen.add(id);
    return {
      id, art: choice(item.art, stickerArt, 'สติกเกอร์'), x: percent(item.x, 'ตำแหน่งแนวนอน'), y: percent(item.y, 'ตำแหน่งแนวตั้ง'),
      size: percent(item.size, 'ขนาดสติกเกอร์', 6, 60), z: Math.round(percent(item.z, 'ชั้นสติกเกอร์', 0, 50)),
    };
  }));
}

// What the Pixel Art fields of a save become. A field the request leaves out keeps the stored value.
function artInput(body: JsonBody, old: Row | null): Row {
  const keep = (name: string) => body[name] === undefined;
  const before = (name: string) => old?.[name] ?? (art as Row)[name];
  const focus = (name: string, label: string) => keep(name) ? before(name) : body[name] === null ? null : Math.round(percent(body[name], label));
  return {
    cover_art: keep('cover_art') ? before('cover_art') : optionalChoice(body.cover_art, themes, 'ภาพปกพิกเซล'),
    focus_x: focus('focus_x', 'จุดโฟกัสแนวนอน'), focus_y: focus('focus_y', 'จุดโฟกัสแนวตั้ง'),
    card_frame: keep('card_frame') ? before('card_frame') : optionalChoice(body.card_frame, themes, 'กรอบการ์ด'),
    divider: keep('divider') ? before('divider') : optionalChoice(body.divider, themes, 'เส้นคั่น'),
    avatar_ring: keep('avatar_ring') ? before('avatar_ring') : optionalChoice(body.avatar_ring, avatarRings, 'กรอบรูปโปรไฟล์'),
    stickers: keep('stickers') ? before('stickers') : stickersInput(body.stickers),
  };
}

async function readPortfolio(db: Transaction, user: Actor, params: URLSearchParams) {
  await requireActor(db, user);
  const ownerId = textField(params.get('member'), 'รหัสสมาชิก', 100, false) ?? user.id;
  if (!await portfolioAudience(db, user, ownerId)) forbidden();
  const owner = await first(db, `SELECT u.id,u.display_name,m.role FROM memberships m JOIN users u ON u.id=m.user_id
    WHERE m.team_id=? AND m.user_id=?`, user.team_id, ownerId);
  const [row, cards, posts] = await Promise.all([
    first(db, 'SELECT * FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, ownerId),
    all(db, `SELECT id,type,title,role_text,outcome,happened_on,cover_file_id,featured,hidden,position,created_at,updated_at
      FROM portfolio_cards WHERE team_id=? AND user_id=? ${ownerId === user.id ? '' : 'AND hidden=0'}
      ORDER BY position,created_at,id`, user.team_id, ownerId),
    all(db, `SELECT id,type,title,published_at FROM knowledge_posts WHERE team_id=? AND author_id=? AND status='published'
      ORDER BY published_at DESC,id LIMIT 20`, user.team_id, ownerId),
  ]);
  const evidence = await listEvidence(db, user, 'card', cards.map((card) => card.id));
  // What the owner wears is decided on the server (earned and still valid); the page only draws it.
  const { equipped } = await readAchievements(db, user, ownerId, new Date().toISOString());
  const profile: Row = row ? { ...row, sections: JSON.parse(row.sections), stickers: JSON.parse(row.stickers ?? '[]') } : { ...blankProfile, sections: defaultSections, stickers: [] };
  delete profile.team_id;
  delete profile.user_id;
  return {
    owner, can_edit: ownerId === user.id, profile, posts, equipped,
    cards: cards.map((card) => ({ ...card, evidence: evidence.filter((item) => item.target_id === card.id) })),
  };
}

// The member profile is the work-contact card. It shares one row with the portfolio, so the owner's
// audience setting also covers the introduction written here.
async function readProfile(db: Transaction, user: Actor, params: URLSearchParams) {
  await requireActor(db, user);
  const ownerId = textField(params.get('member'), 'รหัสสมาชิก', 100, false) ?? user.id;
  const owner = await first(db, `SELECT u.id,u.display_name,m.role FROM memberships m JOIN users u ON u.id=m.user_id
    WHERE m.team_id=? AND m.user_id=? AND m.active=1`, user.team_id, ownerId);
  if (!owner) notFound();
  const visible = await portfolioAudience(db, user, ownerId);
  const row = visible ? await first(db, 'SELECT intro,ask_me,skills,avatar_file_id,updated_at FROM portfolios WHERE team_id=? AND user_id=?',
    user.team_id, ownerId) : null;
  const achievements = await readAchievements(db, user, ownerId, new Date().toISOString());
  return {
    owner, can_edit: ownerId === user.id, visible, achievements,
    intro: row?.intro ?? null, ask_me: row?.ask_me ?? null, skills: row?.skills ?? null,
    avatar_file_id: row?.avatar_file_id ?? null, updated_at: row?.updated_at ?? null,
  };
}

async function saveProfile(db: Database, user: Actor, now: string, body: JsonBody) {
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT * FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, user.id);
    const profile = {
      ...(old ?? { ...blankProfile, sections: JSON.stringify(defaultSections) }),
      intro: textField(body.intro, 'คำแนะนำตัว', 500, false),
      ask_me: textField(body.ask_me, 'เรื่องที่ถามฉันได้', 300, false),
      avatar_file_id: await ownImage(tx, user, body.avatar_file_id, 'รูปโปรไฟล์'),
    };
    return { updated_at: await writeProfile(tx, user, now, profile, version) };
  });
}

async function ownImage(tx: Transaction, user: Actor, value: unknown, label: any) {
  const id = textField(value, label, 100, false);
  if (id && !await first(tx, "SELECT 1 FROM files WHERE team_id=? AND id=? AND owner_id=? AND mime LIKE 'image/%'",
    user.team_id, id, user.id)) fail(400, `${label}ต้องเป็นรูปที่คุณอัปโหลด`);
  return id;
}

function sectionsInput(value: unknown) {
  if (!Array.isArray(value) || value.length !== sectionKeys.length ||
      sectionKeys.some((key) => value.filter((item) => item?.key === key).length !== 1)) {
    fail(400, 'ลำดับส่วนของพอร์ตไม่ถูกต้อง');
  }
  return value.map((item) => ({ key: item.key, shown: item.shown === true }));
}

async function writeProfile(tx: Transaction, user: Actor, now: string, profile: any, version: string | null) {
  const old = await first(tx, 'SELECT updated_at FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, user.id);
  if ((old?.updated_at ?? null) !== version) conflict();
  const when = afterVersion(now, old?.updated_at);
  const columns = ['intro', 'ask_me', 'skills', 'scene', 'accent', 'frame', 'focus', 'cover_mode', 'cover_file_id', 'avatar_file_id', 'sections', 'audience',
    'cover_art', 'focus_x', 'focus_y', 'card_frame', 'divider', 'avatar_ring', 'stickers'];
  await tx.prepare(`INSERT INTO portfolios(team_id,user_id,${columns.join()},updated_at)
    VALUES (?,?,${columns.map(() => '?').join()},?)
    ON CONFLICT(team_id,user_id) DO UPDATE SET ${columns.map((name) => `${name}=excluded.${name}`).join()},updated_at=excluded.updated_at`)
    .bind(user.team_id, user.id, ...columns.map((name) => profile[name]), when).run();
  return when;
}

async function savePortfolio(db: Database, user: Actor, now: string, body: JsonBody) {
  const version = optionalVersion(body.version);
  const order = Array.isArray(body.order) ? body.order.map(String) : fail(400, 'ลำดับการ์ดไม่ถูกต้อง');
  const hidden = new Set(Array.isArray(body.hidden) ? body.hidden.map(String) : []);
  const featured = textField(body.featured, 'ผลงานเด่น', 100, false);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const stored = await first(tx, 'SELECT * FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, user.id);
    const look = artInput(body, stored);
    const profile = {
      ...look,
      intro: textField(body.intro, 'คำแนะนำตัว', 500, false),
      ask_me: textField(body.ask_me, 'เรื่องที่ถามฉันได้', 300, false),
      skills: textField(body.skills, 'ทักษะที่อยากโชว์', 300, false),
      scene: choice(body.scene, scenes, 'ฉาก'),
      accent: choice(body.accent, accents, 'สีเน้น'),
      frame: choice(body.frame, frameChoices, 'กรอบ'),
      focus: choice(body.focus, focuses, 'ตำแหน่งภาพ'),
      cover_mode: choice(body.cover_mode, ['scene', 'image', 'art'], 'ภาพปก'),
      cover_file_id: await ownImage(tx, user, body.cover_file_id, 'ภาพปก'),
      avatar_file_id: await ownImage(tx, user, body.avatar_file_id, 'รูปโปรไฟล์'),
      sections: JSON.stringify(sectionsInput(body.sections)),
      audience: choice(body.audience ?? (await first(tx, 'SELECT audience FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, user.id))?.audience ?? 'team',
        ['team', 'lead'], 'ผู้ชมพอร์ต'),
    };
    if (profile.cover_mode === 'art' && !look.cover_art) fail(400, 'เลือกภาพปกพิกเซลก่อน');
    const mine = (await all(tx, 'SELECT id FROM portfolio_cards WHERE team_id=? AND user_id=?', user.team_id, user.id)).map((row) => row.id);
    if (order.length !== mine.length || mine.some((id) => !order.includes(id)) || (featured && !mine.includes(featured))) conflict();
    const updated_at = await writeProfile(tx, user, now, profile, version);
    // Clear first: only one card may be featured at any moment.
    await tx.prepare('UPDATE portfolio_cards SET featured=0 WHERE team_id=? AND user_id=?').bind(user.team_id, user.id).run();
    for (const [position, id] of order.entries()) {
      await tx.prepare('UPDATE portfolio_cards SET position=?,hidden=?,featured=? WHERE team_id=? AND user_id=? AND id=?')
        .bind(position, hidden.has(id) ? 1 : 0, id === featured ? 1 : 0, user.team_id, user.id, id).run();
    }
    return { updated_at };
  });
}

// Only the look goes back to the start; cards, files, records and pictures stay.
async function resetDecoration(db: Database, user: Actor, now: string, body: JsonBody) {
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const old = await first(tx, 'SELECT * FROM portfolios WHERE team_id=? AND user_id=?', user.team_id, user.id);
    if (!old) return { updated_at: null };
    return { updated_at: await writeProfile(tx, user, now,
      { ...old, ...decoration, sections: JSON.stringify(defaultSections) }, optionalVersion(body.version)) };
  });
}

async function saveCard(db: Database, user: Actor, now: string, id: string | undefined, body: JsonBody) {
  const type = choice(body.type, cardTypes, 'ประเภทผลงาน');
  const title = textField(body.title, 'ชื่อผลงาน', 150);
  const role = textField(body.role_text, 'บทบาทของฉัน', 200, false);
  const outcome = textField(body.outcome, 'สรุปผล', 500, false);
  const happened = body.happened_on ? calendarDate(body.happened_on, 'วันที่') : null;
  const items = evidenceInput(body.evidence ?? []);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    const cover = textField(body.cover_file_id, 'ภาพปกการ์ด', 100, false);
    if (cover && !items.some((item) => item.file_id === cover)) fail(400, 'ภาพปกต้องเป็นรูปที่แนบในการ์ดนี้');
    if (cover && !await first(tx, "SELECT 1 FROM files WHERE team_id=? AND id=? AND mime LIKE 'image/%'", user.team_id, cover)) {
      fail(400, 'ภาพปกต้องเป็นรูปภาพ');
    }
    const cardId = id || crypto.randomUUID();
    if (id) {
      const old = await first(tx, 'SELECT updated_at FROM portfolio_cards WHERE team_id=? AND user_id=? AND id=?', user.team_id, user.id, id);
      if (!old) notFound();
      if (optionalVersion(body.version) !== old.updated_at) conflict();
      await tx.prepare(`UPDATE portfolio_cards SET type=?,title=?,role_text=?,outcome=?,happened_on=?,updated_at=?
        WHERE team_id=? AND user_id=? AND id=?`)
        .bind(type, title, role, outcome, happened, afterVersion(now, old.updated_at), user.team_id, user.id, id).run();
    } else {
      const { total } = (await first(tx, 'SELECT COUNT(*) AS total FROM portfolio_cards WHERE team_id=? AND user_id=?', user.team_id, user.id))!;
      if (total >= 40) fail(400, 'มีการ์ดผลงานได้ไม่เกิน 40 ใบ');
      await tx.prepare(`INSERT INTO portfolio_cards(id,team_id,user_id,type,title,role_text,outcome,happened_on,position,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(cardId, user.team_id, user.id, type, title, role, outcome, happened, total, now, now).run();
    }
    await replaceEvidence(tx, user, now, 'card', cardId, items);
    await tx.prepare('UPDATE portfolio_cards SET cover_file_id=? WHERE team_id=? AND id=?').bind(cover, user.team_id, cardId).run();
    return { id: cardId };
  });
}

// The card goes to the trash with its attachments untouched, so restoring brings both back.
async function deleteCard(db: Database, user: Actor, now: string, id: string) {
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    if (!await mayEdit(tx, user, 'card', id)) notFound();
    await tx.prepare('UPDATE portfolio_cards SET featured=0 WHERE team_id=? AND user_id=? AND id=?').bind(user.team_id, user.id, id).run();
    await markDeleted(tx, user, now, 'card', id, null);
    await auditEvent(tx, user, now, 'trash.delete', id, { type: (trashTypes.card as any).label, role: user.role });
    return { id };
  });
}

// What the viewer may see of each colleague, for finding a portfolio by name, skill or tag.
async function readDirectory(db: Transaction, user: Actor) {
  await requireActor(db, user);
  const team = user.team_id;
  const [members, showcases, cards, tags] = await Promise.all([
    all(db, `SELECT u.id,u.display_name,m.role FROM memberships m JOIN users u ON u.id=m.user_id
      WHERE m.team_id=? AND m.active=1 ORDER BY u.display_name,u.id`, team),
    all(db, 'SELECT user_id,skills,ask_me,audience FROM portfolios WHERE team_id=?', team),
    all(db, 'SELECT user_id,title FROM portfolio_cards WHERE team_id=? AND hidden=0', team),
    all(db, `SELECT DISTINCT p.author_id,t.name FROM knowledge_posts p JOIN post_tags pt ON pt.team_id=p.team_id AND pt.post_id=p.id
      JOIN tags t ON t.team_id=pt.team_id AND t.tag_key=pt.tag_key WHERE p.team_id=? AND p.status='published' ORDER BY t.name`, team),
  ]);
  return { members: members.map((member) => {
    const showcase = showcases.find((row) => row.user_id === member.id);
    const open = member.id === user.id || user.role === 'lead' || (showcase?.audience ?? 'team') === 'team';
    return { ...member, portfolio_open: open, skills: open ? showcase?.skills ?? null : null, ask_me: open ? showcase?.ask_me ?? null : null,
      works: open ? cards.filter((card) => card.user_id === member.id).map((card) => card.title) : [],
      tags: tags.filter((row) => row.author_id === member.id).map((row) => row.name) };
  }) };
}
