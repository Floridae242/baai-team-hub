// Points, badges and profile frames earned from activity the server can verify (docs/achievements.md).
// These "แต้มสะสม" are separate from the leaderboard's per-round sharing score. Each award is one row; the same event
// can never pay twice (UNIQUE in migration 015), and a row whose source stops being true is revoked, not deleted.

type AchievementRule = 'aar_card_selected' | 'first_aar' | 'applied_context' | 'help_confirmed' | 'answer_selected';
interface AchievementDef { name: string; kind: 'badge' | 'achievement'; once: boolean; points: number; how: string }

// `once`: one award per person, ever (the source can change). Otherwise one per event.
const achievementDefs: Record<AchievementRule, AchievementDef> = {
  aar_card_selected: { name: 'ร่วมเก็บบทเรียน', kind: 'badge', once: true, points: 10,
    how: 'การ์ดของคุณถูกเลือกเข้าบทสรุป AAR ที่เจ้าของรอบเผยแพร่ (ครั้งแรก)' },
  first_aar: { name: 'บทเรียนแรกของคุณ', kind: 'achievement', once: true, points: 20,
    how: 'เผยแพร่บทเรียน AAR ของคุณเองเป็นครั้งแรก' },
  applied_context: { name: 'บทเรียนได้ไปต่อ', kind: 'badge', once: false, points: 30,
    how: 'เพื่อนร่วมทีมเล่าว่านำบทเรียนของคุณไปใช้อย่างไร (ได้ทุกครั้งที่มีคนใหม่ ป้ายได้ครั้งแรก)' },
  help_confirmed: { name: 'เพื่อนร่วมทีมที่พึ่งได้', kind: 'badge', once: false, points: 20,
    how: 'ผู้ขอยืนยันว่าคำขอความช่วยเหลือที่คุณรับเสร็จตามที่ตกลง (ป้ายได้ครั้งแรก)' },
  answer_selected: { name: 'คำตอบช่วยได้', kind: 'badge', once: false, points: 15,
    how: 'คำตอบของคุณถูกเลือกว่าช่วยแก้ปัญหาในชุมชน (ป้ายได้ครั้งแรก)' },
};
const achievementRuleIds = Object.keys(achievementDefs) as AchievementRule[];
// Caps on rules that two people could farm by writing for each other. Months are Thai calendar months.
// `month`: awards one person can earn from the rule in a month. `pair`: awards one person can earn from the same other person in a month.
const achievementCaps: Partial<Record<AchievementRule, { month: number; pair: number }>> = { applied_context: { month: 2, pair: 1 } };
const thaiOffsetMs = 7 * 60 * 60 * 1000;

// Start of the Thai month containing `now`, and of the next one, as UTC ISO strings (they sort like the stored times).
function thaiMonthRange(now: string): [string, string] {
  const thai = new Date(new Date(now).getTime() + thaiOffsetMs);
  const start = Date.UTC(thai.getUTCFullYear(), thai.getUTCMonth(), 1) - thaiOffsetMs;
  const end = Date.UTC(thai.getUTCFullYear(), thai.getUTCMonth() + 1, 1) - thaiOffsetMs;
  return [new Date(start).toISOString(), new Date(end).toISOString()];
}

const achievementFrames = [{ id: 'bee', name: 'ผึ้งนักสะสม' }];
const achievementFrameDefault = 100;
const achievementPointsMax = 100;
const achievementHistory = 50;
const appliedNoteMin = 20;

// Whether an award's source is still true. Only the reader and the author's own rows are looked at.
const achievementValid: Record<AchievementRule, string> = {
  aar_card_selected: `EXISTS (SELECT 1 FROM aar_summary_cards l
      JOIN knowledge_posts p ON p.team_id=l.team_id AND p.id=l.post_id AND p.status='published'
      JOIN aar_cards c ON c.team_id=l.team_id AND c.id=l.card_id
    WHERE l.team_id=a.team_id AND l.card_id=a.source_id AND c.author_id=a.user_id)`,
  first_aar: `EXISTS (SELECT 1 FROM knowledge_posts p WHERE p.team_id=a.team_id AND p.id=a.source_id
    AND p.author_id=a.user_id AND p.type='aar' AND p.status='published')`,
  applied_context: `EXISTS (SELECT 1 FROM knowledge_applied k
      JOIN knowledge_posts p ON p.team_id=k.team_id AND p.id=k.post_id AND p.status='published' AND p.author_id=a.user_id
    WHERE k.team_id=a.team_id AND k.post_id=a.source_id AND k.user_id=a.actor_id AND k.note IS NOT NULL)`,
  help_confirmed: `EXISTS (SELECT 1 FROM help_requests h WHERE h.team_id=a.team_id AND h.id=a.source_id
    AND h.recipient_id=a.user_id AND h.confirmed_at IS NOT NULL)`,
  answer_selected: `EXISTS (SELECT 1 FROM community_solutions s
      JOIN community_replies r ON r.team_id=s.team_id AND r.id=s.reply_id
      JOIN community_topics t ON t.team_id=s.team_id AND t.id=s.topic_id
    WHERE s.team_id=a.team_id AND s.reply_id=a.source_id AND r.author_id=a.user_id AND r.author_id<>t.author_id
      AND t.hidden_at IS NULL AND r.hidden_at IS NULL)`,
};

interface AchievementSettings { rules: Record<AchievementRule, { points: number; enabled: boolean }>; frame_at: number; updated_at: string | null }

async function achievementSettings(db: Transaction, team: string): Promise<AchievementSettings> {
  const row = await first(db, "SELECT value,updated_at FROM team_settings WHERE team_id=? AND setting_key='achievements'", team);
  const saved = row ? JSON.parse(row.value) : {};
  const rules = Object.fromEntries(achievementRuleIds.map((rule) => [rule, {
    points: Number.isInteger(saved.rules?.[rule]?.points) ? saved.rules[rule].points : achievementDefs[rule].points,
    enabled: saved.rules?.[rule]?.enabled !== false,
  }])) as AchievementSettings['rules'];
  return { rules, frame_at: Number.isInteger(saved.frame_at) ? saved.frame_at : achievementFrameDefault, updated_at: row?.updated_at ?? null };
}

interface AchievementGrant { recipient: string; rule: AchievementRule; key: string; kind: string; id: string; by: string | null; reason: string }
interface AchievementGiven { id: string; points: number; rule: AchievementRule; reason: string; name: string }

// Gives the award once. Returns it only when it is new: a resend, a concurrent twin, or an event that already paid
// before returns null. An award that was revoked and whose event happened again is restored without a second payment.
async function grantAchievement(tx: Transaction, actor: Actor & { noticeFailed?: boolean; notices?: Set<string> }, now: string,
  grant: AchievementGrant): Promise<AchievementGiven | null> {
  const settings = await achievementSettings(tx, actor.team_id);
  const rule = settings.rules[grant.rule];
  if (!rule.enabled) return null;
  if (!await first(tx, 'SELECT 1 FROM memberships WHERE team_id=? AND user_id=? AND active=1', actor.team_id, grant.recipient)) return null;
  const key = achievementDefs[grant.rule].once ? 'once' : grant.key;
  const old = await first(tx, 'SELECT id FROM achievement_awards WHERE team_id=? AND user_id=? AND rule=? AND source_key=?',
    actor.team_id, grant.recipient, grant.rule, key);
  const cap = achievementCaps[grant.rule];
  if (cap && !old) {
    // The recipient's membership row is the lock, so two readers at once cannot both slip under the cap.
    await tx.prepare('SELECT 1 FROM memberships WHERE team_id=? AND user_id=? FOR UPDATE').bind(actor.team_id, grant.recipient).run();
    const [from, to] = thaiMonthRange(now);
    const used = await first(tx, `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE actor_id=?) AS pair FROM achievement_awards
      WHERE team_id=? AND user_id=? AND rule=? AND revoked_at IS NULL AND granted_at>=? AND granted_at<?`,
    grant.by, actor.team_id, grant.recipient, grant.rule, from, to);
    if (Number(used!.total) >= cap.month || Number(used!.pair) >= cap.pair) return null;
  }
  const id = old?.id ?? crypto.randomUUID();
  const result = await tx.prepare(`INSERT INTO achievement_awards(id,team_id,user_id,rule,source_key,source_kind,source_id,actor_id,points,reason,granted_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(team_id,user_id,rule,source_key) DO UPDATE SET source_kind=excluded.source_kind,source_id=excluded.source_id,
      actor_id=excluded.actor_id,revoked_at=NULL,revoked_reason=NULL
    WHERE achievement_awards.revoked_at IS NOT NULL`)
    .bind(id, actor.team_id, grant.recipient, grant.rule, key, grant.kind, grant.id, grant.by, rule.points, grant.reason, now).run();
  if (!result.meta.changes || old) return null;
  await auditEvent(tx, actor, now, 'achievement.grant', id, { after: { rule: grant.rule, points: rule.points, user: grant.recipient } });
  try {
    await sendNotices(tx, actor, now, new Map([[grant.recipient, 'award']]), { kind: 'achievement', id });
  } catch (error) {
    actor.noticeFailed = true;
    throw error;
  }
  return { id, points: rule.points, rule: grant.rule, reason: grant.reason, name: achievementDefs[grant.rule].name };
}

// Awards that depend on a source follow it: revoked when it is gone, restored when it is back.
async function reconcileAchievements(tx: Transaction, user: Actor, now: string): Promise<void> {
  for (const rule of achievementRuleIds) {
    const rows = await all(tx, `SELECT a.id,a.revoked_at,(${achievementValid[rule]}) AS valid FROM achievement_awards a
      WHERE a.team_id=? AND a.user_id=? AND a.rule=?`, user.team_id, user.id, rule);
    for (const row of rows) {
      if (row.valid && row.revoked_at) {
        const done = await tx.prepare('UPDATE achievement_awards SET revoked_at=NULL,revoked_reason=NULL WHERE team_id=? AND id=? AND revoked_at IS NOT NULL')
          .bind(user.team_id, row.id).run();
        if (done.meta.changes) await auditEvent(tx, user, now, 'achievement.restore', row.id, { after: { rule } });
      } else if (!row.valid && !row.revoked_at) {
        const done = await tx.prepare(`UPDATE achievement_awards SET revoked_at=?,revoked_reason='ต้นทางถูกยกเลิก ลบ หรือเปลี่ยนไปแล้ว'
          WHERE team_id=? AND id=? AND revoked_at IS NULL`).bind(now, user.team_id, row.id).run();
        if (done.meta.changes) await auditEvent(tx, user, now, 'achievement.revoke', row.id, { before: { rule } });
      }
    }
  }
}

interface AchievementEquipped { badge: { id: string; name: string } | null; frame: { id: string; name: string } | null }

// The totals a person unlocks from. Badges and frames follow active awards, so they go away with them.
async function achievementStanding(tx: Transaction, team: string, userId: string) {
  const [awards, settings, worn] = await Promise.all([
    all(tx, 'SELECT id,rule,points,reason,granted_at,revoked_at,revoked_reason FROM achievement_awards WHERE team_id=? AND user_id=? ORDER BY granted_at DESC,id',
      team, userId),
    achievementSettings(tx, team),
    first(tx, 'SELECT badge,frame FROM achievement_profile WHERE team_id=? AND user_id=?', team, userId),
  ]);
  const active = awards.filter((award) => !award.revoked_at);
  const points = active.reduce((total, award) => total + Number(award.points), 0);
  const unlockedBadges = new Set(active.map((award) => award.rule as string));
  const frameOpen = (id: string) => achievementFrames.some((frame) => frame.id === id) && points >= settings.frame_at;
  const badgeId = worn?.badge && unlockedBadges.has(worn.badge) ? worn.badge as AchievementRule : null;
  const frameId = worn?.frame && frameOpen(worn.frame) ? worn.frame as string : null;
  const equipped: AchievementEquipped = {
    badge: badgeId ? { id: badgeId, name: achievementDefs[badgeId].name } : null,
    frame: frameId ? { id: frameId, name: achievementFrames.find((frame) => frame.id === frameId)!.name } : null,
  };
  return { awards, active, points, unlockedBadges, frameOpen, settings, equipped };
}

// The profile section. My own profile gets everything; anyone else's gets only what the owner wears.
async function readAchievements(tx: Transaction, user: Actor, ownerId: string, now: string) {
  if (ownerId !== user.id) return { equipped: (await achievementStanding(tx, user.team_id, ownerId)).equipped, me: null };
  await reconcileAchievements(tx, user, now);
  const standing = await achievementStanding(tx, user.team_id, ownerId);
  const { awards, active, points, settings } = standing;
  const frames = achievementFrames.map((frame) => ({
    ...frame, unlocked: points >= settings.frame_at, needed: Math.max(0, settings.frame_at - points),
    how: `มีแต้มสะสมครบ ${settings.frame_at} แต้ม`,
  }));
  const rules = achievementRuleIds.map((rule) => {
    const first_award = active.filter((award) => award.rule === rule).at(-1);
    return { id: rule, ...achievementDefs[rule], points: settings.rules[rule].points, enabled: settings.rules[rule].enabled,
      unlocked: Boolean(first_award), earned_at: first_award?.granted_at ?? null };
  });
  return {
    equipped: standing.equipped,
    me: {
      points, frame_at: settings.frame_at, rules, frames,
      next: frames.find((frame) => !frame.unlocked) ?? null,
      history: awards.slice(0, achievementHistory).map((award) => ({
        id: award.id, rule: award.rule, points: Number(award.points), reason: award.reason, granted_at: award.granted_at,
        revoked_at: award.revoked_at, revoked_reason: award.revoked_reason,
      })),
      can_configure: user.role === 'admin', version: settings.updated_at,
    },
  };
}

async function equipAchievement(db: Database, user: Actor, now: string, body: JsonBody): Promise<{ ok: true }> {
  const badge = textField(body.badge, 'ตรา', 40, false);
  const frame = textField(body.frame, 'กรอบโปรไฟล์', 40, false);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    await reconcileAchievements(tx, user, now);
    const standing = await achievementStanding(tx, user.team_id, user.id);
    if (badge && !standing.unlockedBadges.has(badge)) fail(403, 'ตรานี้ยังไม่ปลดล็อก');
    if (frame && !standing.frameOpen(frame)) fail(403, 'กรอบนี้ยังไม่ปลดล็อก');
    await tx.prepare(`INSERT INTO achievement_profile(team_id,user_id,badge,frame,updated_at) VALUES (?,?,?,?,?)
      ON CONFLICT(team_id,user_id) DO UPDATE SET badge=excluded.badge,frame=excluded.frame,updated_at=excluded.updated_at`)
      .bind(user.team_id, user.id, badge, frame, now).run();
    return { ok: true as const };
  });
}

async function saveAchievementRules(db: Database, user: Actor, now: string, body: JsonBody): Promise<{ ok: true }> {
  if (user.role !== 'admin') forbidden();
  const version = optionalVersion(body.version);
  const rules = Object.fromEntries(achievementRuleIds.map((rule) => {
    const points = Number(body['points_' + rule]);
    if (!Number.isInteger(points) || points < 0 || points > achievementPointsMax) fail(400, `แต้มต้องเป็นจำนวนเต็ม 0 ถึง ${achievementPointsMax}`);
    return [rule, { points, enabled: optionalBoolean(body['on_' + rule], 'การเปิดใช้') }];
  }));
  const frameAt = Number(body.frame_at);
  if (!Number.isInteger(frameAt) || frameAt < 10 || frameAt > 10000) fail(400, 'แต้มที่ปลดล็อกกรอบต้องเป็นจำนวนเต็ม 10 ถึง 10000');
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'admin');
    const current = await achievementSettings(tx, user.team_id);
    if (current.updated_at !== version) conflict();
    const value = JSON.stringify({ rules, frame_at: frameAt });
    await tx.prepare(`INSERT INTO team_settings(team_id,setting_key,value,updated_by,updated_at) VALUES (?,'achievements',?,?,?)
      ON CONFLICT(team_id,setting_key) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
      .bind(user.team_id, value, user.id, afterVersion(now, current.updated_at ?? '')).run();
    await auditEvent(tx, user, now, 'team.setting', 'achievements', { after: value });
    return { ok: true as const };
  });
}
