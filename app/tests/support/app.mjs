// Shared browser-test setup: an in-memory demo server and an installed Chrome.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { createDemoServer } from '../../scripts/dev.mjs';

export const day = (offset) => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
export const heading = (page, name) => page.getByRole('heading', { name, exact: true });

export async function open(t, width, height = 844, options = {}, demo = {}) {
  const server = await createDemoServer(':memory:', demo);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height }, ...options });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await heading(page, 'ภาพรวมทีม').waitFor();
  const go = async (hash, title) => {
    await page.evaluate((next) => { location.hash = next; }, hash);
    if (title) await heading(page, title).waitFor();
  };
  return { page, go };
}

export const changeRole = async (page, role) => {
  await page.getByRole('combobox', { name: 'บัญชีทดลอง' }).selectOption(role);
  await page.locator('#demo-role:enabled').waitFor();
};
export const post = (page, path, body) => page.evaluate(async ([url, payload]) => {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!response.ok) throw new Error(url + ' ' + response.status);
  return response.json();
}, [path, body]);
export const noPageScroll = async (page) => assert.deepEqual(
  await page.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, location.hash]),
  [true, await page.evaluate(() => location.hash)]);
