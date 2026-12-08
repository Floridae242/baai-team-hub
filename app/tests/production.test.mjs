import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { verifyProduction } from '../scripts/verify-production.mjs';

const env = {
  BAAI_PUBLIC_ORIGIN: 'https://hub.pilot-company.test',
  ENTRA_TENANT_ID: 'a0000000-b000-c000-d000-000000000000',
  ENTRA_CLIENT_ID: 'b0000000-b000-c000-d000-000000000000',
};
const issuer = 'https://login.microsoftonline.com/' + env.ENTRA_TENANT_ID;
const authorize = issuer + '/oauth2/v2.0/authorize';
const loginTarget = new URL(authorize);
loginTarget.search = new URLSearchParams({
  client_id: env.ENTRA_CLIENT_ID, redirect_uri: env.BAAI_PUBLIC_ORIGIN + '/auth/callback',
  response_type: 'code', code_challenge_method: 'S256', state: 's'.repeat(43), nonce: 'n'.repeat(43),
  code_challenge: 'c'.repeat(43),
});

function transport({ demo = false, target = loginTarget.href, sap = false, hub = 'https://zgsapsynchub-ffemahc2b4hha5de.southeastasia-01.azurewebsites.net' } = {}) {
  return async (url, options) => {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    const path = new URL(url).pathname;
    if (path.endsWith('/.well-known/openid-configuration')) {
      assert.equal(new URL(url).origin, 'https://login.microsoftonline.com');
      return Response.json({ issuer: issuer + '/v2.0', authorization_endpoint: authorize });
    }
    if (path === '/api/state') {
      assert.equal(new URL(url).origin, env.BAAI_PUBLIC_ORIGIN);
      assert.equal(options.headers['oai-authenticated-user-id'], 'production-verification-no-session');
      return demo ? Response.json({ demo: true }) : Response.json({ sign_in: '/auth/login' }, { status: 401 });
    }
    if (path === '/auth/login') {
      return new Response(null, { status: 303, headers: {
        Location: target, 'Set-Cookie': '__Host-baai-oidc=test; Path=/; Secure; HttpOnly; SameSite=Lax',
      } });
    }
    assert.ok(sap, 'SAP must not be called unless explicitly enabled for an employee');
    assert.equal(url, hub + '/api/v1/employees/ZG-TEST');
    assert.equal(options.headers['x-api-key'], 'local-test-secret');
    return Response.json({ data: { employeeId: 'ZG-TEST', isActive: true } });
  };
}

test('accepts Entra guard, redirect and PKCE on a configured production origin', async () => {
  assert.deepEqual(await verifyProduction(env, transport()), { entraRedirect: true, sapEmployee: false });
});

test('rejects the demo and an unexpected Entra redirect', async () => {
  await assert.rejects(verifyProduction(env, transport({ demo: true })), /ไม่มี Entra session/);
  const bad = new URL(loginTarget);
  bad.searchParams.set('redirect_uri', 'https://other.example.com/auth/callback');
  await assert.rejects(verifyProduction(env, transport({ target: bad.href })), /Redirect URI/);
  await assert.rejects(verifyProduction({ ...env, BAAI_PUBLIC_ORIGIN: 'http://localhost:4173' }, transport()), /HTTPS/);
});

test('checks SAP only when a specific employee and a key are configured', async () => {
  const input = { ...env, ZG_HUB_VERIFY_EMPLOYEE_ID: 'ZG-TEST' };
  await assert.rejects(verifyProduction(input, transport()), /secret store/);
  assert.deepEqual(await verifyProduction({ ...input, ZG_HUB_API_KEY: 'local-test-secret' }, transport({ sap: true })),
    { entraRedirect: true, sapEmployee: true });
});

test('checks SAP at ZG_HUB_ORIGIN when UAT has its own hub, and refuses anything but an https origin', async () => {
  const input = { ...env, ZG_HUB_VERIFY_EMPLOYEE_ID: 'ZG-TEST', ZG_HUB_API_KEY: 'local-test-secret', ZG_HUB_ORIGIN: 'https://sap-uat.example.test' };
  assert.deepEqual(await verifyProduction(input, transport({ sap: true, hub: 'https://sap-uat.example.test' })),
    { entraRedirect: true, sapEmployee: true });
  for (const bad of ['http://sap-uat.example.test', 'https://sap-uat.example.test/api', 'not a url']) {
    await assert.rejects(verifyProduction({ ...input, ZG_HUB_ORIGIN: bad }, transport({ sap: true })), /ZG_HUB_ORIGIN/);
  }
});

test('a UAT has to name its SAP hub, and the app and this check share one default', async () => {
  await assert.rejects(verifyProduction({ ...env, BAAI_ENVIRONMENT: 'UAT' }, transport()), /ZG_HUB_ORIGIN/);
  await verifyProduction({ ...env, BAAI_ENVIRONMENT: 'UAT', ZG_HUB_ORIGIN: 'https://sap-uat.example.test' }, transport());
  const host = (path) => /https:\/\/zgsapsynchub[^'"]+/.exec(readFileSync(new URL(path, import.meta.url), 'utf8'))[0];
  assert.equal(host('../worker/core/hub.ts'), host('../scripts/verify-production.mjs'));
});
