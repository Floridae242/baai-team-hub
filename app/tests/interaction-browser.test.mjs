// Slow, failing and repeated actions: the page answers at once and keeps what the person typed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { day, open } from './support/app.mjs';

// On a phone the main column scrolls; on a wide screen the window does.
const place = (page) => page.evaluate(() => Math.max(document.getElementById('main').scrollTop, window.scrollY));

const gate = () => { let release; const held = new Promise((resolve) => { release = resolve; }); return { held, release }; };
const writeUpdate = async (page) => {
  await page.locator('[data-action="update"]').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/ความคืบหน้า/).fill('ข้อความที่พิมพ์ไว้');
  for (const label of [/ปัญหาหรือผลกระทบ/, /แผนถัดไป/]) {
    const box = dialog.getByLabel(label);
    if (await box.count() && !await box.inputValue()) await box.fill('รายละเอียด');
  }
  const status = dialog.locator('[name="work_status"]');
  if (!await status.inputValue()) await status.selectOption({ index: 1 });
  const owner = dialog.locator('[name="followup_owner_id"]');
  if (await owner.isEnabled() && !await owner.inputValue()) await owner.selectOption({ index: 1 });
  const on = dialog.locator('[name="followup_on"]');
  if (await on.isEnabled() && !await on.inputValue()) await on.fill(day(7));
  return dialog;
};

test('a like and a bookmark show at once, are sent once and go back when the save fails', async (t) => {
  const { page, go } = await open(t, 1440);
  await go('#knowledge');
  await page.locator('#knowledge-content a[href*="id="]').first().click();
  const like = page.locator('[data-action="post-like"]');
  await like.waitFor();
  const before = await like.innerText();
  const wait = gate();
  let sent = 0;
  await page.route('**/api/knowledge/*/like', async (route) => { sent++; await wait.held; await route.continue(); });
  await like.click();
  await page.locator('[data-action="post-like"][aria-pressed="true"]').waitFor();
  assert.notEqual(await like.innerText(), before);
  await like.click();
  wait.release();
  await page.locator('[data-action="post-like"]:not([aria-busy])').waitFor();
  assert.equal(sent, 1);
  await page.route('**/api/knowledge/*/bookmark', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"บันทึกไม่สำเร็จ"}' }));
  const bookmark = page.locator('[data-action="post-bookmark"]');
  const label = await bookmark.innerText();
  await bookmark.click();
  await page.locator('#toast.error').waitFor();
  assert.equal(await bookmark.getAttribute('aria-pressed'), 'false');
  assert.equal(await bookmark.innerText(), label);
});

test('a save that gets no answer, or no network, says so in Thai and keeps what was typed', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#ctc', 'อัปเดตไซต์ CTC');
  const dialog = await writeUpdate(page);
  await page.evaluate(() => { window.baaiRequestTimeout = 400; });
  const never = gate();
  await page.route('**/api/periods/*/update', async (route) => { await never.held; await route.abort().catch(() => {}); });
  await dialog.locator('[type="submit"]').click();
  await dialog.getByRole('button', { name: 'กำลังบันทึก…' }).waitFor();
  await dialog.locator('.formerror').filter({ hasText: 'ยังไม่ได้รับคำตอบจากระบบ' }).waitFor();
  assert.equal(await dialog.getByLabel(/ความคืบหน้า/).inputValue(), 'ข้อความที่พิมพ์ไว้');
  never.release();
  await page.unroute('**/api/periods/*/update');
  await page.route('**/api/periods/*/update', (route) => route.abort('failed'));
  await dialog.locator('[type="submit"]').click();
  await dialog.locator('.formerror').filter({ hasText: 'ข้อความที่กรอกยังอยู่' }).waitFor();
  assert.doesNotMatch(await dialog.locator('.formerror').innerText(), /fetch|abort/i);
  assert.equal(await dialog.getByLabel(/ความคืบหน้า/).inputValue(), 'ข้อความที่พิมพ์ไว้');
});

test('a sent report shows as sent on the round, which is highlighted', async (t) => {
  const { page, go } = await open(t, 1440);
  await go('#ctc?view=mine', 'อัปเดตไซต์ CTC');
  const dialog = await writeUpdate(page);
  await dialog.locator('[type="submit"]').click();
  await dialog.waitFor({ state: 'hidden' });
  const saved = page.locator('[data-record].just-saved').first();
  await saved.waitFor();
  assert.match(await saved.innerText(), /ส่งแล้ว/);
});

test('coming back from a lesson keeps the search words and the place in the list', async (t) => {
  for (const width of [390, 1440]) {
    const { page, go } = await open(t, width, 420);
    await go('#knowledge?q=Power');
    await go('#knowledge');
    const links = page.locator('#knowledge-content a[href*="id="]');
    await links.nth(2).waitFor();
    await links.last().scrollIntoViewIfNeeded();
    const before = await place(page);
    assert.ok(before > 100, 'list is long enough to scroll: ' + before);
    const back = async (leave) => {
      await links.last().click();
      await page.locator('[data-action="post-share"]').waitFor();
      await leave();
      await links.nth(2).waitFor();
      await page.waitForFunction((y) => location.hash === '#knowledge' &&
        Math.abs(Math.max(document.getElementById('main').scrollTop, window.scrollY) - y) < 40, before);
    };
    await back(() => page.goBack());
    await back(() => page.getByRole('link', { name: 'กลับไปยังรายการ' }).first().click());
  }
});

test('switching pages drops the old request, and waiting areas say what is loading', async (t) => {
  const { page, go } = await open(t, 1440);
  const wait = gate();
  await page.route('**/api/notifications', async (route) => { await wait.held; await route.continue().catch(() => {}); });
  const dropped = page.waitForEvent('requestfailed', (request) => request.url().endsWith('/api/notifications'));
  await go('#notifications', 'การแจ้งเตือน');
  await page.locator('#notice-content .loading-block').filter({ hasText: 'กำลังโหลดการแจ้งเตือน…' }).waitFor();
  await go('#calendar');
  await dropped;
  wait.release();
});

test('returning to the tab updates the bell without redrawing the page', async (t) => {
  const { page, go } = await open(t, 1440, 500);
  await go('#calendar');
  await page.evaluate(() => { window.baaiBellInterval = 0; document.querySelector('.content').dataset.kept = 'yes'; });
  await page.route('**/api/notifications', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), unread: 7 } });
  });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('.bell-count').filter({ hasText: '7' }).waitFor();
  assert.equal(await page.locator('.content').getAttribute('data-kept'), 'yes');
  assert.match(await page.locator('.bell').getAttribute('aria-label'), /7/);
});

test('refreshing a list keeps the old rows on screen and says it is updating', async (t) => {
  const { page, go } = await open(t, 1440);
  await go('#community');
  const rows = page.locator('#community-content article');
  await rows.first().waitFor();
  const wait = gate();
  await page.route('**/api/community?*', async (route) => { await wait.held; await route.continue(); });
  await go('#community?q=%E0%B8%81');
  await page.locator('#community-content.is-updating .updating-note').filter({ hasText: 'กำลังอัปเดต…' }).waitFor();
  assert.ok(await rows.count() > 0);
  wait.release();
  await page.locator('#community-content:not(.is-updating)').waitFor();
  assert.equal(await page.locator('.updating-note').count(), 0);
});
