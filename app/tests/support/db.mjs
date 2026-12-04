// A migrated database per test: PGlite by default, a real server when TEST_DATABASE_URL is set.
import { randomBytes } from 'node:crypto';
import { createPglite, createPostgres } from '../../db/adapter.mjs';
import { migrate } from '../../db/migrate.mjs';
import { seedDemo } from '../../scripts/seed.mjs';

async function onServer(t, serverUrl) {
  const name = 'baai_test_' + randomBytes(6).toString('hex');
  const admin = createPostgres({ connectionString: serverUrl, ssl: false, max: 1 });
  await admin.exec('CREATE DATABASE ' + name);
  const url = new URL(serverUrl);
  url.pathname = '/' + name;
  const db = createPostgres({ connectionString: url.href, ssl: false });
  t.after(async () => {
    await db.close();
    await admin.exec(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.close();
  });
  return db;
}

export async function testDB(t, { seed = true, migrated = true } = {}) {
  let db;
  if (process.env.TEST_DATABASE_URL) {
    db = await onServer(t, process.env.TEST_DATABASE_URL);
  } else {
    db = await createPglite();
    t.after(() => db.close());
  }
  if (!migrated) return db;
  await migrate(db);
  if (seed) await seedDemo(db);
  return db;
}
