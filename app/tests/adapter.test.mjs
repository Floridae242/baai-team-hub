import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPglite, createPostgres, retrying, toPositional } from '../db/adapter.mjs';
import { migrate } from '../db/migrate.mjs';

async function scratch(t) {
  const db = await createPglite();
  t.after(() => db.close());
  await db.exec('CREATE TABLE items(id text primary key, n integer NOT NULL)');
  return db;
}
const insert = (db, id, n = 1) => db.prepare('INSERT INTO items VALUES (?,?) ON CONFLICT(id) DO NOTHING').bind(id, n);
const ids = async (db) => (await db.prepare('SELECT id FROM items ORDER BY id').bind().all()).results.map((row) => row.id);

test('question marks become numbered parameters outside quoted text', () => {
  assert.equal(toPositional("SELECT '?' , ?, ?"), "SELECT '?' , $1, $2");
  assert.equal(toPositional("SELECT 'it''s ?', ?"), "SELECT 'it''s ?', $1");
});

test('counts arrive as numbers and booleans as 0 or 1', async (t) => {
  const db = await scratch(t);
  const row = await db.prepare('SELECT COUNT(*) AS n, EXISTS(SELECT 1) AS e, 1=2 AS f FROM items').bind().first();
  assert.deepEqual(row, { n: 0, e: 1, f: 0 });
});

test('run reports changed rows and first returns null when nothing matches', async (t) => {
  const db = await scratch(t);
  assert.equal((await insert(db, 'a').run()).meta.changes, 1);
  assert.equal((await insert(db, 'a').run()).meta.changes, 0);
  assert.equal((await db.prepare('UPDATE items SET n=2').bind().run()).meta.changes, 1);
  assert.equal(await db.prepare('SELECT id FROM items WHERE id=?').bind('missing').first(), null);
  assert.deepEqual(await db.prepare('INSERT INTO items VALUES (?,?) RETURNING id').bind('b', 1).first(), { id: 'b' });
});

test('a batch is all or nothing', async (t) => {
  const db = await scratch(t);
  await assert.rejects(db.batch([insert(db, 'a'), db.prepare('INSERT INTO items VALUES (?,?)').bind('b', null)]),
    { code: '23502' });
  assert.deepEqual(await ids(db), []);
  const results = await db.batch([insert(db, 'a'), insert(db, 'a')]);
  assert.deepEqual(results.map((result) => result.meta.changes), [1, 0]);
});

test('a statement issued during a failing transaction survives its rollback', async (t) => {
  const db = await scratch(t);
  const failing = db.transaction(async (tx) => {
    await insert(tx, 'inside').run();
    await new Promise((resolve) => setTimeout(resolve, 30));
    throw new Error('abort');
  });
  const [outcome] = await Promise.allSettled([failing, insert(db, 'outside').run()]);
  assert.equal(outcome.status, 'rejected');
  assert.deepEqual(await ids(db), ['outside']);
});

test('write conflicts are retried a limited number of times', async () => {
  const conflict = (code) => Object.assign(new Error('conflict'), { code });
  let calls = 0;
  assert.equal(await retrying(async () => { if (++calls < 3) throw conflict('40001'); return 'ok'; }), 'ok');
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(retrying(async () => { calls += 1; throw conflict('40P01'); }), { code: '40P01' });
  assert.equal(calls, 5);
  calls = 0;
  await assert.rejects(retrying(async () => { calls += 1; throw conflict('23505'); }), { code: '23505' });
  assert.equal(calls, 1);
});

async function migrated(t) {
  const db = await createPglite();
  t.after(() => db.close());
  await migrate(db);
  return db;
}
const BAAI = '6ca3446a-a02b-48f8-b7c5-f19d77035307';
const sql = (db, text, ...args) => db.prepare(text).bind(...args).run();

async function fixtures(db) {
  await sql(db, "INSERT INTO users VALUES ('u','u','U')");
  await sql(db, "INSERT INTO memberships(team_id,user_id,role) VALUES (?,'u','admin')", BAAI);
  await sql(db, "INSERT INTO sites VALUES ('s',?,'C1','Site','Customer',NULL,'weekly',1)", BAAI);
}

test('migrations apply once and refuse a newer database', async (t) => {
  const db = await createPglite();
  t.after(() => db.close());
  assert.deepEqual(await migrate(db), ['001_schema.sql', '002_preferences_files_portfolio.sql', '003_help_and_scores.sql', '004_collaboration.sql', '005_admin_center.sql', '006_trash.sql', '007_logs.sql', '008_team_policy.sql', '009_aar_rounds.sql', '010_applied_reactions.sql', '011_knowledge_flags.sql', '012_aar_formats.sql', '013_help_request_details.sql', '014_knowledge_notices.sql', '015_achievements.sql', '016_portfolio_studio.sql', '017_member_invites.sql']);
  assert.deepEqual(await migrate(db), []);
  assert.deepEqual(await db.prepare("SELECT id FROM teams WHERE slug='baai'").bind().first(), { id: BAAI });
  await sql(db, "INSERT INTO schema_migrations(version) VALUES ('999_future.sql')");
  await assert.rejects(migrate(db), /newer than this application/);
});

test('the database itself rejects overlapping reporting periods and duplicate site codes', async (t) => {
  const db = await migrated(t);
  await fixtures(db);
  const period = (id, start, end) => sql(db,
    'INSERT INTO reporting_periods(id,team_id,site_id,starts_on,ends_on,due_at) VALUES (?,?,?,?,?,?)',
    id, BAAI, 's', start, end, end);
  await period('p1', '2030-01-01', '2030-01-07');
  await assert.rejects(period('p2', '2030-01-05', '2030-01-09'), { code: '23P01', constraint: 'reporting_period_overlap' });
  await assert.rejects(period('p3', '2030-01-01', '2030-01-02'), (error) => ['23P01', '23505'].includes(error.code));
  await period('p4', '2030-01-08', '2030-01-09');
  await assert.rejects(sql(db, "UPDATE reporting_periods SET starts_on='2030-01-07' WHERE id='p4'"), { code: '23P01' });
  await assert.rejects(sql(db, "INSERT INTO sites VALUES ('s2',?,'C1','n','c',NULL,'weekly',1)", BAAI),
    { code: '23505', constraint: 'sites_code_unique' });
});

test('a reply moves topic activity forward and never backward', async (t) => {
  const db = await migrated(t);
  await fixtures(db);
  await sql(db, `INSERT INTO community_topics(id,team_id,author_id,category,title,body,created_at,last_activity_at)
    VALUES ('t',?,'u','idea','a','b','2030-01-02','2030-01-02')`, BAAI);
  const activity = async (id, at) => {
    await sql(db, "INSERT INTO community_replies VALUES (?,?,'t','u','r',?)", id, BAAI, at);
    return (await db.prepare("SELECT last_activity_at FROM community_topics WHERE id='t'").bind().first()).last_activity_at;
  };
  assert.equal(await activity('r1', '2030-01-01'), '2030-01-02');
  assert.equal(await activity('r2', '2030-01-03'), '2030-01-03');
});

// Against a real server only: PGlite has no JIT compiler and no connection options.
test('the server connection turns JIT off and limits how long a statement may run', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const db = createPostgres({ connectionString: process.env.TEST_DATABASE_URL, ssl: false, statementTimeoutMs: 200 });
  t.after(() => db.close());
  const setting = async (name) => (await db.prepare('SELECT current_setting(?) AS value').bind(name).first()).value;
  assert.equal(await setting('jit'), 'off');
  assert.equal(await setting('statement_timeout'), '200ms');
  await assert.rejects(db.prepare('SELECT pg_sleep(1)').bind().first(), { code: '57014' });
  await assert.rejects(db.transaction((tx) => tx.prepare('SELECT pg_sleep(1)').bind().first()), { code: '57014' });
  assert.equal(await setting('jit'), 'off', 'the connection is usable again');
});
