import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

async function open(t, width) {
  const server = await createDemoServer(':memory:');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(5000);
  const requested = [];
  page.on('request', (request) => {
    const match = request.url().match(/\/backgrounds\/([a-z-]+)\.webp\?v=[0-9a-f]{12}$/);
    if (match) requested.push(match[1]);
  });
  const url = `http://127.0.0.1:${server.address().port}`;
  const visit = async (path, title) => {
    await page.goto(url + path);
    await page.getByRole('heading', { level: 1, name: title }).waitFor();
    await page.waitForLoadState('networkidle');
  };
  return { page, requested, visit };
}

const pages = [['aar', 'AAR'], ['ctc', 'อัปเดตไซต์ CTC'], ['ndp', 'ข้อเสนอ NDP']];

for (const width of [768, 1440]) {
  test(`work pages show a compact scene at ${width}px`, async (t) => {
    const { page, requested, visit } = await open(t, width);
    for (const [name, title] of pages) {
      await visit('/#' + name, title);
      const heading = page.locator('header.heading');
      assert.match(await heading.evaluate((element) => getComputedStyle(element).backgroundImage), new RegExp(name + '-desktop'));
      assert.ok((await heading.boundingBox()).height <= 220, `${name} heading is too tall`);
      assert.equal(await page.locator('.heading-art').isVisible(), false);
      assert.ok(requested.includes(name + '-desktop'));
    }
    await visit('/#aar', 'AAR');
    assert.ok((await page.getByRole('searchbox').boundingBox()).y < 480, 'search moved too far down');
    await visit('/#knowledge', 'คลังความรู้');
    assert.equal(await page.locator('header.heading').evaluate((element) => getComputedStyle(element).backgroundImage), 'none');
  });
}

test('mobile work pages keep the compact heading and download no scene', async (t) => {
  const { page, requested, visit } = await open(t, 390);
  for (const [name, title] of pages) {
    await visit('/#' + name, title);
    // The AAR heading never had a mascot tile.
    assert.equal(await page.locator('.heading-art').isVisible(), name !== 'aar');
  }
  assert.deepEqual(requested, []);
});

for (const [width, name] of [[390, 'login-mobile'], [1440, 'login-desktop']]) {
  test(`sign-in page loads only ${name}`, async (t) => {
    const { page, requested, visit } = await open(t, width);
    await visit('/login', /ยินดีต้อนรับ/);
    assert.match(await page.locator('.sign-in-art').evaluate((element) => getComputedStyle(element).backgroundImage), new RegExp(name));
    assert.deepEqual(requested, [name]);
  });
}
