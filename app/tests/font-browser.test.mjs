import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

test('text, controls and dialogs share the system Thai font stack', async (t) => {
  const server = await createDemoServer(':memory:');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);

  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.locator('.hero-task strong').first().waitFor();
  assert.equal(await page.evaluate(() => [...document.fonts].length), 0, 'no web font is declared');
  const families = () => page.evaluate(() => [...document.querySelectorAll('body, h1, button, input, select, textarea, a, .hero-task strong')]
    .map((element) => getComputedStyle(element).fontFamily).filter((family) => !family.startsWith('"IBM Plex Sans Thai"')));
  assert.deepEqual(await families(), []);
  await page.getByRole('main').getByRole('button', { name: 'แชร์ความรู้' }).first().click();
  await page.getByRole('dialog').waitFor();
  assert.deepEqual(await families(), []);
});
