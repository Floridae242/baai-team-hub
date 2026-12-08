// The server side of the calendar. It has no read address of its own: the page is built from /api/state,
// of which `listTasks` is one part, and its one write is POST /api/period-shift.
import type { ShiftResponse, ShiftScope } from '../../shared/types/period-shift';
import type { TopicTask } from '../../shared/types/state';

// The team state carries a bounded list: open tasks up to OPEN_TASK_LIMIT, the reader's own open tasks (the overview's
// "next work" is built from them) and the newest finished ones. When that leaves something out, `tasks_partial` tells
// the calendar to read each month it shows from `listMonthTasks`, which filters by date before any limit.
const OPEN_TASK_LIMIT = 5000;
const DONE_TASK_LIMIT = 300;
const MONTH_TASK_LIMIT = 5000;

const taskRows = (where: string) => `
    SELECT e.id,e.topic_kind,e.topic_id,e.title,e.type,e.owner_id,e.due_on,e.status,o.display_name AS owner_name,
      COALESCE(s.site_code || ' · ' || s.name,p.title,d.title) AS topic_title
    FROM topic_entries e LEFT JOIN users o ON o.id=e.owner_id
    LEFT JOIN sites s ON e.topic_kind='site' AND s.team_id=e.team_id AND s.id=e.topic_id
    LEFT JOIN ndp_proposals p ON e.topic_kind='ndp' AND p.team_id=e.team_id AND p.id=e.topic_id
    LEFT JOIN skill_demands d ON e.topic_kind='skill' AND d.team_id=e.team_id AND d.id=e.topic_id
    WHERE e.team_id=? AND e.status<>'archived' AND ${where}`;

/** Tasks with a date or an owner, for the calendar and "my work", oldest date first. */
function listTasks(db: Transaction, user: Actor): Promise<TopicTask[]> {
  return all<TopicTask>(db, `
  WITH task AS (${taskRows('(e.due_on IS NOT NULL OR e.owner_id IS NOT NULL)')})
  SELECT * FROM (
    (SELECT * FROM task WHERE status<>'done' ORDER BY due_on NULLS LAST,id LIMIT ${OPEN_TASK_LIMIT})
    UNION
    (SELECT * FROM task WHERE status<>'done' AND owner_id=? ORDER BY due_on NULLS LAST,id LIMIT ${OPEN_TASK_LIMIT})
    UNION
    (SELECT * FROM task WHERE status='done' ORDER BY due_on DESC NULLS LAST,id LIMIT ${DONE_TASK_LIMIT})) chosen
  ORDER BY due_on NULLS LAST,id`, user.team_id, user.id);
}

/** Whether `listTasks` had to leave anything out. */
async function tasksArePartial(db: Transaction, user: Actor): Promise<boolean> {
  const count = await first<{ open: number; done: number }>(db, `
    SELECT COUNT(*) FILTER (WHERE status<>'done') AS open,COUNT(*) FILTER (WHERE status='done') AS done
    FROM topic_entries WHERE team_id=? AND status<>'archived' AND (due_on IS NOT NULL OR owner_id IS NOT NULL)`, user.team_id);
  return Number(count!.open) > OPEN_TASK_LIMIT || Number(count!.done) > DONE_TASK_LIMIT;
}

/** Every task due in one month of the calendar, with the neighbouring days its grid also shows. */
async function listMonthTasks(db: Transaction, user: Actor, params: URLSearchParams, now: string): Promise<{ tasks: TopicTask[]; partial: boolean }> {
  await requireActor(db, user);
  const month = contributionMonth(params.get('month'), now);
  const [year, number] = month.split('-').map(Number) as [number, number];
  const from = new Date(Date.UTC(year, number - 1, 1 - 7)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(year, number, 7)).toISOString().slice(0, 10);
  const rows = await all<TopicTask>(db, `${taskRows('e.due_on BETWEEN ? AND ?')}
    ORDER BY e.due_on,e.id LIMIT ${MONTH_TASK_LIMIT + 1}`, user.team_id, from, to);
  return { tasks: rows.slice(0, MONTH_TASK_LIMIT), partial: rows.length > MONTH_TASK_LIMIT };
}

const shiftScopes: readonly ShiftScope[] = ['one', 'following', 'all'];

interface TargetRound { site_id: string; starts_on: string }
interface OpenRound { id: string; starts_on: string; due_at: string }

// Deadlines only, and only for rounds with no report; period ranges and submission times stay.
// The body is whatever the caller sent, so every field is checked here and not taken from its type.
async function shiftDeadlines(db: Database, user: Actor, now: string, body: JsonBody): Promise<ShiftResponse> {
  if (!isManager(user)) forbidden();
  const periodId = textField(body.period_id, 'รอบรายงาน', 100);
  const scope = choice(body.scope, shiftScopes, 'ขอบเขตการเลื่อน');
  const days: number = typeof body.days === 'number' && Number.isInteger(body.days) && body.days !== 0 && Math.abs(body.days) <= 60 ?
    body.days : fail(400, 'ระบุจำนวนวันที่เลื่อน -60 ถึง 60 และไม่เป็น 0');
  const expected = Array.isArray(body.expected) ? body.expected.map(String).sort().join() : '';
  return db.transaction(async (tx) => {
    await requireActor(tx, user, 'manager');
    const target = await first<TargetRound>(tx, 'SELECT site_id,starts_on FROM reporting_periods WHERE team_id=? AND id=?',
      user.team_id, periodId);
    if (!target) notFound();
    const open = await all<OpenRound>(tx, `SELECT p.id,p.starts_on,p.due_at FROM reporting_periods p
      WHERE p.team_id=? AND p.site_id=? AND p.waived=0
        AND NOT EXISTS (SELECT 1 FROM site_updates u WHERE u.team_id=p.team_id AND u.period_id=p.id)
      ORDER BY p.starts_on,p.id`, user.team_id, target.site_id);
    const affected = open.filter((row) => scope === 'all' || (scope === 'one' ? row.id === periodId : row.starts_on >= target.starts_on));
    if (!affected.length) fail(409, 'ไม่มีรอบที่ยังไม่ส่งให้เลื่อน');
    // Same rounds with the same deadlines as the preview, or someone else has moved them since.
    if (affected.map((row) => `${row.id}|${row.due_at}`).sort().join() !== expected) conflict();
    const changes = affected.map((row) => ({ id: row.id, from: row.due_at, to: new Date(Date.parse(row.due_at) + days * 86400000).toISOString() }));
    for (const change of changes) {
      await tx.prepare('UPDATE reporting_periods SET due_at=? WHERE team_id=? AND id=?').bind(change.to, user.team_id, change.id).run();
    }
    await auditEvent(tx, user, now, 'ctc.deadlines.shift', target.site_id, { scope, days, changes,
      before: { due_at: changes.map((change) => change.from) }, after: { due_at: changes.map((change) => change.to), days } });
    await notifyDeadline(tx, user, now, target.site_id, changes[0]!.id);
    return { changed: changes.length };
  });
}
