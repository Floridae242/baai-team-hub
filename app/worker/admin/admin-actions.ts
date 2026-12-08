// Every Admin Center change: plan what it touches, show that, apply exactly that, and record it.
const bulkLimit = 100;

const placeholders = (ids: any) => ids.map(() => '?').join();
async function pickRows(tx: Transaction, sql: any, team: string, ids: any) {
  const rows = await all(tx, sql.replace('IDS', placeholders(ids)), team, ...ids);
  if (rows.length !== ids.length) notFound();
  return rows;
}

async function chosenMember(tx: Transaction, team: string, body: JsonBody, exclude: any) {
  const id = textField(body.transfer_to, 'ผู้รับผิดชอบใหม่', 100, false);
  if (!id) return null;
  const row = await first(tx, 'SELECT u.id,u.display_name FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.user_id=? AND m.active=1', team, id);
  if (!row || exclude.includes(id)) fail(400, 'ผู้รับผิดชอบใหม่ต้องเป็นสมาชิกอีกคนที่ยังใช้งานอยู่');
  return row;
}

// Moves everything one person holds to another. Private requests are cancelled, not handed over.
async function moveWork(tx: Transaction, user: Actor, now: string, from: any, held: any, to: any) {
  const team = user.team_id;
  for (const site of held.sites) {
    await tx.prepare('INSERT INTO site_assignments(team_id,site_id,user_id) VALUES (?,?,?) ON CONFLICT(team_id,site_id,user_id) DO NOTHING')
      .bind(team, site.id, to.id).run();
    await tx.prepare('DELETE FROM site_assignments WHERE team_id=? AND site_id=? AND user_id=?').bind(team, site.id, from).run();
    await notify(tx, user, now, [[to.id, 'assigned']], { kind: 'site', id: site.id });
  }
  for (const entry of held.entries) {
    await tx.prepare('UPDATE topic_entries SET owner_id=?,updated_by=?,updated_at=? WHERE team_id=? AND id=?').bind(to.id, user.id, now, team, entry.id).run();
  }
  for (const update of held.followups) {
    await tx.prepare('UPDATE site_updates SET followup_owner_id=?,updated_at=? WHERE team_id=? AND id=?').bind(to.id, now, team, update.id).run();
  }
  for (const proposal of held.proposals) {
    await tx.prepare('UPDATE ndp_proposals SET owner_id=? WHERE team_id=? AND id=?').bind(to.id, team, proposal.id).run();
  }
}

async function cancelRequests(tx: Transaction, user: Actor, now: string, requests: any) {
  for (const request of requests) {
    await tx.prepare("UPDATE help_requests SET status='cancelled',updated_at=? WHERE team_id=? AND id=?").bind(now, user.team_id, request.id).run();
    await tx.prepare('INSERT INTO help_request_events(id,team_id,request_id,actor_id,status,note,created_at) VALUES (?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), user.team_id, request.id, user.id, 'cancelled', 'ผู้รับถูกปิดสมาชิก กรุณาส่งคำขอถึงคนอื่น', now).run();
    await notify(tx, user, now, [[request.requester_id, 'help']], { kind: 'help', id: request.id });
  }
}

const workLine = (name: string, held: any) => held.count ? `${name} มีงานติดตาม ${held.count} รายการ (ไซต์ ${held.sites.length} · งาน ${held.entries.length} · ติดตามลูกค้า ${held.followups.length} · ข้อเสนอ ${held.proposals.length})` : null;

async function planMembers(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string) {
  const team = user.team_id;
  const rows = await pickRows(tx, `SELECT u.id,u.display_name AS name,m.role,m.active FROM memberships m JOIN users u ON u.id=m.user_id
    WHERE m.team_id=? AND m.user_id IN (IDS) ORDER BY u.id`, team, ids);
  if (kind !== 'transfer' && ids.includes(user.id)) fail(400, 'ผู้ดูแลเปลี่ยนบทบาทหรือปิดบัญชีของตนเองไม่ได้');
  const role = kind === 'role' ? choice(body.role, ['member', 'lead', 'admin'], 'บทบาท') : null;
  const to: any = kind === 'transfer' || kind === 'deactivate' ? await chosenMember(tx, team, body, ids) : null;
  const lines = [];
  const changes = [];
  let needsOwner = false;
  for (const row of rows) {
    const held = await heldWork(tx, team, row.id);
    const state: Record<string, any> = { role: row.role, active: row.active, held: [held.sites, held.entries, held.followups, held.proposals, held.requests].map((list: any[]) => list.map((item: any) => item.id)) };
    if (kind === 'role') {
      if (row.role === role) continue;
      lines.push(`${row.name}: ${roleNames[row.role as string]} → ${roleNames[role as string]}`, workLine(row.name, held));
      changes.push({ target: row.id, title: row.name, state, before: { role: row.role }, after: { role },
        apply: () => tx.prepare('UPDATE memberships SET role=? WHERE team_id=? AND user_id=?').bind(role, team, row.id).run() });
    } else if (kind === 'activate') {
      if (row.active) continue;
      lines.push(`${row.name}: เปิดใช้งานอีกครั้ง`);
      changes.push({ target: row.id, title: row.name, state, before: { active: 0 }, after: { active: 1 },
        apply: () => tx.prepare('UPDATE memberships SET active=1 WHERE team_id=? AND user_id=?').bind(team, row.id).run() });
    } else if (kind === 'deactivate') {
      if (!row.active) continue;
      lines.push(`${row.name}: ปิดสมาชิก เข้าใช้ Hub ไม่ได้ทันที`, workLine(row.name, held),
        held.requests.length ? `คำขอช่วยงานที่ส่งถึง ${row.name} ${held.requests.length} รายการจะถูกยกเลิก และแจ้งผู้ส่ง` : null);
      needsOwner ||= held.count > 0 && !to;
      changes.push({ target: row.id, title: row.name, state, before: { active: 1 }, after: { active: 0, ...(held.count ? { transferred: held.count, to: to?.display_name } : {}) },
        apply: async () => {
          if (to) await moveWork(tx, user, now, row.id, held, to);
          await cancelRequests(tx, user, now, held.requests);
          await tx.prepare('UPDATE memberships SET active=0 WHERE team_id=? AND user_id=?').bind(team, row.id).run();
        } });
    } else {
      if (!held.count) continue;
      lines.push(workLine(row.name, held));
      needsOwner ||= !to;
      changes.push({ target: row.id, title: row.name, state, before: { owner: row.name, work: held.count }, after: { owner: to?.display_name ?? null },
        apply: () => moveWork(tx, user, now, row.id, held, to) });
    }
  }
  if (needsOwner) lines.push('เลือกผู้รับผิดชอบใหม่ก่อนยืนยัน');
  else if (to) lines.push('งานทั้งหมดย้ายไปที่ ' + to.display_name);
  return { changes, lines, blocked: needsOwner };
}

async function planSites(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string) {
  const team = user.team_id;
  const rows = await pickRows(tx, `SELECT id,site_code || ' · ' || name AS name,active,customer_name,customer_code FROM sites WHERE team_id=? AND id IN (IDS) ORDER BY id`, team, ids);
  const to: any = kind === 'owner' ? await chosenMember(tx, team, body, []) : null;
  if (kind === 'owner' && !to) fail(400, 'เลือกผู้รับผิดชอบใหม่');
  const customer: any = kind === 'customer' ? [textField(body.customer_name, 'ชื่อลูกค้า', 150), textField(body.customer_code, 'รหัสลูกค้า', 50, false)] : null;
  const stamp = (site: any) => tx.prepare('UPDATE sites SET updated_by=?,updated_at=? WHERE team_id=? AND id=?').bind(user.id, now, team, site).run();
  const lines = [];
  const changes = [];
  for (const row of rows) {
    let change;
    if (kind === 'archive' || kind === 'restore') {
      const active = kind === 'restore' ? 1 : 0;
      if (row.active === active) continue;
      const open = (await first(tx, `SELECT count(*) AS total FROM reporting_periods p WHERE p.team_id=? AND p.site_id=? AND p.waived=0
        AND NOT EXISTS (SELECT 1 FROM site_updates u WHERE u.team_id=p.team_id AND u.period_id=p.id)`, team, row.id))!.total;
      lines.push(`${row.name}: ${active ? 'กู้คืน' : `เก็บถาวร (รอบที่ยังไม่ส่ง ${Number(open)} รอบ จะไม่ถูกตาม)`}`);
      change = { before: { active: row.active }, after: { active }, history: active ? 'กู้คืนไซต์' : 'เก็บไซต์ถาวร',
        apply: () => tx.prepare('UPDATE sites SET active=? WHERE team_id=? AND id=?').bind(active, team, row.id).run() };
    } else if (kind === 'owner') {
      const current = await all(tx, `SELECT a.user_id,u.display_name FROM site_assignments a JOIN users u ON u.id=a.user_id
        WHERE a.team_id=? AND a.site_id=? ORDER BY a.user_id`, team, row.id);
      if (current.length === 1 && current[0]!.user_id === to.id) continue;
      if (!row.active) fail(400, 'ไซต์ที่เก็บถาวรต้องกู้คืนก่อนเปลี่ยนผู้รับผิดชอบ');
      const names = current.map((item: any) => item.display_name).join(', ') || 'ยังไม่มี';
      lines.push(`${row.name}: ผู้รับผิดชอบ ${names} → ${to.display_name}`);
      change = { before: { owners: names }, after: { owners: to.display_name }, history: 'เปลี่ยนผู้รับผิดชอบไซต์',
        apply: async () => {
          await tx.prepare('DELETE FROM site_assignments WHERE team_id=? AND site_id=?').bind(team, row.id).run();
          await tx.prepare('INSERT INTO site_assignments(team_id,site_id,user_id) VALUES (?,?,?)').bind(team, row.id, to.id).run();
          await notify(tx, user, now, [[to.id, 'assigned']], { kind: 'site', id: row.id });
        } };
    } else {
      if (row.customer_name === customer[0] && row.customer_code === customer[1]) continue;
      lines.push(`${row.name}: ลูกค้า ${row.customer_name} → ${customer[0]}`);
      change = { before: { customer_name: row.customer_name, customer_code: row.customer_code }, after: { customer_name: customer[0], customer_code: customer[1] },
        history: 'แก้ข้อมูลลูกค้า', apply: () => tx.prepare('UPDATE sites SET customer_name=?,customer_code=? WHERE team_id=? AND id=?').bind(...customer, team, row.id).run() };
    }
    changes.push({ ...change, target: row.id, title: row.name, state: change.before, topic: 'site',
      apply: async () => { await change.apply(); await stamp(row.id); } });
  }
  return { changes, lines };
}

async function planProposals(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string) {
  const team = user.team_id;
  const rows = await pickRows(tx, `SELECT p.id,p.title AS name,p.owner_id,p.archived_at,u.display_name AS owner_name FROM ndp_proposals p
    LEFT JOIN users u ON u.id=p.owner_id WHERE p.team_id=? AND p.id IN (IDS) ORDER BY p.id`, team, ids);
  const to: any = kind === 'owner' ? await chosenMember(tx, team, body, []) : null;
  if (kind === 'owner' && !to) fail(400, 'เลือกผู้รับผิดชอบใหม่');
  const lines = [];
  const changes = [];
  for (const row of rows) {
    if (kind === 'owner') {
      if (row.owner_id === to.id) continue;
      lines.push(`${row.name}: ผู้รับผิดชอบ ${row.owner_name ?? 'ยังไม่ระบุ'} → ${to.display_name}`);
      changes.push({ target: row.id, title: row.name, topic: 'ndp', history: 'เปลี่ยนผู้รับผิดชอบข้อเสนอ', state: { owner: row.owner_id },
        before: { owners: row.owner_name }, after: { owners: to.display_name },
        apply: async () => {
          await tx.prepare('UPDATE ndp_proposals SET owner_id=? WHERE team_id=? AND id=?').bind(to.id, team, row.id).run();
          await notify(tx, user, now, [[to.id, 'assigned']], { kind: 'ndp', id: row.id });
        } });
    } else {
      const archive = kind === 'archive';
      if (Boolean(row.archived_at) === archive) continue;
      lines.push(`${row.name}: ${archive ? 'เก็บถาวร อ่านได้จากลิงก์เดิม แต่เพิ่มข้อมูลไม่ได้' : 'กู้คืน'}`);
      changes.push({ target: row.id, title: row.name, topic: 'ndp', history: archive ? 'เก็บข้อเสนอถาวร' : 'กู้คืนข้อเสนอ', state: { archived: row.archived_at },
        before: { archived: !archive }, after: { archived: archive },
        apply: () => tx.prepare('UPDATE ndp_proposals SET archived_at=?,archived_by=? WHERE team_id=? AND id=?')
          .bind(archive ? now : null, archive ? user.id : null, team, row.id).run() });
    }
  }
  return { changes, lines };
}

// Closing and reopening only. Agreeing the period and level stays with the lead.
async function planSkills(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string) {
  const team = user.team_id;
  const rows = await pickRows(tx, 'SELECT id,title AS name,status,updated_at FROM skill_demands WHERE team_id=? AND id IN (IDS) ORDER BY id', team, ids);
  const status = kind === 'archive' ? 'closed' : 'open';
  const changes = rows.filter((row: Row) => row.status !== status).map((row: Row) => ({
    target: row.id, title: row.name, topic: 'skill', history: status === 'closed' ? 'เก็บหัวข้อทักษะถาวร' : 'กู้คืนหัวข้อทักษะ',
    state: { status: row.status }, before: { status: row.status }, after: { status },
    apply: () => tx.prepare('UPDATE skill_demands SET status=?,updated_by=?,updated_at=? WHERE team_id=? AND id=?')
      .bind(status, user.id, afterVersion(now, row.updated_at), team, row.id).run() }));
  return { changes, lines: changes.map((change: any) => `${change.title}: ${status === 'closed' ? 'เก็บถาวร ปิดรับการประเมิน คำตอบเดิมยังอยู่' : 'เปิดอีกครั้ง'}`) };
}

async function planKnowledge(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string, reason: any) {
  const team = user.team_id;
  const rows = await pickRows(tx, `SELECT id,title AS name,status,source,updated_at FROM knowledge_posts
    WHERE team_id=? AND status IN ('published','archived') AND id IN (IDS) ORDER BY id`, team, ids);
  const source = kind === 'classify' ? (body.source ? choice(body.source, knowledgeSources, 'ที่มา') : null) : null;
  const tags = kind === 'classify' ? [...new Map(String(body.tags ?? '').split(',').map((tag: any) => tag.trim()).filter(Boolean)
    .map((tag: any) => textField(tag, 'แท็ก', 50)).map((tag: any) => [knowledgeTagKey(tag), knowledgeTagName(tag)])).entries()] : [];
  if (kind === 'classify' && (!tags.length || tags.length > 8)) fail(400, 'ใส่แท็ก 1–8 แท็ก คั่นด้วยจุลภาค');
  const touch = (row: Row) => tx.prepare('UPDATE knowledge_posts SET updated_at=?,mutation_id=? WHERE team_id=? AND id=?')
    .bind(afterVersion(now, row.updated_at), crypto.randomUUID(), team, row.id).run();
  const lines = [];
  const changes = [];
  for (const row of rows) {
    const old = (await all(tx, `SELECT t.name FROM post_tags x JOIN tags t ON t.team_id=x.team_id AND t.tag_key=x.tag_key
      WHERE x.team_id=? AND x.post_id=? ORDER BY t.tag_key`, team, row.id)).map((item: any) => item.name);
    const base: Record<string, any> = { target: row.id, title: row.name, state: { status: row.status, at: row.updated_at } };
    if (kind === 'classify') {
      if (row.status !== 'published') continue;
      lines.push(`${row.name}: แท็ก ${old.join(', ') || '-'} → ${tags.map(([, name]) => name).join(', ')}`);
      changes.push({ ...base, before: { tags: old, source: row.source }, after: { tags: tags.map(([, name]) => name), source },
        apply: async () => {
          await tx.prepare('DELETE FROM post_tags WHERE team_id=? AND post_id=?').bind(team, row.id).run();
          for (const [key, name] of tags) {
            await tx.prepare('INSERT INTO tags(team_id,tag_key,name) VALUES (?,?,?) ON CONFLICT(team_id,tag_key) DO NOTHING').bind(team, key, name).run();
            await tx.prepare('INSERT INTO post_tags(team_id,post_id,tag_key) VALUES (?,?,?) ON CONFLICT(team_id,post_id,tag_key) DO NOTHING').bind(team, row.id, key).run();
          }
          await tx.prepare('UPDATE knowledge_posts SET source=? WHERE team_id=? AND id=?').bind(source, team, row.id).run();
          await touch(row);
        } });
    } else {
      const status = kind === 'archive' ? 'archived' : 'published';
      if (row.status === status) continue;
      lines.push(`${row.name}: ${kind === 'archive' ? 'จัดเก็บ สมาชิกจะค้นและเปิดไม่เห็น' : 'กลับมาเผยแพร่'}`);
      changes.push({ ...base, before: { status: row.status }, after: { status },
        apply: async () => {
          await tx.prepare('UPDATE knowledge_posts SET status=?,archive_reason=? WHERE team_id=? AND id=?')
            .bind(status, status === 'archived' ? reason : null, team, row.id).run();
          await touch(row);
        } });
    }
  }
  return { changes, lines };
}

const communityChanges: Record<string, any> = {
  pin: ['pinned_at', true, 'ปักหมุด'], unpin: ['pinned_at', false, 'เลิกปักหมุด'],
  close: ['status', 'closed', 'ปิดรับคำตอบ'], open: ['status', 'open', 'เปิดรับคำตอบ'],
  hide: ['hidden_at', true, 'ซ่อน สมาชิกจะไม่เห็น'], unhide: ['hidden_at', false, 'แสดงอีกครั้ง'],
};

async function planCommunity(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any, kind: string, reason: any, replies: any = false) {
  const team = user.team_id;
  const [column, wanted, label] = communityChanges[kind];
  const rows = await pickRows(tx, replies ?
    'SELECT id,substr(body,1,60) AS name,hidden_at,NULL AS status,NULL AS pinned_at,topic_id FROM community_replies WHERE team_id=? AND id IN (IDS) ORDER BY id' :
    'SELECT id,title AS name,hidden_at,status,pinned_at,id AS topic_id FROM community_topics WHERE team_id=? AND id IN (IDS) ORDER BY id', team, ids);
  const table = replies ? 'community_replies' : 'community_topics';
  const same = (row: Row) => column === 'status' ? row.status === wanted : Boolean(row[column]) === wanted;
  const changes = rows.filter((row: Row) => !same(row)).map((row: Row) => ({
    target: row.id, title: row.name, state: { value: row[column] }, before: { [column]: row[column] }, after: { [column]: wanted },
    apply: async () => {
      if (column === 'hidden_at') {
        await tx.prepare(`UPDATE ${table} SET hidden_at=?,hidden_reason=? WHERE team_id=? AND id=?`).bind(wanted ? now : null, wanted ? reason : null, team, row.id).run();
        // A hidden reply can no longer stand as the chosen answer.
        if (replies && wanted) await tx.prepare('DELETE FROM community_solutions WHERE team_id=? AND reply_id=?').bind(team, row.id).run();
      } else {
        await tx.prepare(`UPDATE community_topics SET ${column}=? WHERE team_id=? AND id=?`)
          .bind(column === 'pinned_at' ? (wanted ? now : null) : wanted, team, row.id).run();
      }
    } }));
  return { changes, lines: changes.map((change: any) => `${change.title}: ${label}`) };
}

// Narrows only: an admin can never widen who sees someone's work.
async function planPortfolios(tx: Transaction, user: Actor, now: string, body: JsonBody, ids: any) {
  const team = user.team_id;
  const rows = await pickRows(tx, `SELECT m.user_id AS id,u.display_name AS name,p.audience,p.updated_at FROM memberships m JOIN users u ON u.id=m.user_id
    LEFT JOIN portfolios p ON p.team_id=m.team_id AND p.user_id=m.user_id WHERE m.team_id=? AND m.user_id IN (IDS) ORDER BY m.user_id`, team, ids);
  const changes = rows.filter((row: Row) => row.audience !== 'lead' && row.id !== user.id).map((row: Row) => ({
    target: row.id, title: row.name, state: { audience: row.audience }, before: { audience: 'team' }, after: { audience: 'lead' },
    apply: () => tx.prepare(`INSERT INTO portfolios(team_id,user_id,scene,accent,frame,focus,cover_mode,sections,updated_at,audience)
      VALUES (?,?,?,?,?,?,?,?,?,'lead') ON CONFLICT(team_id,user_id) DO UPDATE SET audience='lead',updated_at=excluded.updated_at`)
      .bind(team, row.id, decoration.scene, decoration.accent, decoration.frame, decoration.focus, decoration.cover_mode,
        JSON.stringify(defaultSections), afterVersion(now, row.updated_at)).run() }));
  return { changes, lines: changes.map((change: any) => `${change.title}: เหลือเห็นเฉพาะเจ้าของและหัวหน้าทีม เจ้าของเปลี่ยนกลับเองได้`) };
}

// name: [capability, planner, planner argument, reason required, audit action]
const adminActions: Record<string, any> = {
  'member.role': ['members', planMembers, 'role', true, 'member_permissions_changed'],
  'member.deactivate': ['members', planMembers, 'deactivate', true, 'member_permissions_changed'],
  'member.activate': ['members', planMembers, 'activate', false, 'member_permissions_changed'],
  'member.transfer': ['members', planMembers, 'transfer', true, 'member.work.transfer'],
  'site.owner': ['edit', planSites, 'owner', false, 'ctc.assignment'],
  'site.customer': ['edit', planSites, 'customer', false, 'ctc.site.edit'],
  'site.archive': ['archive', planSites, 'archive', true, 'ctc.site.archive'],
  'site.restore': ['archive', planSites, 'restore', false, 'ctc.site.restore'],
  'ndp.owner': ['edit', planProposals, 'owner', false, 'ndp.owner'],
  'ndp.archive': ['archive', planProposals, 'archive', true, 'ndp.archive'],
  'ndp.restore': ['archive', planProposals, 'restore', false, 'ndp.restore'],
  'skill.archive': ['archive', planSkills, 'archive', true, 'skills.archive'],
  'skill.restore': ['archive', planSkills, 'restore', false, 'skills.restore'],
  'knowledge.classify': ['edit', planKnowledge, 'classify', false, 'knowledge.classify'],
  'knowledge.archive': ['archive', planKnowledge, 'archive', true, 'knowledge.archive'],
  'knowledge.restore': ['archive', planKnowledge, 'restore', false, 'knowledge.restore'],
  'community.pin': ['edit', planCommunity, 'pin', false, 'community.pin'],
  'community.unpin': ['edit', planCommunity, 'unpin', false, 'community.pin'],
  'community.close': ['edit', planCommunity, 'close', false, 'community.status'],
  'community.open': ['edit', planCommunity, 'open', false, 'community.status'],
  'community.hide': ['archive', planCommunity, 'hide', true, 'community.hide'],
  'community.unhide': ['archive', planCommunity, 'unhide', false, 'community.hide'],
  'reply.hide': ['archive', (...args: any[]) => (planCommunity as any)(...args, true), 'hide', true, 'community.reply.hide'],
  'reply.unhide': ['archive', (...args: any[]) => (planCommunity as any)(...args, true), 'unhide', false, 'community.reply.hide'],
  'portfolio.restrict': ['edit', planPortfolios, null, true, 'portfolio.restrict'],
};

// `input` is what the person chose; a confirmation with other choices needs its own preview.
async function planToken(name: string, changes: any, input: any = {}) {
  // The reason is typed after the preview is read.
  const chosen = Object.entries(input).filter(([key]) => !['preview', 'expected', 'reason'].includes(key))
    .sort(([a], [b]) => a.localeCompare(b));
  const text = JSON.stringify([name, changes.map((change: any) => [change.target, change.state]), chosen]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte: any) => byte.toString(16).padStart(2, '0')).join('');
}

// A team must never be left without an active admin, whoever else is changing roles at the same time.
async function keepOneAdmin(tx: Transaction, team: string) {
  if (!await first(tx, "SELECT 1 FROM memberships WHERE team_id=? AND role='admin' AND active=1 LIMIT 1", team)) {
    fail(409, 'ทีมต้องมีผู้ดูแลที่ใช้งานอยู่อย่างน้อยหนึ่งคน');
  }
}

async function runAdminAction(db: Database, user: Actor, now: string, body: JsonBody) {
  const name = textField(body.action, 'คำสั่ง', 40);
  if (!Object.hasOwn(adminActions, name)) notFound();
  const [capability, planner, kind, needsReason, auditAction] = adminActions[name];
  requireCapability(user, capability);
  const ids = [...new Set(Array.isArray(body.ids) ? body.ids.map(String) : [])];
  if (!ids.length || ids.length > bulkLimit) fail(400, `เลือก 1–${bulkLimit} รายการ`);
  const preview = optionalBoolean(body.preview, 'การดูตัวอย่าง');
  const reason = textField(body.reason, 'เหตุผล', 500, false);
  if (!preview && needsReason && !reason) fail(400, 'กรุณาระบุเหตุผล');
  const expected = textField(body.expected, 'ผลที่ยืนยัน', 64, false);
  return db.transaction(async (tx: Transaction) => {
    await requireActor(tx, user, adminCapabilities[capability].length === 1 ? 'admin' : 'manager');
    const plan = await planner(tx, user, now, body, ids, kind, reason);
    const token = await planToken(name, plan.changes, body);
    if (preview) {
      return { count: plan.changes.length, lines: plan.lines.filter(Boolean), expected: token, blocked: Boolean(plan.blocked), needs_reason: needsReason };
    }
    if (plan.blocked) fail(409, 'สมาชิกคนนี้ยังมีงานติดตาม เลือกผู้รับผิดชอบใหม่ก่อน');
    // What was shown must be what happens: anything that changed since needs a fresh look.
    if (expected !== token) conflict();
    if (!plan.changes.length) fail(409, 'ไม่มีรายการที่ต้องเปลี่ยน');
    for (const change of plan.changes) {
      await change.apply();
      await auditEvent(tx, user, now, auditAction, change.target,
        { as_admin: true, command: name, reason, title: change.title, before: change.before, after: change.after });
      if (change.topic) {
        await historyRow(tx, user, now, change.topic, change.target, 'แก้โดยผู้ดูแล: ' + change.history, change.before, change.after);
      }
    }
    if (capability === 'members') await keepOneAdmin(tx, user.team_id);
    return { changed: plan.changes.length };
  });
}
