import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

const client = 'test-client.apps.googleusercontent.com';

// Google itself is never contacted: the browser cannot resolve it and the token exchange is faked.
test('local Google mode signs in, keeps the session cookie and signs out in Chrome', async (t) => {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...await exportJWK(publicKey), kid: 'browser-key', alg: 'RS256', use: 'sig' };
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
