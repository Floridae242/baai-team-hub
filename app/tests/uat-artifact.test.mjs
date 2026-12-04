// The deployable build itself: it must not open any development way in, whatever the environment says.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';

const root = new URL('..', import.meta.url);
// A nested test run must not think it is part of this one.
const { NODE_TEST_CONTEXT, ...outside } = process.env;
const run = (args, env) => execFileSync(process.execPath, args, { cwd: root, env: { ...outside, ...env }, encoding: 'utf8', stdio: 'pipe' });
run(['scripts/build.mjs', '--uat']);
const { default: worker } = await import('../dist-uat/server/index.js');
const origin = 'https://hub.example.test';
const entra = {
  ENTRA_TENANT_ID: 'a0000000-b000-c000-d000-000000000000', ENTRA_CLIENT_ID: 'b0000000-b000-c000-d000-000000000000',
  ENTRA_CLIENT_SECRET: 'test-only', BAAI_SESSION_SECRET: 'A'.repeat(43), BAAI_PUBLIC_ORIGIN: origin,
};
const get = (env, path, headers = {}) => worker.fetch(new Request(origin + path, { headers }), env);
const header = { 'oai-authenticated-user-id': 'demo-admin' };

test('the checker passes the deployable build and fails the development one', () => {
  assert.match(run(['scripts/check-uat-artifact.mjs', 'dist-uat/server/index.js']), /no development sign-in/);
  assert.throws(() => run(['scripts/check-uat-artifact.mjs', 'dist/server/index.js']), /development-only code/);
});

test('a development mode setting does not let anyone in', async (t) => {
  const DB = await testDB(t);
  for (const mode of ['sites', 'google', 'demo']) {
    const response = await get({ DB, ...entra, BAAI_AUTH_MODE: mode }, '/api/state', header);
    assert.equal(response.status, 503, mode);
    assert.equal((await response.json()).user, undefined);
  }
  const local = await get({ DB, ...entra, LOCAL_DEMO: true }, '/api/state', header);
  assert.equal(local.status, 401);
  const body = await local.json();
  assert.deepEqual([body.user, body.demo, body.auth, body.sign_in], [undefined, undefined, 'entra', '/auth/login']);
  assert.equal((await get({ DB, ...entra, LOCAL_DEMO: true }, '/demo-sources/aar-power-bi')).status, 404);
});

test('Entra sign-in, a write and the read back work on the deployable build', () => {
  const output = run(['--test', 'tests/entra.test.mjs'], { BAAI_ARTIFACT: '../dist-uat/server/index.js' });
  assert.match(output, /fail 0/);
  assert.match(output, /pass [1-9]/);
});
