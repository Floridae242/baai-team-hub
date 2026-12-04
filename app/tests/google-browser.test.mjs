import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

const client = 'test-client.apps.googleusercontent.com';
// One key for the whole file: the server remembers Google's keys between sign-ins.
const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
const jwk = { ...await exportJWK(publicKey), kid: 'browser-key', alg: 'RS256', use: 'sig' };

// Google itself is never contacted: the browser cannot resolve it and the token exchange is faked.
test('local Google mode signs in, keeps the session cookie and signs out in Chrome', async (t) => {
  let idToken;
  const fetchOriginal = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchOriginal; });
  globalThis.fetch = async (input) => String(input.url || input).endsWith('/token')
    ? Response.json({ id_token: idToken }) : Response.json({ keys: [jwk] });

  const server = await createDemoServer(':memory:', { google: {
    GOOGLE_CLIENT_ID: client, GOOGLE_CLIENT_SECRET: 'test-only-credential', BAAI_LOCAL_ADMIN_EMAIL: 'Owner@Gmail.com',
  } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({
    executablePath, args: ['--host-resolver-rules=MAP accounts.google.com ~NOTFOUND'],
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const url = 'http://localhost:' + server.address().port;

  await page.goto(url + '/#knowledge');
  const button = page.getByRole('link', { name: 'เข้าสู่ระบบด้วย Google' });
  await button.waitFor();
  assert.equal(await page.locator('#demo-role').count(), 0);
  const redirected = page.waitForRequest((request) => request.url().startsWith('https://accounts.google.com/'));
  await button.click();
  const authorize = new URL((await redirected).url());
  assert.equal(authorize.searchParams.get('redirect_uri'), url + '/auth/callback');
  idToken = await new SignJWT({
    iss: 'https://accounts.google.com', aud: client, sub: '1', email: 'owner@gmail.com', email_verified: true,
    nonce: authorize.searchParams.get('nonce'),
  }).setProtectedHeader({ alg: 'RS256', kid: 'browser-key' }).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  await page.waitForLoadState('load').catch(() => {});
  await page.goto(url + '/auth/callback?code=abc&state=' + authorize.searchParams.get('state'));
  await page.getByRole('heading', { level: 1, name: 'คลังความรู้' }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Admin Center' }).count(), 1);

  await page.getByRole('link', { name: 'Admin Center' }).click();
  await page.getByRole('link', { name: 'ตั้งค่าทีม', exact: true }).click();
  await page.getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/อีเมล Google/).fill('Teammate@Gmail.com');
  await dialog.getByLabel(/ชื่อสมาชิก/).fill('เพื่อนร่วมทีม');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await page.getByText('google:teammate@gmail.com').waitFor();

  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await page.getByText('ออกจาก BAAI Team Hub แล้ว').waitFor();
  await page.goto(url + '/#knowledge');
  await button.waitFor();
});

test('a fresh local system: the configured address is the admin, everyone else joins as a member, nothing made up', async (t) => {
  const fetchOriginal = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchOriginal; });
  let idToken;
  globalThis.fetch = async (input) => String(input.url || input).endsWith('/token')
    ? Response.json({ id_token: idToken }) : Response.json({ keys: [jwk] });

  const server = await createDemoServer(':memory:', { fresh: true, google: {
    GOOGLE_CLIENT_ID: client, GOOGLE_CLIENT_SECRET: 'test-only-credential',
    BAAI_LOCAL_ADMIN_EMAIL: 'First.Admin@Gmail.com', BAAI_LOCAL_ADMIN_NAME: 'ผู้ดูแลคนแรก',
  } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({ executablePath, args: ['--host-resolver-rules=MAP accounts.google.com ~NOTFOUND'] });
  t.after(() => browser.close());
  const url = 'http://localhost:' + server.address().port;
  // Each person has their own browser, as they would.
  const signIn = async (email) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(url + '/');
    const redirected = page.waitForRequest((request) => request.url().startsWith('https://accounts.google.com/'));
    await page.getByRole('link', { name: 'เข้าสู่ระบบด้วย Google' }).click();
    const authorize = new URL((await redirected).url());
    idToken = await new SignJWT({
      iss: 'https://accounts.google.com', aud: client, sub: email, email, email_verified: true,
      nonce: authorize.searchParams.get('nonce'),
    }).setProtectedHeader({ alg: 'RS256', kid: 'browser-key' }).setIssuedAt().setExpirationTime('5m').sign(privateKey);
    await page.waitForLoadState('load').catch(() => {});
    await page.goto(url + '/auth/callback?code=abc&state=' + authorize.searchParams.get('state'));
    await page.getByRole('heading', { name: 'ภาพรวมทีม', exact: true }).waitFor();
    const read = (path) => page.evaluate(async (target) => (await fetch(target)).json(), path);
    return { page, read };
  };

  const admin = await signIn('first.admin@gmail.com');
  const state = await admin.read('/api/state');
  assert.deepEqual([state.user.role, state.user.display_name, state.demo], ['admin', 'ผู้ดูแลคนแรก', false]);
  assert.deepEqual([state.members.length, state.sites.length, state.periods.length, state.proposals.length, state.demands.length, state.recent_topics.length], [1, 0, 0, 0, 0, 0]);
  assert.equal(JSON.stringify(await admin.read('/api/knowledge')).includes('Power BI และ DAX'), false);
  assert.equal(await admin.page.getByRole('link', { name: 'Admin Center' }).count(), 1);
  assert.doesNotMatch(await admin.page.locator('body').textContent(), /ข้อมูลทดลอง|มินตรา|ภัทร นที|นที วัฒน์/);

  const member = await signIn('someone.new@gmail.com');
  const joined = await member.read('/api/state');
  assert.deepEqual([joined.user.role, joined.user.display_name, joined.members.length], ['member', 'someone.new', 2]);
  assert.equal(await member.page.getByRole('link', { name: 'Admin Center' }).count(), 0);

  // Closing a membership still keeps that account out; signing in again does not bring it back.
  const status = await admin.page.evaluate(async (id) => {
    const response = await fetch('/api/settings/members', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ member_id: id, identity_subject: 'google:someone.new@gmail.com', display_name: 'someone.new', role: 'member', active: false }) });
    await response.text();
    return response.status;
  }, joined.user.id);
  assert.equal(status, 200);
  await member.page.reload();
  await member.page.getByText('สิทธิ์เข้าใช้ทีม BAAI ของคุณถูกปิดแล้ว').waitFor();
});
