// The Admin logs screen in a real browser: live rows, pause, notes, references and narrow screens.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRole, noPageScroll, open, post } from './support/app.mjs';

const title = 'สถานะระบบและบันทึก';
// A refused upload writes one event each time and returns the reference the user would see.
const refuseUpload = (page, name = 'x.exe') => page.evaluate(async (fileName) => {
  const response = await fetch('/api/files', { method: 'POST', body: 'S3cr3t-file-content', headers: {
    'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(fileName), 'X-Upload-Key': crypto.randomUUID() } });
  return (await response.json()).error;
}, name);
const referenceIn = (message) => /รหัสอ้างอิง ([0-9a-f-]{36})/.exec(message)[1];

async function admin(t, width, height) {
  const app = await open(t, width, height);
  await changeRole(app.page, 'admin');
  await app.page.evaluate(() => { window.baaiLogInterval = 200; });
  return app;
}
const rows = (page) => page.locator('.log-row');

for (const width of [390, 1440]) {
  test(`new events appear live, pause keeps the list, and a reference finds its event at ${width}px`, async (t) => {
    const { page, go } = await admin(t, width);
    const first = await refuseUpload(page, 'S3cr3t-name.exe');
    await go('#admin?view=logs', title);
    await rows(page).first().waitFor();
    const before = await rows(page).count();
    await page.evaluate(() => { window.baaiSamePage = true; });
    await refuseUpload(page);
    await page.waitForFunction((count) => document.querySelectorAll('.log-row').length === count + 1, before);
    assert.equal(await page.evaluate(() => window.baaiSamePage), true);

    await page.getByRole('button', { name: 'หยุดชั่วคราว' }).click();
    await refuseUpload(page);
    await page.waitForTimeout(800);
    assert.equal(await rows(page).count(), before + 1);
    await page.getByText('หยุดชั่วคราว ·').waitFor();
    await page.getByRole('button', { name: 'ติดตามสดต่อ' }).click();
    await page.waitForFunction((count) => document.querySelectorAll('.log-row').length === count + 2, before);
    await noPageScroll(page);
    assert.doesNotMatch(await page.locator('#main').innerText(), /S3cr3t/);

    await go('#admin?view=logs&q=' + referenceIn(first));
    await page.waitForFunction(() => document.querySelectorAll('.log-row').length === 1);
    await rows(page).getByText('อัปโหลดไฟล์ไม่สำเร็จ').waitFor();
    await noPageScroll(page);
  });
}

test('while reading, new events wait behind a count and a note keeps the place, author and time', async (t) => {
  const { page, go } = await admin(t, 390);
  await refuseUpload(page);
  await go('#admin?view=logs', title);
  await rows(page).first().waitFor();
  await rows(page).first().getByRole('button', { name: 'ดูรายละเอียด' }).click();
  await page.getByText('เกิดอะไรขึ้น').waitFor();
  const reading = await rows(page).first().getAttribute('data-event');
  await refuseUpload(page);
  await refuseUpload(page);
  const waiting = page.getByRole('button', { name: 'มี 2 เหตุการณ์ใหม่' });
  await waiting.waitFor();
  assert.equal(await rows(page).first().getAttribute('data-event'), reading);

  await page.getByRole('button', { name: 'เพิ่มบันทึกผู้ดูแล' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('บันทึก').fill('ตรวจแล้ว เป็นการทดสอบ');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.log-detail').getByText('ตรวจแล้ว เป็นการทดสอบ').waitFor();
  await page.locator('.log-detail').getByText(/ผู้ดูแลทดลอง ·/).waitFor();
  assert.equal(await rows(page).first().getAttribute('data-event'), reading);
  await noPageScroll(page);
  await waiting.click();
  await page.waitForFunction((id) => document.querySelector('.log-row').dataset.event !== id, reading);

  await go('#admin?view=logs&tab=notes', title);
  await page.getByRole('button', { name: 'แก้บันทึก' }).click();
  await dialog.getByLabel('บันทึก').fill('แก้ผลการตรวจ');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await page.getByText('ประวัติการแก้ไข 1 ครั้ง').waitFor();
  await noPageScroll(page);
});

test('change history sits beside the logs, and others cannot open the page', async (t) => {
  const { page, go } = await admin(t, 390);
  await post(page, '/api/settings/assignments', { site_id: 'atlas', user_id: 'demo-colleague', assigned: true });
  await go('#admin?view=logs&tab=history', title);
  await page.getByText('เปลี่ยนผู้รับผิดชอบไซต์').first().waitFor();
  await page.getByRole('link', { name: 'เปิดรายการ' }).first().waitFor();
  await noPageScroll(page);
  await changeRole(page, 'lead');
  await go('#admin?view=logs');
  await page.getByText('หน้านี้เปิดได้เฉพาะผู้ดูแล').waitFor();
});

// The demo server has no Microsoft sign-in, so the production form of the page is drawn directly.
test('the sign-in error page shows the reference, and only a well-formed one', async (t) => {
  const { page } = await open(t, 390);
  const draw = (ref) => page.evaluate((value) => {
    history.replaceState(null, '', '/login?' + new URLSearchParams({ signin: 'failed', ref: value }));
    renderLogin({ signIn: '/auth/login', auth: 'entra' });
    return document.querySelector('.sign-in-error').innerText;
  }, ref);
  const reference = '01234567-89ab-cdef-0123-456789abcdef';
  assert.match(await draw(reference), new RegExp('รหัสอ้างอิง ' + reference));
  assert.doesNotMatch(await draw('<b>โทรหาเบอร์นี้</b>'), /รหัสอ้างอิง|โทรหา/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});
