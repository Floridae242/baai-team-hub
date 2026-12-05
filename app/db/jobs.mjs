// Events from work that runs outside a request: app start, migration and log cleanup.
// A logging failure never stops the work it describes.
import { randomUUID } from 'node:crypto';

const retentionDays = (env) => {
  const days = Number(env.BAAI_LOG_RETENTION_DAYS || 30);
  return Number.isInteger(days) && days >= 1 && days <= 3650 ? days : 30;
};

export async function recordJob(db, env, { code, module = 'job', level = 'info', outcome, jobId, startedAt, details: raw, version = '-' }) {
  const details = raw && Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value.join(', ') : value]));
  const at = new Date().toISOString();
  const environment = String(env.BAAI_ENVIRONMENT || 'unspecified').slice(0, 40);
  console.log(JSON.stringify({ time: at, environment, version, module, level, code, outcome, job_id: jobId, ...details }));
  try {
    const { found } = await db.prepare("SELECT to_regclass('system_events') IS NOT NULL AS found").bind().first();
    if (!found) return;
    await db.prepare(`INSERT INTO system_events(at,last_at,environment,version,module,level,code,outcome,job_id,started_at,details)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(at, at, environment, version, module, level, code, outcome, jobId ?? null, startedAt ?? null, details ? JSON.stringify(details) : null).run();
  } catch (error) {
    console.error(JSON.stringify({ time: at, code: 'LOG_WRITE_FAILED', error: error.code || error.name }));
  }
}

// Runs `work` as a job with a started line and a result line. `work` returns the details to keep.
export async function runJob(db, env, name, work, version) {
  const jobId = randomUUID();
  const startedAt = new Date().toISOString();
  await recordJob(db, env, { code: name + '_STARTED', outcome: 'started', jobId, startedAt, version });
  try {
    const details = await work();
    await recordJob(db, env, { code: name + '_SUCCEEDED', outcome: 'success', jobId, startedAt, details, version });
    return details;
  } catch (error) {
    await recordJob(db, env, { code: name + '_FAILED', level: 'error', outcome: 'failed', jobId, startedAt, version,
      details: { error: String(error.code || error.name).slice(0, 60) } });
    throw error;
  }
}

// Rows per delete, so a large backlog stays well inside the server's statement timeout.
const CLEANUP_BATCH = 5000;

// Only technical events age out. An event an admin wrote a note on is kept; notes and the audit log are never touched.
export function cleanupEvents(db, env, version) {
  return runJob(db, env, 'LOG_CLEANUP', async () => {
    const before = new Date(Date.now() - retentionDays(env) * 86400000).toISOString();
    const batch = db.prepare(`DELETE FROM system_events WHERE id IN (SELECT id FROM system_events WHERE last_at<?
      AND NOT EXISTS (SELECT 1 FROM admin_notes n WHERE n.event_id=system_events.id) LIMIT ${CLEANUP_BATCH})`);
    let removed = 0;
    let changes;
    do {
      ({ meta: { changes } } = await batch.bind(before).run());
      removed += changes;
    } while (changes === CLEANUP_BATCH);
    return { removed, days: retentionDays(env) };
  }, version);
}
