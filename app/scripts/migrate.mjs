import { createPostgres } from '../db/adapter.mjs';
import { assertNoDemoData, migrate } from '../db/migrate.mjs';
import { databaseOptions } from '../db/config.mjs';
import { recordJob } from '../db/jobs.mjs';
import { randomUUID } from 'node:crypto';

let db;
const jobId = randomUUID();
const startedAt = new Date().toISOString();
// Written outside the migration's transaction, so a failed run still leaves its line. The run that creates the
// log table has nowhere to put "started".
const record = (code, outcome, level, details) => recordJob(db, process.env, { code, outcome, level, jobId, startedAt, details });
try {
  db = createPostgres(databaseOptions(process.env));
  await assertNoDemoData(db);
  await record('MIGRATION_STARTED', 'started');
  const applied = await migrate(db);
  await record('MIGRATION_SUCCEEDED', 'success', 'info', { count: applied.length, files: applied.join(', ') });
  console.log(applied.length ? 'Applied: ' + applied.join(', ') : 'Database is up to date');
} catch (error) {
  // Driver messages can include connection details, so only the code or our own text is printed.
  console.error('Migration failed:', error.code || error.message);
  if (db) await record('MIGRATION_FAILED', 'failed', 'error', { error: String(error.code || error.name) });
  process.exitCode = 1;
} finally {
  await db?.close();
}
