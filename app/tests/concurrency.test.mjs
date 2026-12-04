// Races need a real server: PGlite has a single connection, so nothing can truly overlap there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';
import { migrate } from '../db/migrate.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';

if (!process.env.TEST_DATABASE_URL) throw new Error('Run with npm run test:pg: TEST_DATABASE_URL is required.');

const origin = 'https://team.example.test';
const BAAI = '6ca3446a-a02b-48f8-b7c5-f19d77035307';
const rounds = 20;

async function req(db, path, who, body, env = {}) {
  const headers = new Headers({ 'oai-authenticated-user-id': who });
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    headers.set('Origin', origin);
  }
  const response = await worker.fetch(new Request(origin + '/api' + path, {
    headers, method: body === undefined ? 'GET' : 'POST', body: body === undefined ? undefined : JSON.stringify(body),
  }), { DB: db, BAAI_AUTH_MODE: 'sites', ...env });
  return { status: response.status, data: await response.json() };
}
const count = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).first()).n;
const statuses = (results) => results.map((result) => result.status).sort();
const date = (day) => new Date(Date.UTC(2040, 0, 1 + day)).toISOString().slice(0, 10);

test('overlapping reporting periods created together keep exactly one', async (t) => {
  const db = await testDB(t);
  for (let round = 0; round < rounds; round += 1) {
    const base = round * 20;
    const period = (from, to) => req(db, '/settings/periods', 'demo-admin',
      { site_id: 'atlas', starts_on: date(base + from), ends_on: date(base + to), due_local: date(base + to) + 'T15:00' });
    assert.deepEqual(statuses(await Promise.all([period(0, 6), period(3, 9)])), [200, 409], 'round ' + round);
    assert.equal(await count(db, 'SELECT COUNT(*) AS n FROM reporting_periods WHERE starts_on>=? AND starts_on<=?',
      date(base), date(base + 19)), 1);
  }
});

test('the same new member added twice at once is enrolled once', async (t) => {
  const db = await testDB(t);
  for (let round = 0; round < rounds; round += 1) {
    const member = { identity_subject: 'race-' + round, display_name: 'Race', role: 'member', active: true };
    const add = () => req(db, '/settings/members', 'demo-admin', member);
    assert.deepEqual(statuses(await Promise.all([add(), add()])), [200, 409], 'round ' + round);
  }
  assert.equal(await count(db, "SELECT COUNT(*) AS n FROM audit_events WHERE action='member_enrolled'"), rounds);
  assert.equal(await count(db, "SELECT COUNT(*) AS n FROM users WHERE identity_subject LIKE 'race-%'"), rounds);
});

test('two first-admin requests at once create one admin and one audit event', async (t) => {
  const db = await testDB(t, { seed: false });
  for (let round = 0; round < rounds; round += 1) {
    await db.batch(['audit_events', 'memberships', 'users'].map((table) => db.prepare('DELETE FROM ' + table).bind()));
    const claim = () => req(db, '/bootstrap', 'approved', { display_name: 'Admin' }, { BAAI_BOOTSTRAP_ADMIN_SUBJECT: 'approved' });
    const results = await Promise.all([claim(), claim()]);
    assert.ok(results.some((result) => result.status === 200), 'round ' + round);
    assert.ok(results.every((result) => [200, 403, 409].includes(result.status)), JSON.stringify(statuses(results)));
    assert.equal(await count(db, "SELECT COUNT(*) AS n FROM memberships WHERE role='admin' AND active=1"), 1);
    assert.equal(await count(db, "SELECT COUNT(*) AS n FROM audit_events WHERE action='admin_bootstrapped'"), 1);
  }
});

test('two edits of the same proposal version save only one', async (t) => {
  const db = await testDB(t);
  const body = { type: 'skill', title: 'Race', problem: 'p', team_use: 'u' };
  const { data } = await req(db, '/proposals', 'demo-member', body);
  for (let round = 0; round < rounds; round += 1) {
    const { updated_at: version } = (await req(db, '/proposals/' + data.id, 'demo-member')).data;
    const edit = (title) => req(db, '/proposals/' + data.id, 'demo-member', { ...body, title, version });
    assert.deepEqual(statuses(await Promise.all([edit('A' + round), edit('B' + round)])), [200, 409], 'round ' + round);
  }
});

test('two admins demoting each other leave at least one active admin', async (t) => {
  const db = await testDB(t);
  await db.prepare("UPDATE memberships SET role='admin' WHERE team_id=? AND user_id='demo-lead'").bind(BAAI).run();
  const demote = (actor, target) => req(db, '/settings/members', actor,
    { member_id: target, identity_subject: target, display_name: target, role: 'member', active: true });
  for (let round = 0; round < rounds; round += 1) {
    await db.prepare("UPDATE memberships SET role='admin' WHERE team_id=? AND user_id IN ('demo-lead','demo-admin')").bind(BAAI).run();
    const results = await Promise.all([demote('demo-lead', 'demo-admin'), demote('demo-admin', 'demo-lead')]);
    assert.ok(await count(db, "SELECT COUNT(*) AS n FROM memberships WHERE team_id=? AND role='admin' AND active=1", BAAI) >= 1,
      `round ${round}: ${JSON.stringify(statuses(results))}`);
  }
});

test('the app keeps working after the server drops its idle connections', async (t) => {
  const db = await testDB(t);
  assert.equal((await req(db, '/state', 'demo-member')).status, 200);
  await db.prepare(`SELECT pg_terminate_backend(pid) AS done FROM pg_stat_activity
    WHERE datname=current_database() AND pid<>pg_backend_pid()`).bind().all();
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal((await req(db, '/state', 'demo-member')).status, 200);
});

test('a connection lost in the middle of a write is an error, not a crash', async (t) => {
  const db = await testDB(t);
  await assert.rejects(db.transaction(async (tx) => {
    const { n } = await tx.prepare('SELECT pg_backend_pid() AS n').bind().first();
    await db.prepare('SELECT pg_terminate_backend(?::integer) AS done').bind(n).first();
    await new Promise((resolve) => setTimeout(resolve, 200));
    await tx.prepare('SELECT 1 AS n').bind().first();
  }));
  assert.equal((await req(db, '/state', 'demo-member')).status, 200);
});

test('two migration runs at the same time both succeed and apply each file once', async (t) => {
  const db = await testDB(t, { seed: false, migrated: false });
  const applied = await Promise.all([migrate(db), migrate(db)]);
  assert.deepEqual(applied.flat(), ['001_schema.sql', '002_preferences_files_portfolio.sql', '003_help_and_scores.sql', '004_collaboration.sql', '005_admin_center.sql', '006_trash.sql', '007_logs.sql']);
});

// Both transactions insert before either commits, so the overlap trigger cannot see the other row.
test('overlapping periods cannot both commit even when neither sees the other', async (t) => {
  const db = await testDB(t);
  let arrived = 0;
  let release;
  const bothInserted = new Promise((resolve) => { release = resolve; });
  const add = (id, from, to) => db.transaction(async (tx) => {
    await tx.prepare('INSERT INTO reporting_periods(id,team_id,site_id,starts_on,ends_on,due_at) VALUES (?,?,?,?,?,?)')
      .bind(id, BAAI, 'atlas', date(from), date(to), date(to)).run();
    if (++arrived === 2) release();
    await bothInserted;
  });
  const results = await Promise.allSettled([add('race-a', 0, 6), add('race-b', 3, 9)]);
  assert.deepEqual(results.map((result) => result.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(results.find((result) => result.status === 'rejected').reason.constraint, 'reporting_period_overlap');
  assert.equal(await count(db, "SELECT COUNT(*) AS n FROM reporting_periods WHERE id LIKE 'race-%'"), 1);
});

// Serializable transactions can abort unrelated writes; ordinary busy use must not surface that.
test('many unrelated writes and reads at the same time all succeed', async (t) => {
  const db = await testDB(t);
  await seedKnowledge(db);
  const post = '/knowledge/demo-insight-report-handover';
  const users = ['demo-member', 'demo-lead', 'demo-admin', 'demo-colleague'];
  const work = Array.from({ length: 15 }, (_, round) => users.flatMap((user) => [
    req(db, post + '/comments', user, { body: `${user} ${round}` }),
    req(db, post + '/like', user, { enabled: round % 2 === 0 }),
    req(db, '/community', user, { category: 'idea', title: `${user} ${round}`, body: 'text' }),
    req(db, '/learning', user, { title: `Course ${round}`, issuer: 'Test', completed_on: '2026-01-01' }),
    req(db, '/state', user),
  ])).flat();
  const results = await Promise.all(work);
  const failed = results.filter((result) => result.status !== 200).map((result) => result.status);
  assert.deepEqual(failed, [], `${failed.length} of ${results.length} requests failed`);
});
