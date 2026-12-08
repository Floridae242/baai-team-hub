// CTC report for one round.
async function saveUpdate(db: Database, user: Actor, now: string, id: string, body: JsonBody): Promise<Row | null> {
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
      -- A report moved to the trash since it was read above is not rewritten.
      AND NOT EXISTS (SELECT 1 FROM site_updates_all gone WHERE gone.team_id=p.team_id AND gone.period_id=p.id AND gone.deleted_at IS NOT NULL)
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
  const result = await db.transaction(async (tx) => {
    const [written] = await runAll(tx, statements);
    if (written.meta.changes && owner && (owner !== period.followup_owner_id || followup !== period.followup_on)) {
      await notify(tx, user, when, [[owner, owner !== period.followup_owner_id ? 'assigned' : 'due']],
        { kind: 'site', id: period.site_id, anchor: 'p-' + id });
    }
    return written;
  });
  if (result.meta.changes) {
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
