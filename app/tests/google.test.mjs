import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SignJWT, base64url, exportJWK, generateKeyPair } from 'jose';
import { testDB } from './support/db.mjs';
import { seedDemo } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://baai.example.test';
const client = 'test-client.apps.googleusercontent.com';
const cookie = (response, name) => response.headers.getSetCookie().find((value) => value.startsWith(name + '='))?.split(';')[0];

test('Google sign-in admits only verified accounts that an admin added', async (t) => {
  const db = await testDB(t);
  await db.prepare("UPDATE users SET identity_subject='google:member@gmail.com' WHERE id='demo-member'").bind().run();
  const env = {
    DB: db, BAAI_AUTH_MODE: 'google', GOOGLE_CLIENT_ID: client, GOOGLE_CLIENT_SECRET: 'test-only-credential',
    BAAI_PUBLIC_ORIGIN: origin, BAAI_SESSION_SECRET: base64url.encode(crypto.getRandomValues(new Uint8Array(32))),
  };
  const app = (path, init = {}, config = env, base = origin) => worker.fetch(new Request(base + path, init), config);

  const anonymous = await app('/api/state', { headers: { 'oai-authenticated-user-id': 'google:member@gmail.com' } });
  assert.equal(anonymous.status, 401);
  assert.deepEqual(await anonymous.json(),
    { error: 'กรุณาลงชื่อเข้าใช้เพื่อเปิดพื้นที่ทีม', sign_in: '/auth/login', auth: 'google' });
  assert.equal((await app('/auth/login', {}, { ...env, GOOGLE_CLIENT_SECRET: '' })).status, 503);
  assert.equal((await app('/auth/login', {}, { ...env, BAAI_PUBLIC_ORIGIN: 'http://baai.example.test' },
    'http://baai.example.test')).status, 503);

  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const rogue = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'test-google-key', alg: 'RS256', use: 'sig' };
  let idToken;
  const fetchOriginal = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchOriginal; });
  globalThis.fetch = async (input) => {
    const url = String(input.url || input);
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ id_token: idToken });
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [jwk] });
    throw new Error('Unexpected request ' + url);
  };

  const signIn = async (claims = {}, { key = privateKey, config = env } = {}) => {
    const begin = await app('/auth/login?next=' + encodeURIComponent('/#knowledge?saved=1'), {}, config);
    assert.equal(begin.status, 303);
    const authorize = new URL(begin.headers.get('location'));
    assert.equal(authorize.origin + authorize.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(authorize.searchParams.get('redirect_uri'), origin + '/auth/callback');
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
    idToken = await new SignJWT({
      iss: 'https://accounts.google.com', aud: client, sub: '1000', email: 'Member@Gmail.com', email_verified: true,
      nonce: authorize.searchParams.get('nonce'), ...claims,
    }).setProtectedHeader({ alg: 'RS256', kid: 'test-google-key' }).setIssuedAt().setExpirationTime('5m').sign(key);
    const done = await app('/auth/callback?code=abc&state=' + authorize.searchParams.get('state'),
      { headers: { Cookie: cookie(begin, '__Host-baai-oidc') } }, config);
    return { location: done.headers.get('location'), session: cookie(done, '__Host-baai-session') };
  };

  const accepted = await signIn();
  assert.equal(accepted.location, '/#knowledge?saved=1');
  const state = await app('/api/state', { headers: { Cookie: accepted.session } });
  assert.equal(state.status, 200);
  assert.equal((await state.json()).user.id, 'demo-member');

  const rejected = [
    { email_verified: false }, { aud: 'someone-else.apps.googleusercontent.com' }, { nonce: 'another-flow' },
    { iss: 'https://evil.example' }, { azp: 'another-client' }, { email: undefined },
    // Google does not control this address, so it may have changed hands since verification.
    { email: 'member@example.com' },
  ];
  for (const claims of rejected) {
    const result = await signIn(claims);
    assert.match(result.location, /^\/login\?signin=(failed|account)/, JSON.stringify(claims));
    assert.equal(result.session, undefined);
  }
  assert.match((await signIn({}, { key: rogue.privateKey })).location, /signin=failed/);
  const restricted = { ...env, GOOGLE_HOSTED_DOMAIN: 'zygen.example' };
  assert.match((await signIn({}, { config: restricted })).location, /signin=account/);
  assert.equal((await signIn({ email: 'member@zygen.example', hd: 'zygen.example' }, { config: restricted })).location,
    '/#knowledge?saved=1');

  const stranger = await signIn({ email: 'stranger@gmail.com' });
  const denied = await app('/api/state', { headers: { Cookie: stranger.session } });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).identity_subject, 'google:stranger@gmail.com');
  assert.equal((await app('/api/knowledge', { headers: { Cookie: stranger.session } })).status, 403);

  await db.prepare("UPDATE memberships SET active=0 WHERE role='admin'").bind().run();
  const first = await signIn({ email: 'owner@gmail.com' });
  const offered = await app('/api/state', { headers: { Cookie: first.session } },
    { ...env, BAAI_BOOTSTRAP_ADMIN_SUBJECT: 'Google:Owner@Gmail.com' });
  assert.equal((await offered.json()).can_bootstrap, true);
  await db.prepare("UPDATE memberships SET active=1 WHERE role='admin'").bind().run();

  await db.prepare("UPDATE memberships SET active=0 WHERE user_id='demo-member'").bind().run();
  assert.equal((await app('/api/state', { headers: { Cookie: accepted.session } })).status, 403);

  assert.equal((await app('/auth/logout', { method: 'POST', headers: { Cookie: accepted.session } })).status, 403);
  const out = await app('/auth/logout', { method: 'POST', headers: { Cookie: accepted.session, Origin: origin } });
  assert.equal(out.status, 200);
  assert.match(out.headers.getSetCookie().join(';'), /__Host-baai-session=; Max-Age=0/);

  // Added by an admin with mixed case, matched against the lower-cased Google account.
  const added = await worker.fetch(new Request(origin + '/api/settings/members', {
    method: 'POST', headers: { 'oai-authenticated-user-id': 'demo-admin', Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity_subject: 'google:New.Person@Gmail.com', display_name: 'คนใหม่', role: 'member', active: true }),
  }), { DB: env.DB, BAAI_AUTH_MODE: 'sites' });
  assert.equal(added.status, 200);
  const newcomer = await signIn({ email: 'new.person@gmail.com' });
  assert.equal((await app('/api/state', { headers: { Cookie: newcomer.session } })).status, 200);
});
