// Written in the same batch, and only if the admin's change is now in place.
function adminEditAudit(db, user, action, targetId, when, source, ...bindings) {
  return db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
    SELECT ?,?,?,?,?,NULL,? WHERE EXISTS (SELECT 1 FROM ${source})`)
    .bind(crypto.randomUUID(), user.team_id, user.id, action, targetId, when, ...bindings);
}

async function saveUpdate(db, user, now, id, body) {
  const team = user.team_id;
  const period = await readItem(db, user, now, 'periods', id);
  if (!period.can_edit) forbidden();
  if (period.waived && !period.update_id) fail(409, 'รอบนี้ได้รับการยกเว้น');
  if (await first(db, 'SELECT 1 FROM site_updates_all WHERE team_id=? AND period_id=? AND deleted_at IS NOT NULL', team, id)) {
    fail(409, 'รายงานของรอบนี้อยู่ในถังขยะ ให้ผู้ดูแลหรือหัวหน้าทีมกู้คืนก่อนเขียนใหม่');
  }
  const status = choice(body.work_status, ['ontrack', 'risk', 'blocked'], 'สถานะงาน');
  const summary = textField(body.summary, 'ความคืบหน้า');
  const impact = textField(body.impact, 'ปัญหาหรือผลกระทบ', 2000, false);
  const next = textField(body.next_action, 'แผนถัดไป');
  const owner = textField(body.followup_owner_id, 'ผู้รับผิดชอบติดตาม', 100, false);
  const followup = body.followup_on == null || body.followup_on === '' ? null : calendarDate(body.followup_on, 'วันที่ติดตาม');
  const needsFollowup = optionalBoolean(body.needs_followup, 'สถานะติดตามลูกค้า');
  const version = optionalVersion(body.version);
  if (Boolean(owner) !== Boolean(followup) || (needsFollowup && !owner)) {
    fail(400, 'เมื่อมีเรื่องต้องติดตาม ให้ระบุผู้รับผิดชอบและวันติดตามคู่กัน');
  }
  if (owner && owner !== period.followup_owner_id && !await first(db,
    'SELECT user_id FROM memberships WHERE team_id=? AND user_id=? AND active=1', team, owner)) {
    fail(400, 'ผู้รับผิดชอบติดตามต้องเป็นสมาชิกที่ใช้งานอยู่ในทีม');
  }

  const when = afterVersion(now, period.updated_at);
  const statements = [db.prepare(`
    INSERT INTO site_updates(id,team_id,period_id,author_id,work_status,summary,impact,next_action,
      followup_owner_id,followup_on,submitted_at,updated_at)
    SELECT ?,p.team_id,p.id,?,?,?,?,?,?,?,?,? FROM reporting_periods p
    JOIN sites s ON s.id=p.site_id AND s.team_id=p.team_id AND s.active=1
    LEFT JOIN site_updates existing ON existing.team_id=p.team_id AND existing.period_id=p.id
    WHERE p.team_id=? AND p.id=? AND ${actorAllowed()} AND (p.waived=0 OR existing.id IS NOT NULL)
      AND (EXISTS (SELECT 1 FROM site_assignments a WHERE a.team_id=p.team_id AND a.site_id=p.site_id AND a.user_id=?)
        OR ${actorAllowed('manager')})
      AND (?::text IS NULL OR existing.followup_owner_id=? OR EXISTS (
        SELECT 1 FROM memberships target WHERE target.team_id=p.team_id AND target.user_id=? AND target.active=1))
    ON CONFLICT(team_id,period_id) DO UPDATE SET work_status=excluded.work_status,
      summary=excluded.summary,impact=excluded.impact,next_action=excluded.next_action,
      followup_owner_id=excluded.followup_owner_id,followup_on=excluded.followup_on,updated_at=excluded.updated_at
    WHERE site_updates.updated_at=?`)
    .bind(crypto.randomUUID(), user.id, status, summary, impact, next, owner, followup, now, when,
      team, id, ...actorBindings(user), user.id, ...actorBindings(user, 'manager'), owner, owner, owner, version)];
  if (!period.assigned) {
    statements.push(adminEditAudit(db, user, 'ctc.report.admin_edit', id, when,
      'site_updates WHERE team_id=? AND period_id=? AND updated_at=?', team, id, when));
  }
  // A moved follow-up date keeps who moved it, when, and both dates.
  if (period.update_id && (followup !== period.followup_on || owner !== period.followup_owner_id)) {
    statements.push(db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,?,?,'ctc.followup.change',?,?,? WHERE EXISTS (SELECT 1 FROM site_updates WHERE team_id=? AND period_id=? AND updated_at=?)`)
      .bind(crypto.randomUUID(), team, user.id, id, JSON.stringify({ from: period.followup_on, to: followup, owner }), when, team, id, when));
  }
  const [result] = await db.batch(statements);
  if (result.meta.changes) {
    if (owner && (owner !== period.followup_owner_id || followup !== period.followup_on)) {
      await db.transaction((tx) => notify(tx, user, when, [[owner, owner !== period.followup_owner_id ? 'assigned' : 'due']],
        { kind: 'site', id: period.site_id, anchor: 'p-' + id }));
    }
    return first(db, 'SELECT id FROM site_updates WHERE team_id=? AND period_id=?', team, id);
  }
  await requireActor(db, user);

  // Identical retries are successful without changing the original submission timestamp.
  const current = await readItem(db, user, now, 'periods', id);
  if (!current.can_edit) forbidden();
  if (current.waived && !current.update_id) fail(409, 'รอบนี้ได้รับการยกเว้น');
  if (current.update_id && current.work_status === status && current.summary === summary &&
      current.impact === impact && current.next_action === next &&
      current.followup_owner_id === owner && current.followup_on === followup) return { id: current.update_id };
  conflict();
}

async function saveProposal(db, user, now, id, body) {
  const requiresProposalGrant = user.team_slug !== 'baai';
  const asAdmin = Boolean(id) && isManager(user);
  if (!asAdmin && requiresProposalGrant && !user.can_propose) forbidden();
  const old = id ? await readItem(db, user, now, 'proposals', id) : null;
  if (old?.archived_at) fail(409, 'ข้อเสนอนี้เก็บถาวรแล้ว กู้คืนก่อนแก้ไข');
  const fields = [
    choice(body.type, ['skill', 'technology'], 'ประเภทข้อเสนอ'),
    textField(body.title, 'ชื่อข้อเสนอ', 150),
    textField(body.problem, 'สิ่งที่ช่วยแก้หรือปรับปรุง'),
    textField(body.team_use, 'วิธีนำมาใช้กับทีม'),
    textField(body.next_action, 'สิ่งที่จะทดลอง', 2000, false),
    safeLink(body.reference_url),
    textField(body.target_customers, 'กลุ่มลูกค้าเป้าหมาย', 1000, false),
    textField(body.sales_note, 'ไอเดียต่อยอดขาย', 2000, false),
  ];
  if (id) {
    const when = afterVersion(now, old.updated_at);
    const role = asAdmin ? 'manager' : undefined;
    const grant = !asAdmin && requiresProposalGrant;
    const statements = [db.prepare(`UPDATE ndp_proposals
      SET type=?,title=?,problem=?,team_use=?,next_action=?,reference_url=?,target_customers=?,sales_note=?,updated_at=?,updated_by=?
      WHERE team_id=? AND id=? AND updated_at=? AND ${actorAllowed(role, grant)}`)
      .bind(...fields, when, user.id, user.team_id, id, optionalVersion(body.version), ...actorBindings(user, role))];
    const names = ['type', 'title', 'problem', 'team_use', 'next_action', 'reference_url', 'target_customers', 'sales_note'];
    const after = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
    statements.push(db.prepare(`INSERT INTO topic_history(id,team_id,topic_kind,topic_id,actor_id,summary,before,after,created_at)
      SELECT ?,?,'ndp',?,?,'แก้เนื้อหาข้อเสนอ',?,?,? WHERE EXISTS (SELECT 1 FROM ndp_proposals WHERE team_id=? AND id=? AND updated_at=? AND updated_by=?)`)
      .bind(crypto.randomUUID(), user.team_id, id, user.id, JSON.stringify(Object.fromEntries(names.map((name) => [name, old[name]]))),
        JSON.stringify(after), when, user.team_id, id, when, user.id));
    if (asAdmin && old.author_id !== user.id) {
      statements.push(adminEditAudit(db, user, 'ndp.proposal.admin_edit', id, when,
        'ndp_proposals WHERE team_id=? AND id=? AND updated_at=?', user.team_id, id, when));
    }
    const [result] = await db.batch(statements);
    if (result.meta.changes) {
      await db.transaction(async (tx) => notify(tx, user, when, await followers(tx, user, 'ndp', id), { kind: 'ndp', id }));
      return { id };
    }
    await requireActor(db, user, role, grant);
    conflict();
  }
  const created = await first(db, `INSERT INTO ndp_proposals
    (id,team_id,author_id,type,title,problem,team_use,next_action,reference_url,target_customers,sales_note,created_at,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${actorAllowed(undefined, requiresProposalGrant)} RETURNING id`,
    crypto.randomUUID(), user.team_id, user.id, ...fields, now, now, ...actorBindings(user));
  if (!created) forbidden();
  return created;
}

// Anyone proposes a skill the team needs; the lead agrees the period and how much it is needed.
async function saveDemand(db, user, now, id, body) {
  const lead = isManager(user);
  const old = id ? await first(db, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id) : null;
  if (id && !old) notFound();
  const siteId = textField(body.site_id, 'ไซต์', 100, false);
  if (siteId) {
    const site = await first(db, 'SELECT id,active FROM sites WHERE team_id=? AND id=?', user.team_id, siteId);
    if (!site) notFound();
    if (!site.active && old?.site_id !== site.id) fail(400, 'กรุณาเลือกไซต์ที่เปิดใช้งาน');
  }
  const [starts, ends] = dateRange(body);
  const values = {
    site_id: siteId,
    title: textField(body.title, 'ชื่อทักษะ', 150),
    description: textField(body.description, 'เหตุผล', 2000, false),
    work_example: textField(body.work_example, 'ตัวอย่างงาน', 2000, false),
    link_url: safeLink(body.link_url),
    priority: choice(body.priority, ['high', 'medium', 'low'], 'ระดับความต้องการ'),
    starts_on: starts,
    ends_on: ends,
    status: choice(body.status ?? old?.status ?? 'open', ['open', 'closed'], 'สถานะหัวข้อ'),
  };
  if (!lead && (values.status !== (old?.status ?? 'open') ||
      (old?.confirmed_at && ['priority', 'starts_on', 'ends_on'].some((key) => values[key] !== old[key])))) {
    fail(403, 'ช่วงและระดับที่ยืนยันแล้ว รวมถึงการปิดหัวข้อ แก้ได้เฉพาะหัวหน้าทีมหรือผู้ดูแล');
  }
  const version = optionalVersion(body.version);
  const names = Object.keys(values);
  if (!old) {
    // One batch, each statement conditional, so a role removed mid-request writes nothing.
    const created = crypto.randomUUID();
    const role = lead ? 'manager' : undefined;
    const exists = 'WHERE EXISTS (SELECT 1 FROM skill_demands WHERE team_id=? AND id=?)';
    const [added] = await db.batch([
      db.prepare(`INSERT INTO skill_demands(id,team_id,created_by,${names.join()},confirmed_by,confirmed_at,created_at,updated_at)
        SELECT ?,?,?,${names.map(() => '?').join()},?,?,?,? WHERE ${actorAllowed(role)}`)
        .bind(created, user.team_id, user.id, ...Object.values(values), lead ? user.id : null, lead ? now : null, now, now,
          ...actorBindings(user, role)),
      db.prepare(`INSERT INTO topic_history(id,team_id,topic_kind,topic_id,actor_id,summary,after,created_at)
        SELECT ?,?,'skill',?,?,?,?,? ${exists}`).bind(crypto.randomUUID(), user.team_id, created, user.id,
        `${lead ? 'เปิด' : 'เสนอ'}หัวข้อทักษะ: ${values.title}`, JSON.stringify(values), now, user.team_id, created),
      db.prepare(`INSERT INTO topic_follows(team_id,topic_kind,topic_id,user_id,following) SELECT ?,'skill',?,?,1 ${exists}`)
        .bind(user.team_id, created, user.id, user.team_id, created),
    ]);
    if (!added.meta.changes) forbidden();
    return { id: created };
  }
  return db.transaction(async (tx) => {
    await requireActor(tx, user, lead ? 'manager' : undefined);
    const current = await first(tx, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id);
    if (current.updated_at !== version) conflict();
    if (current.site_id !== siteId) {
      if (current.status === 'closed') fail(409, 'เปิดหัวข้อก่อนเปลี่ยนไซต์');
      if (await first(tx, 'SELECT 1 FROM skill_assessments WHERE team_id=? AND demand_id=?', user.team_id, id)) conflict();
    }
    const when = afterVersion(now, current.updated_at);
    await tx.prepare(`UPDATE skill_demands SET ${names.map((name) => name + '=?').join()},updated_by=?,updated_at=? WHERE team_id=? AND id=?`)
      .bind(...Object.values(values), user.id, when, user.team_id, id).run();
    await historyRow(tx, user, when, 'skill', id, 'แก้หัวข้อทักษะ', Object.fromEntries(names.map((name) => [name, current[name]])), values);
    await auditEvent(tx, user, when, 'skills.demand.edit', id, { starts_on: starts, ends_on: ends, priority: values.priority, status: values.status });
    await notify(tx, user, when, await followers(tx, user, 'skill', id), { kind: 'skill', id });
    return { id };
  });
}

async function confirmDemand(db, user, now, id, body) {
  if (!isManager(user)) forbidden();
  const [starts, ends] = dateRange(body);
  const priority = choice(body.priority, ['high', 'medium', 'low'], 'ระดับความต้องการ');
  const version = optionalVersion(body.version);
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'manager');
    const current = await first(tx, 'SELECT * FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id);
    if (!current) notFound();
    if (current.updated_at !== version) conflict();
    const when = afterVersion(now, current.updated_at);
    await tx.prepare(`UPDATE skill_demands SET starts_on=?,ends_on=?,priority=?,confirmed_by=?,confirmed_at=?,updated_by=?,updated_at=?
      WHERE team_id=? AND id=?`).bind(starts, ends, priority, user.id, when, user.id, when, user.team_id, id).run();
    await historyRow(tx, user, when, 'skill', id, 'ยืนยันช่วงใช้จริง', { starts_on: current.starts_on, ends_on: current.ends_on, priority: current.priority },
      { starts_on: starts, ends_on: ends, priority });
    await notify(tx, user, when, [[current.created_by, 'topic'], ...await followers(tx, user, 'skill', id)], { kind: 'skill', id });
    return { id };
  });
}

// Names that mean the same through tags and aliases, so people reuse one topic.
async function similarDemands(db, user, params) {
  await requireActor(db, user);
  const title = textField(params.get('title'), 'ชื่อทักษะ', 150);
  const vocab = await vocabulary(db, user.team_id);
  const wanted = vocab.term(title);
  const rows = await all(db, 'SELECT id,title,starts_on,ends_on FROM skill_demands WHERE team_id=? ORDER BY title,id', user.team_id);
  return { similar: rows.filter((row) => vocab.term(row.title).key === wanted.key ||
    wanted.variants.some((word) => mentions(row.title, word)) || mentions(title, row.title)).slice(0, 5) };
}

async function saveAssessment(db, user, now, id, body) {
  if (Object.hasOwn(body, 'user_id') && body.user_id !== user.id) forbidden();
  const demand = await first(db, 'SELECT status FROM skill_demands WHERE team_id=? AND id=?', user.team_id, id);
  if (!demand) notFound();
  if (demand.status !== 'open') fail(409, 'หัวข้อนี้ปิดรับการประเมินแล้ว');
  if (!Number.isInteger(body.level) || body.level < 0 || body.level > 5) {
    fail(400, 'กรุณาเลือกระดับทักษะ 0–5');
  }
  const evidence = textField(body.evidence, 'ตัวอย่างงาน', 2000, false);
  const evidenceUrl = safeLink(body.evidence_url);
  const updated = await first(db, `
    INSERT INTO skill_assessments(team_id,demand_id,user_id,level,evidence,evidence_url,updated_at)
    SELECT team_id,id,?,?,?,?,? FROM skill_demands
    WHERE team_id=? AND id=? AND status='open' AND ${actorAllowed()}
    ON CONFLICT(team_id,demand_id,user_id) DO UPDATE SET
      level=excluded.level,evidence=excluded.evidence,evidence_url=excluded.evidence_url,updated_at=excluded.updated_at
    RETURNING demand_id AS id`, user.id, body.level, evidence, evidenceUrl, now, user.team_id, id, ...actorBindings(user));
  if (updated) {
    await auditEvent(db, user, now, 'skills.assessment', id, { level: body.level });
    return updated;
  }
  await requireActor(db, user);
  fail(409, 'หัวข้อนี้ปิดรับการประเมินแล้ว');
}

async function saveMember(db, user, now, body) {
  const rawSubject = textField(body.identity_subject, 'รหัสบัญชีผู้ใช้', 250);
  const memberId = textField(body.member_id, 'รหัสสมาชิก', 100, false);
  // Google sessions carry lower-cased addresses, so new entries must be stored the same way.
  const subject = !memberId && /^google:/i.test(rawSubject) ? rawSubject.toLowerCase() : rawSubject;
  const displayName = textField(body.display_name, 'ชื่อสมาชิก', 100);
  const role = choice(body.role, ['member', 'lead', 'admin'], 'บทบาท');
  const active = choice(body.active, [true, false], 'สถานะสมาชิก') ? 1 : 0;
  const canPropose = body.can_propose === undefined ? null :
    Number(choice(body.can_propose, [true, false], 'สิทธิ์ส่งข้อเสนอ NDP'));
  const admin = actorBindings(user, 'admin');
  if (memberId) {
    const old = await first(db, `SELECT m.user_id FROM memberships m
      JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.user_id=? AND u.identity_subject=?`,
      user.team_id, memberId, subject);
    if (!old) notFound();
    if (memberId === user.id && (role !== 'admin' || !active)) {
      fail(400, 'ผู้ดูแลเปลี่ยนบทบาทหรือปิดบัญชีของตนเองไม่ได้');
    }
    if (!active && (await first(db, 'SELECT active FROM memberships WHERE team_id=? AND user_id=?', user.team_id, memberId))?.active) {
      const held = await heldWork(db, user.team_id, memberId);
      if (held.count || held.requests.length) {
        fail(409, `สมาชิกคนนี้มีงานติดตาม ${held.count} รายการ และคำขอช่วยงาน ${held.requests.length} รายการ ปิดจาก Admin Center → สมาชิก เพื่อเลือกผู้รับผิดชอบใหม่`);
      }
    }
    const [, updated] = await db.batch([
      db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
        SELECT ?,m.team_id,?,'member_permissions_changed',m.user_id,
          json_build_object('before',json_build_object('role',m.role,'active',m.active,'can_propose',m.can_propose),
            'after',json_build_object('role',?::text,'active',?::integer,'can_propose',COALESCE(?::integer,m.can_propose)))::text,?
        FROM memberships m WHERE m.team_id=? AND m.user_id=? AND ${actorAllowed('admin')}
          AND (m.role<>? OR m.active<>? OR m.can_propose<>COALESCE(?,m.can_propose))`)
        .bind(crypto.randomUUID(), user.id, role, active, canPropose, now,
          user.team_id, memberId, ...admin, role, active, canPropose),
      db.prepare(`UPDATE memberships SET role=?,active=?,can_propose=COALESCE(?,can_propose)
        WHERE team_id=? AND user_id=? AND ${actorAllowed('admin')}`)
        .bind(role, active, canPropose, user.team_id, memberId, ...admin),
      // A team admin cannot rename a shared account for other teams.
      db.prepare(`UPDATE users SET display_name=? WHERE id=? AND ${actorAllowed('admin')}
        AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=users.id AND m.team_id=?)
        AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=users.id AND m.team_id<>?)`)
        .bind(displayName, memberId, ...admin, user.team_id, user.team_id),
    ]);
    if (!updated.meta.changes) {
      await requireActor(db, user, 'admin');
      notFound();
    }
    return { ok: true };
  }

  const [, created] = await db.batch([
    db.prepare(`INSERT INTO users (id,identity_subject,display_name)
      SELECT ?,?,? WHERE ${actorAllowed('admin')} ON CONFLICT(identity_subject) DO NOTHING`)
      .bind(crypto.randomUUID(), subject, displayName, ...admin),
    // The audit row is written only for a membership this statement actually added.
    db.prepare(`WITH added AS (
        INSERT INTO memberships (team_id,user_id,role,active,can_propose)
        SELECT ?,id,?,?,? FROM users WHERE identity_subject=? AND ${actorAllowed('admin')}
        ON CONFLICT(team_id,user_id) DO NOTHING RETURNING team_id,user_id,role,active,can_propose
      )
      INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,team_id,?,'member_enrolled',user_id,
        json_build_object('role',role,'active',active,'can_propose',can_propose)::text,?
      FROM added`)
      .bind(user.team_id, role, active, canPropose ?? 0, subject, ...admin, crypto.randomUUID(), user.id, now),
  ]);
  if (!created.meta.changes) {
    await requireActor(db, user, 'admin');
    fail(409, 'บัญชีนี้เป็นสมาชิกทีมแล้ว กรุณาแก้ไขรายการเดิม');
  }
  return { ok: true };
}

async function saveSite(db, user, id, body) {
  const now = new Date().toISOString();
  const requiredRole = id || user.team_slug !== 'baai' ? 'manager' : undefined;
  if (requiredRole && !isManager(user)) forbidden();
  const fields = [
    textField(body.site_code, 'รหัสไซต์', 50),
    textField(body.name, 'ชื่อไซต์', 150),
    textField(body.customer_name, 'ชื่อลูกค้า', 150),
    textField(body.customer_code, 'รหัสลูกค้า', 50, false),
    choice(body.cadence, ['weekly', 'biweekly', 'monthly', 'custom'], 'ความถี่รายงาน'),
    choice(body.active, [true, false], 'สถานะไซต์') ? 1 : 0,
  ];
  const actor = actorBindings(user, requiredRole);
  const names = ['site_code', 'name', 'customer_name', 'customer_code', 'cadence', 'active'];
  const record = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
  const details = (before) => ({ as_admin: isManager(user), title: fields[0] + ' · ' + fields[1], before, after: record });
  if (id) {
    const old = await first(db, `SELECT ${names.join()} FROM sites WHERE team_id=? AND id=?`, user.team_id, id);
    const updated = await first(db, `UPDATE sites SET site_code=?,name=?,customer_name=?,customer_code=?,cadence=?,active=?,updated_by=?,updated_at=?
      WHERE team_id=? AND id=? AND ${actorAllowed(requiredRole)} RETURNING id`, ...fields, user.id, now, user.team_id, id, ...actor);
    if (updated) {
      const action = old.active === fields[5] ? 'ctc.site.edit' : fields[5] ? 'ctc.site.restore' : 'ctc.site.archive';
      await auditEvent(db, user, now, action, id, details(old));
      return updated;
    }
    await requireActor(db, user, requiredRole);
    notFound();
  }
  const created = await first(db, `INSERT INTO sites(id,team_id,site_code,name,customer_name,customer_code,cadence,active,created_by,created_at,updated_by,updated_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${actorAllowed(requiredRole)} RETURNING id`,
    crypto.randomUUID(), user.team_id, ...fields, user.id, now, user.id, now, ...actor);
  if (!created) forbidden();
  await auditEvent(db, user, now, 'ctc.site.create', created.id, details());
  return created;
}

const displayName = async (db, id) => (await first(db, 'SELECT display_name FROM users WHERE id=?', id))?.display_name;

async function assignSite(db, user, body) {
  const site = textField(body.site_id, 'ไซต์', 100);
  const member = textField(body.user_id, 'สมาชิก', 100);
  const assigned = choice(body.assigned, [true, false], 'การมอบหมาย');
  const team = user.team_id;
  if (!await first(db, 'SELECT id FROM sites WHERE team_id=? AND id=?', team, site)) notFound();
  const membership = await first(db, 'SELECT active FROM memberships WHERE team_id=? AND user_id=?', team, member);
  if (!membership) notFound();
  const admin = actorBindings(user, 'manager');
  if (assigned) {
    if (!membership.active) fail(400, 'กรุณาเลือกสมาชิกที่ใช้งานอยู่');
    const inserted = await first(db, `INSERT INTO site_assignments(team_id,site_id,user_id)
      SELECT s.team_id,s.id,m.user_id FROM sites s JOIN memberships m ON m.team_id=s.team_id AND m.user_id=? AND m.active=1
      WHERE s.team_id=? AND s.id=? AND ${actorAllowed('manager')}
      ON CONFLICT(team_id,site_id,user_id) DO NOTHING RETURNING site_id`, member, team, site, ...admin);
    if (inserted) {
      await auditEvent(db, user, new Date().toISOString(), 'ctc.assignment', site, { as_admin: true, before: { assigned: false }, after: { assigned: true, owner: await displayName(db, member) } });
      await db.transaction((tx) => notify(tx, user, new Date().toISOString(), [[member, 'assigned']], { kind: 'site', id: site }));
    } else {
      await requireActor(db, user, 'manager');
      if (!await first(db, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', team, member)) {
        fail(400, 'กรุณาเลือกสมาชิกที่ใช้งานอยู่');
      }
    }
  } else {
    const removed = await first(db, `DELETE FROM site_assignments
      WHERE team_id=? AND site_id=? AND user_id=? AND ${actorAllowed('manager')} RETURNING site_id`, team, site, member, ...admin);
    if (!removed) await requireActor(db, user, 'manager');
    else await auditEvent(db, user, new Date().toISOString(), 'ctc.assignment', site, { as_admin: true, before: { assigned: true, owner: await displayName(db, member) }, after: { assigned: false } });
  }
  return { ok: true };
}

async function savePeriod(db, user, id, body) {
  const team = user.team_id;
  const siteId = textField(body.site_id, 'ไซต์', 100);
  const site = await first(db, 'SELECT id,active FROM sites WHERE team_id=? AND id=?', team, siteId);
  if (!site) notFound();
  const [start, end] = dateRange(body);
  const due = bangkokDeadline(body.due_local);
  const waived = optionalBoolean(body.waived, 'การยกเว้นรอบ') ? 1 : 0;
  const admin = actorBindings(user, 'manager');
  if (id) {
    const old = await first(db, 'SELECT site_id,due_at,starts_on,ends_on,waived FROM reporting_periods WHERE team_id=? AND id=?', team, id);
    if (!old) notFound();
    if (old.site_id !== siteId) fail(400, 'รอบที่สร้างแล้วต้องอยู่ในไซต์เดิม');
    // The form sends what it opened with, so a change made meanwhile is not overwritten.
    const previous = textField(body.previous, 'ค่าก่อนแก้', 100, false);
    const updated = await first(db, `UPDATE reporting_periods SET starts_on=?,ends_on=?,due_at=?,waived=?
      WHERE team_id=? AND id=? AND site_id=? AND (?::text IS NULL OR concat_ws('|',starts_on,ends_on,due_at,waived)=?)
        AND ${actorAllowed('manager')} RETURNING id`,
      start, end, due, waived, team, id, siteId, previous, previous, ...admin);
    if (updated) {
      await auditEvent(db, user, new Date().toISOString(), 'ctc.period.edit', id, {
        before: { starts_on: old.starts_on, ends_on: old.ends_on, due_at: old.due_at, waived: old.waived },
        after: { starts_on: start, ends_on: end, due_at: due, waived } });
      if (old.due_at !== due) await db.transaction((tx) => notifyDeadline(tx, user, new Date().toISOString(), siteId, id));
      return updated;
    }
    await requireActor(db, user, 'manager');
    conflict();
  }
  if (!site.active) fail(400, 'กรุณาเลือกไซต์ที่เปิดใช้งาน');
  const created = await first(db, `INSERT INTO reporting_periods(id,team_id,site_id,starts_on,ends_on,due_at,waived)
    SELECT ?,s.team_id,s.id,?,?,?,? FROM sites s
    WHERE s.team_id=? AND s.id=? AND s.active=1 AND ${actorAllowed('manager')} RETURNING id`,
    crypto.randomUUID(), start, end, due, waived, team, siteId, ...admin);
  if (created) {
    await auditEvent(db, user, new Date().toISOString(), 'ctc.period.create', created.id, { as_admin: true, after: { starts_on: start, ends_on: end, due_at: due, waived } });
    return created;
  }
  await requireActor(db, user, 'manager');
  conflict();
}

const noAdmin = `NOT EXISTS (
  SELECT 1 FROM memberships m WHERE m.team_id=t.id AND m.role='admin' AND m.active=1
)`;

async function mayBootstrap(db, slug, subject, configuredSubject) {
  if (!configuredSubject || subject !== configuredSubject) return false;
  return Boolean(await first(db, `SELECT id FROM teams t WHERE t.slug=? AND ${noAdmin}`, slug));
}

async function bootstrapAdmin(db, slug, subject, body) {
  const name = textField(body.display_name, 'ชื่อผู้ดูแล', 100);
  await db.batch([
    db.prepare(`INSERT INTO users(id,identity_subject,display_name)
      SELECT ?,?,? FROM teams t WHERE t.slug=? AND ${noAdmin}
      ON CONFLICT(identity_subject) DO NOTHING`).bind(crypto.randomUUID(), subject, name, slug),
    db.prepare(`WITH promoted AS (
        INSERT INTO memberships(team_id,user_id,role,active)
        SELECT t.id,u.id,'admin',1 FROM teams t JOIN users u ON u.identity_subject=?
        WHERE t.slug=? AND ${noAdmin}
        ON CONFLICT(team_id,user_id) DO UPDATE SET role='admin',active=1 RETURNING team_id,user_id
      )
      INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
      SELECT ?,team_id,user_id,'admin_bootstrapped',user_id,NULL,? FROM promoted`)
      .bind(subject, slug, crypto.randomUUID(), new Date().toISOString()),
  ]);
  if ((await currentUser(db, slug, subject))?.role !== 'admin') forbidden();
  return { ok: true };
}
