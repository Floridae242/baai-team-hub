// Acceptance criteria from docs/ui-review-2026-12-03.md (P1 and P2).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

const longName = 'สมาชิกสมมติชื่อยาวมากสำหรับทดสอบการแสดงผลบนจอแคบ';
const course = 'Microsoft Certified: Fabric Analytics Engineer Associate';

async function open(t, width, height = 740, role = 'member') {
  const server = await createDemoServer(':memory:');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  const base = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(base);
  await heading(page, 'ภาพรวมทีม').waitFor();
  if (role !== 'member') await changeRole(page, role);
  const go = async (hash, title) => {
    await page.evaluate((next) => { location.hash = next; }, hash);
    if (title) await heading(page, title).waitFor();
  };
  return { page, go, base };
}

const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const changeRole = async (page, role) => {
  await page.getByRole('combobox', { name: 'บัญชีทดลอง' }).selectOption(role);
  await page.locator('#demo-role:enabled').waitFor();
};
const post = (page, path, body) => page.evaluate(async ([url, payload]) => {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (!response.ok) throw new Error(url + ' ' + response.status);
  return response.json();
}, [path, body]);
const box = (locator) => locator.first().evaluate((element) => {
  const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
  return { top, bottom, left, right, width, height };
});
const noSideScroll = async (page, selector) => {
  const sizes = await page.locator(selector).first().evaluate((element) => [element.scrollWidth, element.clientWidth]);
  assert.ok(sizes[0] <= sizes[1], `${selector} is ${sizes[0]}px wide inside ${sizes[1]}px`);
};
const section = (page, title) => page.locator('section.panel', { has: page.getByRole('heading', { name: title, exact: true }) });
const addLongMember = async (page) => {
  await changeRole(page, 'admin');
  await post(page, '/api/settings/members', { identity_subject: 'demo-long-name', display_name: longName, role: 'member', active: true });
};

test('P1 sharing totals are visible at 320px without sideways scrolling', async (t) => {
  const { page, go } = await open(t, 320);
  await addLongMember(page);
  await changeRole(page, 'lead');
  await go('#learning', 'การแชร์และการเรียนรู้');
  const wrap = page.locator('#sharing-results .matrixwrap');
  await wrap.waitFor();
  assert.equal(await wrap.locator('thead th').nth(1).textContent(), 'รวม');
  const frame = await box(wrap);
  for (const cell of await wrap.locator('tbody td:nth-child(2)').all()) {
    assert.ok((await box(cell)).right <= frame.right + 0.5, 'a total is off screen');
  }
  // The name column must stay wide enough that short names are not broken mid-word.
  assert.ok((await box(wrap.locator('tbody th'))).width >= 110, 'the name column is too narrow');
});

test('P1 a long course title uses at least 80% of its card at 320px', async (t) => {
  const { page, go } = await open(t, 320);
  await post(page, '/api/learning', { title: course, issuer: 'Microsoft', completed_on: '2026-01-15' });
  await go('#learning', 'การแชร์และการเรียนรู้');
  const card = page.locator('article', { has: heading(page, course) });
  await card.waitFor();
  const title = await box(card.getByRole('heading'));
  const outer = await box(card);
  assert.ok(title.width / outer.width >= 0.8, `title uses ${Math.round(100 * title.width / outer.width)}%`);
});

test('P1 sharing comes before the team portfolio and empty members share one line', async (t) => {
  const { page, go } = await open(t, 390);
  await addLongMember(page);
  await changeRole(page, 'lead');
  await go('#learning', 'การแชร์และการเรียนรู้');
  await heading(page, 'พอร์ตของทีม').waitFor();
  const titles = await page.locator('.panel h2').allTextContents();
  assert.deepEqual(titles.map((title) => title.trim()), ['พอร์ตของฉัน', 'การแชร์รายคน', 'พอร์ตของทีม']);
  const team = section(page, 'พอร์ตของทีม');
  assert.equal(await team.locator('article').count(), 0);
  assert.equal(await team.getByText('ยังไม่ได้บันทึก').count(), 1);
  assert.match(await team.getByText('ยังไม่ได้บันทึก').textContent(), new RegExp(longName));
});

// The report sets this criterion at 390x740.
test('P1 the first CTC round and NDP proposal are within one scroll at 390px', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#ctc?view=mine', 'อัปเดตไซต์ CTC');
  const round = await box(section(page, 'รอบรายงานและประวัติ').getByRole('button', { name: 'เขียนอัปเดต' }));
  assert.ok(round.top < 900, `first round button at y=${Math.round(round.top)}`);
  await go('#ndp', 'ข้อเสนอ NDP');
  const proposal = await box(section(page, 'ข้อเสนอทั้งหมด').locator('article'));
  assert.ok(proposal.top < 900, `first proposal at y=${Math.round(proposal.top)}`);
  await heading(page, 'สิ่งที่ค้นคว้าและทดลองใน NDP').waitFor();
});

for (const width of [320, 390]) {
  test(`P1 pending work is summarised right under search at ${width}px`, async (t) => {
    const { page } = await open(t, width);
    // The first-visit card sits above search until it is answered; this is the returning visitor.
    await page.getByRole('button', { name: 'ไว้ทำทีหลัง' }).click();
    await page.locator('.welcome-card').waitFor({ state: 'detached' });
    const search = await box(page.locator('.knowledge-welcome input[type="search"]'));
    const strip = page.locator('.pending-strip');
    assert.ok(search.top < 400, `search at y=${Math.round(search.top)}`);
    const summary = await box(strip);
    assert.ok(summary.top < 700, `pending summary at y=${Math.round(summary.top)}`);
    assert.match(await strip.textContent(), /\d/);
    await strip.getByRole('link').first().click();
    await heading(page, 'อัปเดตไซต์ CTC').waitFor();
  });

  test(`P1 the phone menu is one short row with the rest behind a button at ${width}px`, async (t) => {
    const { page, go } = await open(t, width);
    const nav = page.getByRole('navigation', { name: 'เมนูหลัก' });
    assert.ok((await box(nav)).height <= 72, `menu is ${(await box(nav)).height}px`);
    assert.deepEqual((await nav.getByRole('link').allTextContents()).map((text) => text.trim()),
      ['ภาพรวม', 'คลังความรู้', 'AAR', 'รายการของฉัน']);
    const more = nav.getByRole('button', { name: 'เพิ่มเติม' });
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    await more.click();
    assert.equal(await more.getAttribute('aria-expanded'), 'true');
    for (const name of ['ชุมชน', 'อัปเดตไซต์ CTC', 'ข้อเสนอ NDP', 'ทักษะที่ทีมต้องการ', 'การแชร์และการเรียนรู้']) {
      assert.ok(await nav.getByRole('link', { name }).isVisible(), name);
    }
    await page.keyboard.press('Escape');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.ok(await more.evaluate((element) => element === document.activeElement));

    await more.click();
    await nav.getByRole('link', { name: 'ชุมชน' }).click();
    await heading(page, 'ชุมชน BAAI').waitFor();
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.equal(await more.getAttribute('aria-current'), 'true');
    await more.click();
    await go('#overview', 'ภาพรวมทีม');
    assert.equal(await more.getAttribute('aria-expanded'), 'false');
    assert.equal(await more.getAttribute('aria-current'), null);
  });
}

test('P1 the desktop menu still lists every page without a button', async (t) => {
  const { page } = await open(t, 1440, 900);
  const nav = page.getByRole('navigation', { name: 'เมนูหลัก' });
  assert.equal(await nav.getByRole('link').count(), 15);
  assert.equal(await nav.getByRole('button').count(), 0);
});

test('P2 every notice can be closed and sits above the menu', async (t) => {
  const { page, go } = await open(t, 320);
  await go('#learning', 'การแชร์และการเรียนรู้');
  await page.getByRole('button', { name: 'เพิ่มการเรียนรู้' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ชื่อหลักสูตรหรือใบรับรอง').fill('หลักสูตรสมมติ');
  await dialog.getByLabel('ผู้ออกหรือแหล่งเรียน').fill('Microsoft Learn');
  await dialog.getByLabel('วันที่เรียนจบ').fill('2026-01-15');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  const close = page.getByRole('button', { name: 'ปิดข้อความแจ้งเตือน' });
  await close.waitFor();
  assert.ok((await box(page.locator('#toast'))).bottom <= (await box(page.locator('.nav'))).top);
  await close.click();
  await close.waitFor({ state: 'detached' });
  assert.equal(await page.locator('#toast.show').count(), 0);
});

test('P2 the AAR source link is fully visible above the menu at 320x740', async (t) => {
  const { page, go } = await open(t, 320);
  await go('#aar?id=demo-aar-power-bi');
  const source = page.getByRole('link', { name: /เปิดเอกสารต้นฉบับ/ });
  await source.waitFor();
  assert.ok((await box(source)).bottom <= (await box(page.locator('.nav'))).top);
});

test('P2 choosing a month or a helpful answer keeps keyboard focus', async (t) => {
  const { page, go } = await open(t, 1440, 900, 'lead');
  await go('#learning', 'การแชร์และการเรียนรู้');
  const month = page.getByLabel('เดือน (เวลาไทย)');
  const second = await month.locator('option').nth(1).getAttribute('value');
  await month.focus();
  await month.selectOption(second);
  await page.waitForFunction(() => location.hash.includes('month='));
  await page.locator('#sharing-results table').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'select-month');

  await changeRole(page, 'member');
  const topic = await post(page, '/api/community', { category: 'question', title: 'คำถามสมมติ', body: 'รายละเอียด' });
  await changeRole(page, 'colleague');
  await post(page, `/api/community/${topic.id}/reply`, { body: 'คำตอบสมมติ' });
  await changeRole(page, 'member');
  await go(`#community?id=${topic.id}`);
  const choose = page.getByRole('button', { name: 'เลือกเป็นคำตอบที่ช่วยได้' });
  await choose.focus();
  await page.keyboard.press('Enter');
  const undo = page.getByRole('button', { name: 'ยกเลิกการเลือกคำตอบ' });
  await undo.waitFor();
  await page.waitForFunction(() => document.activeElement?.dataset.action === 'topic-solution');
});

test('P2 browser Back asks before discarding a half-written form', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#ndp', 'ข้อเสนอ NDP');
  const add = page.getByRole('button', { name: 'เพิ่มข้อเสนอ', exact: true });
  const dialog = page.getByRole('dialog');
  await add.click();
  await dialog.locator('input[name="title"]').fill('ร่างที่ยังไม่บันทึก');

  const asked = [];
  page.once('dialog', (prompt) => { asked.push(prompt.message()); void prompt.dismiss(); });
  await page.evaluate(() => history.back());
  await page.waitForFunction(() => location.hash === '#ndp');
  await page.waitForTimeout(200);
  assert.equal(asked.length, 1);
  assert.equal(await dialog.locator('input[name="title"]').inputValue(), 'ร่างที่ยังไม่บันทึก');

  page.once('dialog', (prompt) => { asked.push(prompt.message()); void prompt.accept(); });
  await page.evaluate(() => history.back());
  await heading(page, 'ภาพรวมทีม').waitFor();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(asked.length, 2);

  await go('#ndp', 'ข้อเสนอ NDP');
  await add.click();
  await dialog.waitFor();
  await page.evaluate(() => history.back());
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(asked.length, 2, 'an untouched form closes without asking');
});

test('P2 pages a member may not open explain why and offer a way back', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#knowledge?status=archived');
  await page.getByRole('alert').filter({ hasText: 'สิทธิ์' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'ลองอีกครั้ง' }).count(), 0);
  await page.getByRole('link', { name: 'กลับไปคลังความรู้' }).click();
  await heading(page, 'คลังความรู้').waitFor();

  await go('#overview?settings=1', 'ภาพรวมทีม');
  await page.getByRole('status').filter({ hasText: 'เฉพาะผู้ดูแล' }).waitFor();
  assert.equal(await page.evaluate(() => location.hash), '#overview');
});

test('P2 the search hint is short enough for a narrow phone and the NDP button leaves the overview header', async (t) => {
  const { page, go } = await open(t, 320);
  const hint = () => page.locator('input[name="q"][type="search"]').first().getAttribute('placeholder');
  assert.equal(await hint(), 'ค้นบทเรียน');
  await go('#knowledge', 'คลังความรู้');
  await page.locator('.knowledge-filters').waitFor();
  assert.equal(await hint(), 'ค้นบทเรียน');
  await page.setViewportSize({ width: 1440, height: 900 });
  await go('#overview', 'ภาพรวมทีม');
  assert.equal(await hint(), 'ค้น Power BI, DAX หรือบทเรียนจากไซต์');
  assert.equal(await page.locator('.heading').getByRole('button', { name: 'เพิ่มข้อเสนอ NDP' }).count(), 0);
  await section(page, 'ข้อเสนอ NDP ล่าสุด').getByRole('button', { name: 'เพิ่มข้อเสนอ NDP' }).waitFor();
});

test('P2 tables are keyboard-scrollable regions and the skill results fit at 320px', async (t) => {
  const { page, go } = await open(t, 320, 740, 'lead');
  await go('#skills', 'ทักษะที่ทีมต้องการ');
  await section(page, 'รายการทักษะ').getByRole('link', { name: 'เปิดหัวข้อ' }).first().click();
  const results = page.locator('#skill-results .matrixwrap');
  await results.waitFor();
  await noSideScroll(page, '#skill-results .matrixwrap');
  await go('#learning', 'การแชร์และการเรียนรู้');
  const sharing = page.locator('#sharing-results .matrixwrap');
  await sharing.waitFor();
  assert.equal(await sharing.getAttribute('tabindex'), '0');
  assert.equal(await sharing.getAttribute('role'), 'region');
  assert.ok(await sharing.getAttribute('aria-label'));
});
