// The deployable screens themselves, in a real browser: the development server answers the API,
// and the page gets the script and style of the UAT build in place of the development ones.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { heading, open } from './support/app.mjs';

execFileSync(process.execPath, ['scripts/build.mjs', '--uat'], { cwd: new URL('..', import.meta.url), stdio: 'pipe' });
const { default: worker } = await import('../dist-uat/server/index.js');
const asset = async (name) => (await worker.fetch(new Request('https://x.test/assets/' + name), {})).text();
const bundle = { 'team-hub.js': ['text/javascript', await asset('team-hub.js')], 'team-hub.css': ['text/css', await asset('team-hub.css')],
  'team-hub-react.js': ['text/javascript', await asset('team-hub-react.js')] };

const pages = ['#overview', '#knowledge', '#aar', '#my-knowledge', '#community', '#calendar', '#ctc', '#ndp', '#skills', '#learning',
  '#help', '#leaderboard', '#notifications', '#members', '#profile', '#guide', '#report', '#trash'];
const adminViews = ['sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files', 'portfolios', 'schedule'];
const adminOnly = ['members', 'audit', 'system', 'team', 'logs', 'logs&tab=notes', 'logs&tab=history'];
const broken = /is not defined|is not a function|Cannot read propert/;

async function deployable(t, demo) {
  const { page, go } = await open(t, 1440, 900, {}, demo);
  const problems = [];
  page.on('console', (message) => { if (broken.test(message.text())) problems.push(message.text()); });
  t.after(() => assert.deepEqual(problems, []));
  await page.route(/\/assets\/team-hub(-react)?\.(js|css)/, (route) => {
    const [contentType, body] = bundle[new URL(route.request().url()).pathname.split('/').at(-1)];
    return route.fulfill({ contentType, body });
  });
  const loaded = () => page.waitForFunction(() => !document.querySelector('main [role="status"]')?.textContent.startsWith('กำลัง'));
  const visit = async (hash) => {
    await go(hash);
    await page.locator('main h1').first().waitFor();
    await loaded();
    assert.doesNotMatch(await page.locator('body').textContent(), broken, hash);
  };
  const asRole = async (role) => {
    await page.evaluate(async (name) => {
      await (await fetch('/__demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: name }) })).text();
      location.hash = '#overview';
    }, role);
    await page.reload();
    await heading(page, 'ภาพรวมทีม').waitFor();
  };
  return { page, visit, asRole };
}

for (const [name, demo] of [['with records', {}], ['for an empty team', { empty: true }]]) {
  test(`every page of the deployable screens draws for each role ${name}, with no demo switcher`, async (t) => {
    const { page, visit, asRole } = await deployable(t, demo);
    for (const role of ['member', 'lead', 'admin']) {
      await asRole(role);
      // The server here is the demo one, so only the screens themselves can be leaving these out.
      assert.equal(await page.locator('#demo-role').count(), 0, role);
      assert.equal(await page.getByText('ข้อมูลทดลอง · ใช้สำหรับลองระบบ').count(), 0, role);
      for (const hash of pages) {
        await visit(hash);
        // Which screen the deployable build draws the calendar with.
        if (hash === '#calendar') assert.equal(await page.locator('[data-stack="react"] .cal-panel').count(), process.env.BAAI_TEST_LEGACY ? 0 : 1);
      }
      if (role === 'member') continue;
      for (const view of [...adminViews, ...(role === 'admin' ? adminOnly : [])]) await visit('#admin?view=' + view);
      await visit('#admin');
    }
    if (!demo.empty) {
      await visit('#aar?id=demo-aar-power-bi');
      await page.getByRole('link', { name: /เปิดเอกสารต้นฉบับ/ }).first().waitFor();
    }
    await visit('#ctc');
    await page.getByRole('button', { name: 'เพิ่มไซต์' }).first().click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    await visit('#admin?view=members');
    await page.getByRole('button', { name: 'เพิ่มสมาชิก' }).first().click();
    await page.getByRole('dialog').getByLabel('รหัสบัญชีผู้ใช้').waitFor();
    await page.keyboard.press('Escape');
    await visit('#guide');
    await page.locator('#lesson-find summary').click();
    await page.locator('#lesson-find [data-tour="start"]').click();
    await page.locator('#coach').waitFor();
  });
}

test('the deployable build opens a calendar link directly', async (t) => {
  const { page } = await deployable(t, {});
  await page.evaluate(() => { location.hash = '#calendar?scope=team&mode=agenda'; });
  await page.reload();
  await heading(page, 'ปฏิทินงาน').waitFor();
  await page.locator(process.env.BAAI_TEST_LEGACY ? '.cal-panel' : '[data-stack="react"] .cal-panel').waitFor();
});

test('the deployable sign-in and refusal screens offer Microsoft only', async (t) => {
  const { page } = await deployable(t, {});
  const answer = async (status, json) => {
    await page.unroute('**/api/state');
    await page.route('**/api/state', (route) => route.fulfill({ status, json }));
    await page.reload();
  };
  await answer(401, { error: 'กรุณาลงชื่อเข้าใช้เพื่อเปิดพื้นที่ทีม', sign_in: '/auth/login', auth: 'entra' });
  await page.getByRole('link', { name: 'เข้าสู่ระบบด้วย Microsoft' }).waitFor();
  assert.doesNotMatch(await page.locator('body').textContent(), /Google|ทดลอง/);
  await answer(403, { error: 'ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI', access: 'not_member', auth: 'entra', identity_subject: 'entra:t:o' });
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).waitFor();
  await page.getByRole('button', { name: 'ออกจาก BAAI Team Hub' }).waitFor();
  assert.doesNotMatch(await page.locator('body').textContent(), /ทดลอง/);
});
