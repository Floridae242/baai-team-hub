import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { createServer, createWriteLimiter, serverConfig } from '../server.mjs';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';

const valid = {
  BAAI_AUTH_MODE: 'entra', BAAI_PUBLIC_ORIGIN: 'https://hub.example.test',
  DATABASE_URL: 'postgres://user@db.example.test/hub',
};

test('the server starts only with a production sign-in mode, a database and a public origin', () => {
  assert.equal(serverConfig(valid).mode, 'entra');
  assert.equal(serverConfig({ ...valid, BAAI_AUTH_MODE: undefined }).mode, 'entra');
  assert.equal(serverConfig({ ...valid, BAAI_PUBLIC_ORIGIN: 'http://localhost:8080' }).origin, 'http://localhost:8080');
  for (const mode of ['sites', 'demo', 'none', 'google']) {
    assert.throws(() => serverConfig({ ...valid, BAAI_AUTH_MODE: mode }), /BAAI_AUTH_MODE/);
  }
  assert.throws(() => serverConfig({ ...valid, DATABASE_URL: '' }), /DATABASE_URL/);
  for (const origin of [undefined, 'http://hub.example.test', 'https://hub.example.test/path', 'not a url']) {
    assert.throws(() => serverConfig({ ...valid, BAAI_PUBLIC_ORIGIN: origin }), /BAAI_PUBLIC_ORIGIN/);
  }
});

test('demo switches never reach the application and database TLS is on unless the database is local', () => {
  const { workerEnv, ssl } = serverConfig({ ...valid, LOCAL_DEMO: 'true', UNRELATED: 'x', GOOGLE_CLIENT_ID: 'id',
    BAAI_SUPPORT_CONTACT: 'support channel' });
  assert.deepEqual(Object.keys(workerEnv).sort(),
    ['BAAI_AUTH_MODE', 'BAAI_FILE_UPLOADS', 'BAAI_PUBLIC_ORIGIN', 'BAAI_SUPPORT_CONTACT']);
  assert.equal(workerEnv.BAAI_FILE_UPLOADS, 'off');
  assert.equal(serverConfig({ ...valid, BAAI_FILE_UPLOADS: 'on' }).workerEnv.BAAI_FILE_UPLOADS, 'on');
  assert.throws(() => serverConfig({ ...valid, BAAI_FILE_UPLOADS: 'yes' }), /BAAI_FILE_UPLOADS/);
  assert.deepEqual(ssl, { rejectUnauthorized: true });
  const local = { ...valid, BAAI_DB_INSECURE_LOCAL: '1' };
  assert.throws(() => serverConfig(local), /BAAI_DB_INSECURE_LOCAL/);
  for (const host of ['localhost', '127.0.0.1', 'host.docker.internal']) {
    assert.equal(serverConfig({ ...local, DATABASE_URL: `postgres://u@${host}/hub` }).ssl, false);
  }
});

test('the database URL cannot switch off TLS or change session settings', () => {
  for (const query of ['ssl=0', 'options=-c%20default_transaction_isolation%3Dread%5C%20committed', 'host=elsewhere.test']) {
    assert.throws(() => serverConfig({ ...valid, DATABASE_URL: `postgres://u@db.example.test/hub?${query}` }), /DATABASE_URL/, query);
  }
  assert.ok(serverConfig({ ...valid, DATABASE_URL: 'postgres://u@db.example.test/hub?sslmode=require' }));
});

// fetch() will not send a chosen Host header, so the request is written with node:http.
function call(port, path, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    http.request({ host: '127.0.0.1', port, path, headers, method }, (response) => {
      let body = '';
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body }));
    }).on('error', reject).end();
  });
}

test('forged identity, Host and paths do not change who the caller is or where the app lives', async (t) => {
  const database = await testDB(t);
  const server = createServer({ ...valid, BAAI_AUTH_MODE: 'entra', ENTRA_TENANT_ID: 'a0000000-b000-c000-d000-000000000000',
    ENTRA_CLIENT_ID: 'b0000000-b000-c000-d000-000000000000', ENTRA_CLIENT_SECRET: 'test-only',
    BAAI_SESSION_SECRET: 'A'.repeat(43) }, { database });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address();
  const forged = { host: 'evil.example', 'oai-authenticated-user-id': 'demo-admin' };

  assert.equal((await call(port, '/api/health', forged)).status, 200);
  assert.equal((await call(port, '/api/state', forged)).status, 401);
  const sneaky = await call(port, '//evil.example/api/state', forged);
  assert.equal(sneaky.status, 404);
  assert.equal(sneaky.headers.location, undefined);
  assert.equal((await call(port, 'http://evil.example/api/state', forged)).status, 400);
  assert.equal((await call(port, '/api/state', {}, 'TRACE')).status, 405);

  const login = await call(port, '/auth/login', forged);
  assert.equal(login.status, 303);
  assert.equal(new URL(login.headers.location).searchParams.get('redirect_uri'), 'https://hub.example.test/auth/callback');
  assert.ok(login.headers['set-cookie'].length >= 1);
});

test('each person has a write limit per minute; reading and other people are unaffected', async (t) => {
  let now = 0;
  const writeLimit = createWriteLimiter(3, () => now);
  const database = await testDB(t);
  const send = async (who, body) => {
    const origin = 'https://hub.example.test';
    const headers = new Headers({ 'oai-authenticated-user-id': who, Origin: origin, 'Content-Type': 'application/json' });
    return worker.fetch(new Request(origin + (body ? '/api/community' : '/api/state'), {
      method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
    }), { DB: database, BAAI_AUTH_MODE: 'sites', writeLimit });
  };
  const topic = { category: 'idea', title: 'topic', body: 'text' };
  for (let i = 0; i < 3; i += 1) assert.equal((await send('demo-member', topic)).status, 200);
  now = 15_000;
  const refused = await send('demo-member', topic);
  assert.equal(refused.status, 429);
  assert.equal(refused.headers.get('Retry-After'), '45');
  assert.match((await refused.json()).error, /บ่อย/);
  assert.equal((await send('demo-member')).status, 200);
  assert.equal((await send('demo-lead', topic)).status, 200);
  now = 60_000;
  assert.equal((await send('demo-member', topic)).status, 200);
});

test('the server applies the configured write limit', async (t) => {
  assert.equal(serverConfig(valid).writesPerMinute, 60);
  for (const bad of ['0', '-1', 'many', '1.5']) {
    assert.throws(() => serverConfig({ ...valid, BAAI_WRITE_LIMIT_PER_MINUTE: bad }), /BAAI_WRITE_LIMIT_PER_MINUTE/, bad);
  }
  let seen;
  const server = createServer({ ...valid, BAAI_WRITE_LIMIT_PER_MINUTE: '2' }, {
    database: {}, application: { fetch: async (request, env) => { seen = env; return new Response('ok'); } },
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await call(server.address().port, '/api/state');
  assert.deepEqual([seen.writeLimit('a'), seen.writeLimit('a')], [0, 0]);
  assert.ok(seen.writeLimit('a') > 0);
});

test('a file passes through the production runner byte for byte with its own headers', async (t) => {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  // The runner removes the demo identity header, so this stand-in signs the request in after it.
  const signedIn = { fetch(request, env) {
    const headers = new Headers(request.headers);
    headers.set('oai-authenticated-user-id', 'demo-member');
    return worker.fetch(new Request(request.url, { method: request.method, headers, body: request.body, duplex: 'half' }),
      { DB: env.DB, BAAI_AUTH_MODE: 'sites' });
  } };
  const server = createServer(valid, { database: db, application: signedIn });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/files`;
  const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(Array.from({ length: 300000 }, (_, i) => i % 256))]);
  const sent = await fetch(base, { method: 'POST', body: bytes, headers: { Origin: valid.BAAI_PUBLIC_ORIGIN,
    'Content-Type': 'application/octet-stream', 'X-File-Name': 'picture.png', 'X-Upload-Key': 'one' } });
  assert.equal(sent.status, 200);
  const received = await fetch(`${base}/${(await sent.json()).id}`);
  assert.equal(received.status, 200);
  assert.deepEqual(Buffer.from(await received.arrayBuffer()), bytes);
  assert.equal(received.headers.get('content-type'), 'image/png');
  assert.equal(received.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'");
  assert.match(received.headers.get('content-disposition'), /^inline; filename\*=UTF-8''picture\.png$/);
});
