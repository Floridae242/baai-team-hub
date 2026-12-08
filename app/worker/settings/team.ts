// Members, sites, assignments and reporting periods.
async function saveMember(db: Database, user: Actor, now: string, body: JsonBody & Partial<import('../../shared/types/api.js').SaveMemberBody>): Promise<{ ok: true }> {
  const rawSubject = textField(body.identity_subject, 'รหัสบัญชีผู้ใช้', 250);
  const memberId = textField(body.member_id, 'รหัสสมาชิก', 100, false);
  // Google sessions carry lower-cased addresses, so new entries must be stored the same way.
  const subject = !memberId && /^google:/i.test(rawSubject) ? rawSubject.toLowerCase() : rawSubject;
  const displayName = textField(body.display_name, 'ชื่อสมาชิก', 100);
  // Editing details leaves role and status as they are now: the details form does not send them, so a
  // form opened earlier cannot undo a change made since. A new member needs both.
  const kept = Boolean(memberId);
  const role: string | null = kept && body.role === undefined ? null : choice(body.role, ['member', 'lead', 'admin'], 'บทบาท');
  const active: number | null = kept && body.active === undefined ? null : Number(choice(body.active, [true, false], 'สถานะสมาชิก'));
  const canPropose: number | null = body.can_propose === undefined ? null :
    Number(choice(body.can_propose, [true, false], 'สิทธิ์ส่งข้อเสนอ NDP'));
  const admin = actorBindings(user, 'admin');
  if (memberId) {
    const old = await first(db, `SELECT m.user_id FROM memberships m
      JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.user_id=? AND u.identity_subject=?`,
      user.team_id, memberId, subject);
    if (!old) notFound();
    if (memberId === user.id && ((role !== null && role !== 'admin') || active === 0)) {
      fail(400, 'ผู้ดูแลเปลี่ยนบทบาทหรือปิดบัญชีของตนเองไม่ได้');
    }
    if (active === 0 && (await first(db, 'SELECT active FROM memberships WHERE team_id=? AND user_id=?', user.team_id, memberId))?.active) {
      const held = await heldWork(db, user.team_id, memberId);
      if (held.count || held.requests.length) {
        fail(409, `สมาชิกคนนี้มีงานติดตาม ${held.count} รายการ และคำขอช่วยงาน ${held.requests.length} รายการ ปิดจาก Admin Center → สมาชิก เพื่อเลือกผู้รับผิดชอบใหม่`);
      }
    }
    const [, updated] = await db.batch([
      db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
        SELECT ?,m.team_id,?,'member_permissions_changed',m.user_id,
          json_build_object('before',json_build_object('role',m.role,'active',m.active,'can_propose',m.can_propose),
            'after',json_build_object('role',COALESCE(?::text,m.role),'active',COALESCE(?::integer,m.active),
              'can_propose',COALESCE(?::integer,m.can_propose)))::text,?
        FROM memberships m WHERE m.team_id=? AND m.user_id=? AND ${actorAllowed('admin')}
          AND (m.role<>COALESCE(?,m.role) OR m.active<>COALESCE(?,m.active) OR m.can_propose<>COALESCE(?,m.can_propose))`)
        .bind(crypto.randomUUID(), user.id, role, active, canPropose, now,
          user.team_id, memberId, ...admin, role, active, canPropose),
      db.prepare(`UPDATE memberships SET role=COALESCE(?,role),active=COALESCE(?,active),can_propose=COALESCE(?,can_propose)
        WHERE team_id=? AND user_id=? AND ${actorAllowed('admin')}`)
        .bind(role, active, canPropose, user.team_id, memberId, ...admin),
      // A team admin cannot rename a shared account for other teams.
      db.prepare(`UPDATE users SET display_name=? WHERE id=? AND ${actorAllowed('admin')}
        AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=users.id AND m.team_id=?)
        AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=users.id AND m.team_id<>?)`)
        .bind(displayName, memberId, ...admin, user.team_id, user.team_id),
    ]);
    if (!updated!.meta.changes) {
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
  if (!created!.meta.changes) {
    await requireActor(db, user, 'admin');
    fail(409, 'บัญชีนี้เป็นสมาชิกทีมแล้ว กรุณาแก้ไขรายการเดิม');
  }
  return { ok: true };
}

async function saveSite(db: Database, user: Actor, id: string | undefined, body: JsonBody): Promise<Row> {
  const now = new Date().toISOString();
  const requiredRole = id || !user.team_open ? 'manager' : undefined;
  if (requiredRole && !isManager(user)) forbidden();
  const fields: Array<string | number | null> = [
    textField(body.site_code, 'รหัสไซต์', 50),
    textField(body.name, 'ชื่อไซต์', 150),
    textField(body.customer_name, 'ชื่อลูกค้า', 150),
    textField(body.customer_code, 'รหัสลูกค้า', 50, false),
    choice(body.cadence, ['weekly', 'biweekly', 'monthly', 'custom'], 'ความถี่รายงาน'),
    id && body.active === undefined ? null : Number(choice(body.active, [true, false], 'สถานะไซต์')),
  ];
  const actor = actorBindings(user, requiredRole);
  const names = ['site_code', 'name', 'customer_name', 'customer_code', 'cadence', 'active'];
  const record = Object.fromEntries(names.map((name, index) => [name, fields[index]]));
  const details = (before?: Row | null) => ({ as_admin: isManager(user), title: fields[0] + ' · ' + fields[1], before, after: record });
  return db.transaction(async (tx) => {
    if (id) {
      const old = await first(tx, `SELECT ${names.join()} FROM sites WHERE team_id=? AND id=?`, user.team_id, id);
      const updated = await first(tx, `UPDATE sites SET site_code=?,name=?,customer_name=?,customer_code=?,cadence=?,active=COALESCE(?,active),updated_by=?,updated_at=?
        WHERE team_id=? AND id=? AND ${actorAllowed(requiredRole)} RETURNING id,active`, ...fields, user.id, now, user.team_id, id, ...actor);
      if (updated) {
        const action = old!.active === updated.active ? 'ctc.site.edit' : updated.active ? 'ctc.site.restore' : 'ctc.site.archive';
        record.active = updated.active;
        await auditEvent(tx, user, now, action, id, details(old));
        return { id: updated.id };
      }
      await requireActor(tx, user, requiredRole);
      notFound();
    }
    const created = await first(tx, `INSERT INTO sites(id,team_id,site_code,name,customer_name,customer_code,cadence,active,created_by,created_at,updated_by,updated_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE ${actorAllowed(requiredRole)} RETURNING id`,
      crypto.randomUUID(), user.team_id, ...fields, user.id, now, user.id, now, ...actor);
    if (!created) forbidden();
    await auditEvent(tx, user, now, 'ctc.site.create', created.id, details());
    return created;
  });
}

const displayName = async (db: Transaction, id: string): Promise<string | undefined> => (await first(db, 'SELECT display_name FROM users WHERE id=?', id))?.display_name;

async function assignSite(db: Database, user: Actor, body: JsonBody): Promise<{ ok: true }> {
  const site = textField(body.site_id, 'ไซต์', 100);
  const member = textField(body.user_id, 'สมาชิก', 100);
  const assigned = choice(body.assigned, [true, false], 'การมอบหมาย');
  const team = user.team_id;
  if (!await first(db, 'SELECT id FROM sites WHERE team_id=? AND id=?', team, site)) notFound();
  const membership = await first(db, 'SELECT active FROM memberships WHERE team_id=? AND user_id=?', team, member);
  if (!membership) notFound();
  const admin = actorBindings(user, 'manager');
  return db.transaction(async (tx) => {
    if (assigned) {
      if (!membership.active) fail(400, 'กรุณาเลือกสมาชิกที่ใช้งานอยู่');
      const inserted = await first(tx, `INSERT INTO site_assignments(team_id,site_id,user_id)
        SELECT s.team_id,s.id,m.user_id FROM sites s JOIN memberships m ON m.team_id=s.team_id AND m.user_id=? AND m.active=1
        WHERE s.team_id=? AND s.id=? AND ${actorAllowed('manager')}
        ON CONFLICT(team_id,site_id,user_id) DO NOTHING RETURNING site_id`, member, team, site, ...admin);
      if (inserted) {
        await auditEvent(tx, user, new Date().toISOString(), 'ctc.assignment', site, { as_admin: true, before: { assigned: false }, after: { assigned: true, owner: await displayName(tx, member) } });
        await notify(tx, user, new Date().toISOString(), [[member, 'assigned']], { kind: 'site', id: site });
      } else {
        await requireActor(tx, user, 'manager');
        if (!await first(tx, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', team, member)) {
          fail(400, 'กรุณาเลือกสมาชิกที่ใช้งานอยู่');
        }
      }
    } else {
      const removed = await first(tx, `DELETE FROM site_assignments
        WHERE team_id=? AND site_id=? AND user_id=? AND ${actorAllowed('manager')} RETURNING site_id`, team, site, member, ...admin);
      if (!removed) await requireActor(tx, user, 'manager');
      else await auditEvent(tx, user, new Date().toISOString(), 'ctc.assignment', site, { as_admin: true, before: { assigned: true, owner: await displayName(tx, member) }, after: { assigned: false } });
    }
    return { ok: true };
  });
}

async function savePeriod(db: Database, user: Actor, id: string | undefined, body: JsonBody): Promise<Row> {
  const team = user.team_id;
  const siteId = textField(body.site_id, 'ไซต์', 100);
  const site = await first(db, 'SELECT id,active FROM sites WHERE team_id=? AND id=?', team, siteId);
  if (!site) notFound();
  const [start, end] = dateRange(body);
  const due = bangkokDeadline(body.due_local);
  const waived = optionalBoolean(body.waived, 'การยกเว้นรอบ') ? 1 : 0;
  const admin = actorBindings(user, 'manager');
  return db.transaction(async (tx) => {
    if (id) {
      const old = await first(tx, 'SELECT site_id,due_at,starts_on,ends_on,waived FROM reporting_periods WHERE team_id=? AND id=?', team, id);
      if (!old) notFound();
      if (old.site_id !== siteId) fail(400, 'รอบที่สร้างแล้วต้องอยู่ในไซต์เดิม');
      // The form sends what it opened with, so a change made meanwhile is not overwritten.
      const previous = textField(body.previous, 'ค่าก่อนแก้', 100, false);
      const updated = await first(tx, `UPDATE reporting_periods SET starts_on=?,ends_on=?,due_at=?,waived=?
        WHERE team_id=? AND id=? AND site_id=? AND (?::text IS NULL OR concat_ws('|',starts_on,ends_on,due_at,waived)=?)
          AND ${actorAllowed('manager')} RETURNING id`,
        start, end, due, waived, team, id, siteId, previous, previous, ...admin);
      if (updated) {
        await auditEvent(tx, user, new Date().toISOString(), 'ctc.period.edit', id, {
          before: { starts_on: old.starts_on, ends_on: old.ends_on, due_at: old.due_at, waived: old.waived },
          after: { starts_on: start, ends_on: end, due_at: due, waived } });
        if (old.due_at !== due) await notifyDeadline(tx, user, new Date().toISOString(), siteId, id);
        return updated;
      }
      await requireActor(tx, user, 'manager');
      conflict();
    }
    if (!site.active) fail(400, 'กรุณาเลือกไซต์ที่เปิดใช้งาน');
    const created = await first(tx, `INSERT INTO reporting_periods(id,team_id,site_id,starts_on,ends_on,due_at,waived)
      SELECT ?,s.team_id,s.id,?,?,?,? FROM sites s
      WHERE s.team_id=? AND s.id=? AND s.active=1 AND ${actorAllowed('manager')} RETURNING id`,
      crypto.randomUUID(), start, end, due, waived, team, siteId, ...admin);
    if (created) {
      await auditEvent(tx, user, new Date().toISOString(), 'ctc.period.create', created.id, { as_admin: true, after: { starts_on: start, ends_on: end, due_at: due, waived } });
      return created;
    }
    await requireActor(tx, user, 'manager');
    conflict();
  });
}
