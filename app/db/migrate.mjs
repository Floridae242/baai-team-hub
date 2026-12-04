// Applies db/migrations/*.sql once each, in name order, and records what ran.
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('./migrations/', import.meta.url);

export async function migrate(db) {
  const files = readdirSync(folder).filter((file) => file.endsWith('.sql')).sort();
  return db.transaction(async (tx) => {
    // Two instances starting together must not apply the same file twice. The one that waits for the
    // lock must then see what the other committed, which a serializable snapshot would hide.
    await tx.exec('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await tx.prepare('SELECT pg_advisory_xact_lock(727100)').bind().run();
    await tx.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version TEXT PRIMARY KEY)');
    const { results } = await tx.prepare('SELECT version FROM schema_migrations').bind().all();
    const applied = new Set(results.map((row) => row.version));
    if ([...applied].some((version) => !files.includes(version))) {
      throw new Error('Database migration version is newer than this application');
    }
    const pending = files.filter((file) => !applied.has(file));
    for (const file of pending) {
      await tx.exec(readFileSync(new URL(file, folder), 'utf8'));
      await tx.prepare('INSERT INTO schema_migrations(version) VALUES (?)').bind(file).run();
    }
    return pending;
  });
}

// UAT and production databases must never hold the developer demo accounts or their sample content.
export async function assertNoDemoData(db) {
  const { found } = await db.prepare("SELECT to_regclass('users') IS NOT NULL AS found").bind().first();
  if (found && await db.prepare("SELECT 1 FROM users WHERE identity_subject LIKE 'demo-%' LIMIT 1").bind().first()) {
    throw new Error('This database holds demo data. Use a new, empty database.');
  }
}
