// What a deployment relies on: no demo paths, upload switch, member profile privacy, safe logs.
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createServer } from '../server.mjs';
import worker from '../dist/server/index.js';
import { assertNoDemoData } from '../db/migrate.mjs';
import { testDB } from './support/db.mjs';

const origin = 'https://hub.example.test';
const entra = {
  BAAI_AUTH_MODE: 'entra', BAAI_PUBLIC_ORIGIN: origin, DATABASE_URL: 'postgres://user@db.example.test/hub',
  ENTRA_TENANT_ID: 'a0000000-b000-c000-d000-000000000000', ENTRA_CLIENT_ID: 'b0000000-b000-c000-d000-000000000000',
  ENTRA_CLIENT_SECRET: 'test-only', BAAI_SESSION_SECRET: 'A'.repeat(43), BAAI_SUPPORT_CONTACT: 'ช่องทางทดสอบ',
};

const client = (db, extra = {}) => async (who, path, body, headers = {}) => {
  const response = await worker.fetch(new Request(origin + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'oai-authenticated-user-id': who, ...(body ? { Origin: origin, 'Content-Type': 'application/json' } : {}), ...headers },
    body: body && (typeof body === 'string' ? body : JSON.stringify(body)),
  }), { DB: db, BAAI_AUTH_MODE: 'sites', ...extra });
  return { status: response.status, data: await response.json().catch(() => null) };
};

function get(port, path, method = 'GET') {
  return new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path, method }, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    }).on('error', reject).end();
  });
}

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return server.address().port;
}

test('the production runner offers no demo route and no demo state, whatever the environment says', async (t) => {
  const database = await testDB(t);
  const port = await listen(t, createServer({ ...entra, LOCAL_DEMO: 'true' }, { database }));
  assert.equal((await get(port, '/demo-sources/aar-power-bi')).status, 404);
  assert.notEqual((await get(port, '/__demo', 'POST')).status, 200);
  const state = await get(port, '/api/state');
  assert.equal(state.status, 401);
  const body = JSON.parse(state.body);
  assert.equal(body.demo, undefined);
  assert.equal(body.support, 'ช่องทางทดสอบ');
  assert.match(state.headers['x-request-id'], /^[0-9a-f-]{36}$/);
});

test('a server failure is logged with its request id and path, without query, body or cookie', async (t) => {
  const lines = [];
  const error = console.error;
  console.error = (...args) => lines.push(args.join(' '));
  t.after(() => { console.error = error; });
  const failing = { fetch: async () => { throw new TypeError('customer name must not be logged'); } };
  const port = await listen(t, createServer(entra, { database: {}, application: failing }));
  const response = await get(port, '/api/state?q=secret-customer');
  assert.equal(response.status, 500);
  assert.equal(lines.length, 1);
  const line = JSON.parse(lines[0]);
  assert.equal(line.request_id, response.headers['x-request-id']);
  assert.deepEqual([line.path, line.status, line.error, line.method], ['/api/state', 500, 'TypeError', 'GET']);
  assert.doesNotMatch(lines[0], /secret-customer|must not be logged/);
});

test('migration refuses a database that holds demo accounts', async (t) => {
  await assert.rejects(assertNoDemoData(await testDB(t)), /demo data/);
  await assertNoDemoData(await testDB(t, { seed: false }));
  await assertNoDemoData(await testDB(t, { migrated: false }));
});

test('uploads can be switched off and the state says so', async (t) => {
  const db = await testDB(t);
  const off = client(db, { BAAI_FILE_UPLOADS: 'off' });
  const refused = await off('demo-member', '/api/files', 'x', { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'a.txt', 'X-Upload-Key': 'k' });
  assert.equal(refused.status, 403);
  assert.match(refused.data.error, /ยังไม่ได้เปิดใช้การอัปโหลดไฟล์/);
  assert.equal((await off('demo-member', '/api/state')).data.uploads, false);
  assert.equal((await client(db)('demo-member', '/api/state')).data.uploads, true);
});

test('the member profile saves, keeps portfolio choices, and follows the owner\'s audience', async (t) => {
  const db = await testDB(t);
  const as = client(db);
  const first = (await as('demo-member', '/api/profile')).data;
  assert.equal(first.can_edit, true);
  const saved = await as('demo-member', '/api/profile', { intro: 'ดูแลรายงาน', ask_me: 'Power BI', version: first.updated_at });
  assert.equal(saved.status, 200);
  assert.equal((await as('demo-member', '/api/profile')).data.intro, 'ดูแลรายงาน');
  assert.equal((await as('demo-member', '/api/profile', { intro: 'ทับ', version: first.updated_at })).status, 409);
  assert.equal((await as('demo-colleague', '/api/profile?member=demo-member')).data.ask_me, 'Power BI');

  await db.prepare("UPDATE portfolios SET audience='lead', scene='ctc' WHERE user_id='demo-member'").bind().run();
  const hidden = (await as('demo-colleague', '/api/profile?member=demo-member')).data;
  assert.deepEqual([hidden.visible, hidden.intro, hidden.ask_me, hidden.can_edit], [false, null, null, false]);
  assert.equal((await as('demo-lead', '/api/profile?member=demo-member')).data.intro, 'ดูแลรายงาน');
  const version = (await as('demo-member', '/api/profile')).data.updated_at;
  assert.equal((await as('demo-member', '/api/profile', { intro: 'ใหม่', version })).status, 200);
  const kept = await db.prepare("SELECT audience,scene FROM portfolios WHERE user_id='demo-member'").bind().first();
  assert.deepEqual([kept.audience, kept.scene], ['lead', 'ctc']);
  assert.equal((await as('demo-member', '/api/profile?member=nobody')).status, 404);
  assert.equal((await as('demo-member', '/api/profile', { intro: 'x'.repeat(501), version: null })).status, 400);
});

test('lesson progress is kept per person and stripped to known fields', async (t) => {
  const db = await testDB(t);
  const as = client(db);
  const value = { welcomed: true, lesson: 'ctc', step: 2, done: ['find', 'find'], extra: 'no' };
  assert.equal((await as('demo-member', '/api/preferences', { key: 'tour', value })).status, 200);
  assert.deepEqual((await as('demo-member', '/api/state')).data.preferences.mine.tour,
    { welcomed: true, lesson: 'ctc', step: 2, done: ['find'] });
  assert.equal((await as('demo-colleague', '/api/state')).data.preferences.mine.tour, undefined);
  assert.equal((await as('demo-lead', '/api/team-settings', { key: 'tour', value, version: null })).status, 400);
});

test('UI scripts share one scope, so no top-level name is declared twice', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  const files = (await readdir(new URL('../ui/', import.meta.url), { recursive: true })).filter((name) => /\.(js|ts)$/.test(name));
  const declared = async (file) => [...(await readFile(new URL('../ui/' + file, import.meta.url), 'utf8'))
    .matchAll(/^(?:async )?(?:function\*? |const |let |var |class )([A-Za-z0-9_$]+)/gm)].map(([, name]) => name);
  // Each build takes one of the two mode files.
  for (const other of ['modes-uat.js', 'modes-dev.js']) {
    const seen = new Map();
    const duplicates = [];
    for (const file of files.filter((name) => !name.endsWith(other))) {
      for (const name of await declared(file)) {
        if (seen.has(name)) duplicates.push(`${name}: ${seen.get(name)}, ${file}`);
        seen.set(name, file);
      }
    }
    assert.deepEqual(duplicates, []);
  }
  // Every hook the development file offers also exists in the deployable one.
  const [dev, uat] = await Promise.all(['core/modes-dev.js', 'core/modes-uat.js'].map(declared));
  assert.deepEqual(uat.sort(), dev.filter((name) => name !== 'googleMark').sort());
});
