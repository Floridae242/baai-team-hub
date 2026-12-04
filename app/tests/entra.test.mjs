import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SignJWT, base64url, exportJWK, generateKeyPair } from 'jose';
import { testDB } from './support/db.mjs';
import { BAAI, seedDemo } from '../scripts/seed.mjs';
// The same flow runs against the deployable build: see tests/uat-artifact.test.mjs.
const { default: worker } = await import(process.env.BAAI_ARTIFACT || '../dist/server/index.js');

const origin = 'https://baai.example.test';
const tenant = 'aa000000-1234-4567-8910-111111111111';
const client = 'bb000000-1234-4567-8910-222222222222';
const memberOid = 'cc000000-1234-4567-8910-333333333333';
const authority = 'https://login.microsoftonline.com/' + tenant;
const subject = `entra:${tenant}:${memberOid}`;
const cookie = (response, name) => response.headers.getSetCookie().find((value) => value.startsWith(name + '='))?.split(';')[0];

test('Entra authentication binds redeemed codes to the tenant, flow, account, and signed-in session', async (t) => {
  const db = await testDB(t);
  await db.prepare("UPDATE users SET identity_subject=? WHERE id='demo-member'").bind(subject).run();
  const env = {
    DB: db, ENTRA_TENANT_ID: tenant, ENTRA_CLIENT_ID: client,
    ENTRA_CLIENT_SECRET: 'test-only-credential',
    ZG_HUB_API_KEY: 'fixture-hub-key', ZG_HUB_CM_ENABLED: 'true', BAAI_PUBLIC_ORIGIN: origin, BAAI_SESSION_SECRET: base64url.encode(crypto.getRandomValues(new Uint8Array(32))),
  };
  const app = (path, init = {}, config = env) => worker.fetch(new Request(origin + path, init), config);
  const fakeHeader = { 'oai-authenticated-user-id': subject };
  const loginPage = await app('/login');
  assert.equal(loginPage.status, 200);
  assert.match(loginPage.headers.get('content-type'), /^text\/html/);
  assert.equal((await app('/api/state', { headers: fakeHeader }, { DB: env.DB })).status, 503);
  const anonymous = await app('/api/state', { headers: fakeHeader });
  assert.equal(anonymous.status, 401);
  assert.equal((await anonymous.json()).sign_in, '/auth/login');

  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const rogue = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'test-entra-key', alg: 'RS256', use: 'sig' };
  const fetchOriginal = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchOriginal; });
  let idToken;
  let tokenRequests = 0;
  let challenge;
  let hubRequests = 0;
  let employeeActive = true;
  globalThis.fetch = async (url, options) => {
    if (String(url).endsWith('/api/v1/employees')) {
      assert.equal(options.headers['x-api-key'], env.ZG_HUB_API_KEY);
      hubRequests++;
      return Response.json({ data: [
        { employeeId: 'ZGTEST1', email: 'Member@Example.TEST', isActive: employeeActive, firstName: 'Demo', lastName: 'User', employeeGroupName: 'Pilot Team' },
        { employeeId: 'ZGTEST2', email: 'former@example.test', isActive: false, status: 'R' },
      ] });
    }
    if (String(url).endsWith('/api/v1/cm-stats/ZGTEST1')) return Response.json({ periodFrom: '2026-09-01', periodTo: '2026-11-29',
      data: [{ employeeId: 'ZGTEST1', coach: { sessions: 0, coveragePct: 0, rating: 'low' } }] });
    if (String(url) === authority + '/discovery/v2.0/keys') return Response.json({ keys: [jwk] });
    assert.equal(String(url), authority + '/oauth2/v2.0/token');
    assert.equal(options.method, 'POST');
    assert.equal(options.body.get('redirect_uri'), origin + '/auth/callback');
    assert.equal(options.body.get('client_secret'), env.ENTRA_CLIENT_SECRET);
    const verifier = options.body.get('code_verifier');
    const actual = base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    assert.equal(actual, challenge);
    tokenRequests++;
    return Response.json({ id_token: idToken });
  };

  async function begin(next) {
    const login = await app(next ? '/auth/login?' + new URLSearchParams({ next }) : '/auth/login');
    assert.equal(login.status, 303);
    const url = new URL(login.headers.get('location'));
    assert.equal(url.origin + url.pathname, authority + '/oauth2/v2.0/authorize');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('scope'), 'openid profile email');
    const flow = cookie(login, '__Host-baai-oidc');
    assert.match(login.headers.get('set-cookie'), /Secure; HttpOnly; SameSite=Lax/);
    challenge = url.searchParams.get('code_challenge');
    return { nonce: url.searchParams.get('nonce'), state: url.searchParams.get('state'), flow };
  }

  async function token(flow, overrides = {}) {
    const { iss = authority + '/v2.0', aud = client, key = privateKey, ...claims } = overrides;
    idToken = await new SignJWT({ tid: tenant, oid: memberOid, nonce: flow.nonce, email: 'member@example.test', ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).setIssuedAt().setSubject('test-provider-subject')
      .setExpirationTime('2m').setIssuer(iss).setAudience(aud).sign(key);
  }
  const complete = (flow, codeState = flow.state) => app('/auth/callback?' +
    new URLSearchParams({ code: 'fixture-code', state: codeState }), { headers: { Cookie: flow.flow } });

  const mismatched = await begin();
  assert.match((await complete(mismatched, 'wrong-state')).headers.get('location'), /^\/login\?signin=failed&ref=[0-9a-f-]{36}$/);
  assert.equal(tokenRequests, 0);

  for (const [scenario, claims] of [
    ['different tenant', { tid: 'dd000000-1234-4567-8910-444444444444' }],
    ['invalid audience', { aud: 'different-client' }],
    ['invalid issuer', { iss: 'https://wrong.example.test/v2.0' }],
    ['invalid nonce', { nonce: 'not-the-login-nonce' }],
    ['wrong signature', { key: rogue.privateKey }],
  ]) {
    await t.test(scenario, async () => {
      const flow = await begin();
      await token(flow, claims);
      const callback = await complete(flow);
      assert.match(callback.headers.get('location'), /^\/login\?signin=failed&ref=[0-9a-f-]{36}$/);
      assert.equal(cookie(callback, '__Host-baai-session'), undefined);
    });
  }

  const destination = '/#community?category=question&q=งาน';
  const expectedDestination = '/#community?' + new URLSearchParams({ category: 'question', q: 'งาน' });
  const flow = await begin(destination);
  await token(flow);
  const callback = await complete(flow);
  assert.equal(callback.headers.get('location'), expectedDestination);
  const session = cookie(callback, '__Host-baai-session');
  assert.ok(session);
  const signedIn = await app('/api/state', { headers: { Cookie: session } });
  assert.equal(signedIn.status, 200);
  const signedInData = await signedIn.json();
  assert.equal(signedInData.user.id, 'demo-member');
  assert.equal(signedInData.employee.employeeGroupName, 'Pilot Team');
  assert.equal(signedInData.employee.employeeId, 'ZGTEST1');
  // What a signed-in member writes is there on the next read.
  const written = await app('/api/community', { method: 'POST', headers: { Cookie: session, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'question', title: 'หัวข้อจากบัญชี Entra', body: 'เนื้อหา' }) });
  assert.equal(written.status, 200);
  const { id: topicId } = await written.json();
  const readBack = await (await app('/api/community?id=' + topicId, { headers: { Cookie: session } })).json();
  assert.ok(JSON.stringify(readBack).includes('หัวข้อจากบัญชี Entra'));
  const cm = (await (await app('/api/me/cm-stats', { headers: { Cookie: session } })).json());
  assert.equal(cm.roles.coach.coveragePct, 0);
  assert.equal(cm.roles.mentee.coveragePct, null);
  assert.equal(cm.periodFrom, '2026-09-01');
  const anotherId = await app('/api/me/cm-stats?employeeId=OTHER', { headers: { Cookie: session } });
  assert.equal((await anotherId.json()).roles.coach.coveragePct, 0);
  assert.equal(hubRequests, 1);
  for (const email of ['unknown@example.test', 'former@example.test']) {
    const deniedFlow = await begin();
    await token(deniedFlow, { email });
    const deniedCallback = await complete(deniedFlow);
    assert.match(deniedCallback.headers.get('location'), /^\/login\?signin=employee&ref=[0-9a-f-]{36}$/);
    assert.equal(cookie(deniedCallback, '__Host-baai-session'), '__Host-baai-session=');
  }
  for (const url of ['https://example.test', '//example.test/steal', '/auth/logout', '/#settings', '/#community?value=\u0000']) {
    const unsafeFlow = await begin(url);
    await token(unsafeFlow);
    assert.equal((await complete(unsafeFlow)).headers.get('location'), '/#overview');
  }
  const aarDestination = '/#aar?id=demo-aar-power-bi';
  const aarFlow = await begin(aarDestination);
  await token(aarFlow);
  assert.equal((await complete(aarFlow)).headers.get('location'), aarDestination);
  const rejectedFlow = await begin('/#skills?view=mine');
  await token(rejectedFlow, { nonce: 'another-flow' });
  assert.equal((await complete(rejectedFlow)).headers.get('location').replace(/&ref=[0-9a-f-]{36}$/, ''),
    '/login?' + new URLSearchParams({ signin: 'failed', next: '/#skills?view=mine' }));

  const encrypted = session.split('.');
  encrypted[3] = (encrypted[3][0] === 'A' ? 'B' : 'A') + encrypted[3].slice(1);
  assert.equal((await app('/api/state', { headers: { Cookie: encrypted.join('.') } })).status, 401);

  const nonmemberFlow = await begin();
  await token(nonmemberFlow, { oid: 'ee000000-1234-4567-8910-555555555555' });
  const provisionedOnly = cookie(await complete(nonmemberFlow), '__Host-baai-session');
  const denied = await app('/api/state', { headers: { Cookie: provisionedOnly } });
  assert.equal(denied.status, 403);
  const notMember = await denied.json();
  assert.match(notMember.identity_subject, /^entra:/);
  assert.equal(notMember.access, 'not_member');
  assert.match(notMember.error, /^ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI \(รหัสอ้างอิง [0-9a-f-]{36}\)$/);
  await db.prepare("UPDATE memberships SET active=0 WHERE user_id='demo-member'").bind().run();
  const withdrawn = await (await app('/api/state', { headers: { Cookie: session } })).json();
  assert.equal(withdrawn.access, 'revoked');
  assert.equal(withdrawn.identity_subject !== undefined, true);
  await db.prepare("UPDATE memberships SET active=1 WHERE user_id='demo-member'").bind().run();

  const realNow = Date.now;
  try {
    employeeActive = false;
    Date.now = () => realNow() + 3600001;
    const resigned = await app('/api/state', { headers: { Cookie: session } });
    assert.equal(resigned.status, 403);
    const refusal = await resigned.json();
    assert.match(refusal.error, /^ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR \(รหัสอ้างอิง [0-9a-f-]{36}\)$/);
    assert.equal(refusal.access, 'employee');
    assert.equal(hubRequests, 2);
    employeeActive = true;
    Date.now = () => realNow() + 7200002;
    assert.equal((await app('/api/state', { headers: { Cookie: session } })).status, 200);
  } finally {
    Date.now = realNow;
  }

  // Admin Center permissions follow the team role of the signed-in account.
  const signInAs = async (userId, oid) => {
    await db.prepare('UPDATE users SET identity_subject=? WHERE id=?').bind(`entra:${tenant}:${oid}`, userId).run();
    const roleFlow = await begin();
    await token(roleFlow, { oid });
    return cookie(await complete(roleFlow), '__Host-baai-session');
  };
  const roles = {
    member: session,
    lead: await signInAs('demo-lead', 'cc000000-1234-4567-8910-666666666666'),
    admin: await signInAs('demo-admin', 'cc000000-1234-4567-8910-777777777777'),
  };
  for (const [path, expected] of [
    ['/api/admin/list?section=sites', { member: 403, lead: 200, admin: 200 }],
    ['/api/admin/logs', { member: 403, lead: 403, admin: 200 }],
  ]) {
    for (const [role, status] of Object.entries(expected)) {
      assert.equal((await app(path, { headers: { Cookie: roles[role] } })).status, status, `${role} ${path}`);
    }
  }
  assert.equal((await app('/auth/logout', { method: 'POST', headers: { Cookie: session } })).status, 403);
  const logout = await app('/auth/logout', { method: 'POST', headers: { Cookie: session, Origin: origin } });
  assert.equal(logout.status, 200);
  assert.equal(cookie(logout, '__Host-baai-session'), '__Host-baai-session=');
  await db.prepare("UPDATE memberships SET active=0 WHERE team_id=? AND user_id='demo-member'").bind(BAAI).run();
  assert.equal((await app('/api/state', { headers: { Cookie: session } })).status, 403);
});
