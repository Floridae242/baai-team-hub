import { createPostgres } from '../db/adapter.mjs';
import { assertNoDemoData, migrate } from '../db/migrate.mjs';
import { databaseOptions } from '../db/config.mjs';

let db;
try {
  db = createPostgres(databaseOptions(process.env));
  await assertNoDemoData(db);
  const applied = await migrate(db);
  console.log(applied.length ? 'Applied: ' + applied.join(', ') : 'Database is up to date');
} catch (error) {
  // Driver messages can include connection details, so only the code or our own text is printed.
  console.error('Migration failed:', error.code || error.message);
  process.exitCode = 1;
} finally {
  await db?.close();
}
