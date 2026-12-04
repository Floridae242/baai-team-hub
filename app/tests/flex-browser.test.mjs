// Portfolio evidence and decorating, saved views and calendar editing, driven in Chrome.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open, post, heading, changeRole, noPageScroll, day } from './support/app.mjs';

const pdf = { name: 'สไลด์สรุป.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% sample\n') };
const png = { name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+3MpmUQAAAABJRU5ErkJggg==', 'base64') };
const showcase = (page) => page.locator('#portfolio .showcase');

async function addCard(page, title) {
  await page.getByRole('button', { name: '+ เพิ่มผลงาน' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ชื่อผลงาน').fill(title);
  await dialog.getByLabel('บทบาทของฉัน').fill('ออกแบบชุดทดลองและสรุปผล');
  return dialog;
}
const saveDialog = async (page) => {
  await page.getByRole('dialog').getByRole('button', { name: 'บันทึก', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
};

test('one failed upload is retried alone, and the card keeps file, link and Hub item after reload', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#learning', 'การแชร์และการเรียนรู้');
  const dialog = await addCard(page, 'ทดลอง OCR กับเอกสารจัดซื้อ');
  const sent = [];
  let failing = true;
  await page.route('**/api/files', async (route) => {
    const name = decodeURIComponent(route.request().headers()['x-file-name']);
    sent.push(name);
    if (name === 'cover.png' && failing) {
      failing = false;
      return route.abort();
    }
    return route.continue();
  });
  await dialog.locator('[data-evidence-files]').setInputFiles([pdf, png]);
  const rows = dialog.locator('.evidence-row');
  await rows.filter({ hasText: 'อัปโหลดไม่สำเร็จ' }).waitFor();
  await rows.filter({ hasText: 'พร้อมบันทึก' }).waitFor();
  await dialog.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await dialog.getByText('มีไฟล์ที่ยังอัปโหลดไม่เสร็จหรือไม่สำเร็จ').waitFor();
  await dialog.getByRole('button', { name: 'ลองใหม่' }).click();
  await rows.filter({ hasText: 'พร้อมบันทึก' }).nth(1).waitFor();
  assert.deepEqual(sent, ['สไลด์สรุป.pdf', 'cover.png', 'cover.png']);
  await dialog.getByLabel('ลิงก์ SharePoint หรือแหล่งอ้างอิง').fill('https://example.sharepoint.com/doc');
  await dialog.getByRole('button', { name: 'เพิ่มลิงก์' }).click();
  await dialog.getByRole('button', { name: 'ค้นใน Hub' }).click();
  await dialog.getByRole('button', { name: 'แนบ' }).first().click();
  await dialog.getByLabel('ภาพปกการ์ด (จากรูปที่แนบ)').selectOption({ label: 'cover.png' });
  await saveDialog(page);
  await page.reload();
  await showcase(page).getByText('หลักฐาน 4 รายการ').click();
  assert.equal(await showcase(page).locator('.evidence-list li').count(), 4);
  assert.equal(await showcase(page).locator('.pf-card-cover').count(), 1);
  const file = await page.evaluate(async (href) => {
    const response = await fetch(href);
    return [response.status, response.headers.get('content-type')];
  }, await showcase(page).getByRole('link', { name: 'สไลด์สรุป.pdf' }).getAttribute('href'));
  assert.deepEqual(file, [200, 'application/pdf']);
});

test('decorating from a phone: feature, reorder, theme, cancel, save and reset', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#learning', 'การแชร์และการเรียนรู้');
  for (const title of ['ผลงานแรก', 'ผลงานที่สอง']) {
    await addCard(page, title);
    await saveDialog(page);
    await showcase(page).getByRole('heading', { name: title }).waitFor();
  }
  const edit = async () => {
    await page.getByRole('link', { name: 'แต่งพอร์ต' }).click();
    await page.getByRole('button', { name: 'บันทึกการจัดวาง' }).waitFor();
  };
  await edit();
  await page.getByLabel('สีเน้น').selectOption('mint');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'ยกเลิก', exact: true }).click();
  await page.locator('.showcase.accent-violet').waitFor();
  await edit();
  await page.getByLabel('สีเน้น').selectOption('mint');
  await page.getByLabel('ฉาก', { exact: true }).selectOption('ndp');
  await page.getByRole('combobox', { name: 'ผลงานเด่น' }).selectOption({ label: 'ผลงานที่สอง' });
  await page.getByRole('button', { name: 'เลื่อน ผลงานที่สอง ขึ้น' }).click();
  assert.equal(await page.locator('#pf-preview img').evaluateAll((all) => all.every((img) => img.complete && img.naturalWidth > 0)), true,
    'every picture in the showcase loads');
  await page.getByLabel('เรื่องที่ถามฉันได้').fill('การทำ OCR');
  await page.locator('#pf-preview').getByText('การทำ OCR').waitFor();
  assert.equal(await page.locator('#pf-preview .pf-featured h3').textContent(), 'ผลงานที่สอง');
  await page.getByRole('button', { name: 'บันทึกการจัดวาง' }).click();
  await page.locator('#portfolio .showcase.accent-mint .pf-featured').waitFor();
  await noPageScroll(page);
  const order = await showcase(page).locator('section.pf-section > h3').allTextContents();
  assert.deepEqual(order.slice(0, 2), ['ผลงานเด่น', 'คอลเลกชันผลงาน']);
  await edit();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'คืนค่าการตกแต่งเริ่มต้น' }).click();
  await page.locator('#portfolio .showcase.accent-violet').waitFor();
  assert.equal(await showcase(page).locator('.pf-card').count(), 2);
  await changeRole(page, 'lead');
  await go('#learning?member=demo-member');
  await showcase(page).getByRole('heading', { name: 'ผลงานแรก' }).waitFor();
  assert.equal(await page.getByRole('button', { name: '+ เพิ่มผลงาน' }).count(), 0);
});

test('calendar jumps months, saves a view, and Back returns to it', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#calendar', 'ปฏิทินงาน');
  const later = new Date(Date.parse(day(0).slice(0, 7) + '-15'));
  later.setUTCMonth(later.getUTCMonth() + 3);
  const target = later.toISOString().slice(0, 7);
  await page.getByLabel('ไปที่ปี').selectOption(target.slice(0, 4));
  await page.getByLabel('ไปที่เดือน').selectOption(target.slice(5));
  await page.waitForURL(new RegExp('month=' + target));
  await go('#calendar?mode=month&scope=team&kind=due');
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  await page.getByLabel('ชื่อมุมมอง').fill('กำหนดส่งของทีม');
  await page.getByRole('button', { name: 'บันทึกเฉพาะฉัน' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  await page.getByRole('button', { name: 'ใช้เป็นค่าเริ่มต้นของฉัน' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.reload();
  await go('#overview', 'ภาพรวมทีม');
  await page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('link', { name: 'ปฏิทินงาน' }).click();
  await page.waitForURL(/mode=month&scope=team&kind=due/);
  await go('#overview', 'ภาพรวมทีม');
  await page.goBack();
  await page.waitForURL(/kind=due/);
  await page.getByRole('link', { name: 'ล้างตัวกรอง' }).click();
  await page.waitForURL(/#calendar$/);
  // A shared link wins over the saved default.
  await go('#calendar?mode=agenda');
  assert.match(page.url(), /#calendar\?mode=agenda$/);
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  await page.getByRole('button', { name: 'คืนค่าเริ่มต้น' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
});

test('moving a follow-up date from the calendar saves it and stays on the calendar', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  const period = await page.evaluate(async () => (await (await fetch('/api/state')).json()).periods
    .find((item) => item.can_edit && !item.waived));
  const next = day(2);
  await post(page, '/api/periods/' + period.id + '/update', { work_status: 'ontrack', summary: 'สมมติ', impact: '', next_action: 'โทรติดตาม',
    followup_owner_id: 'demo-member', followup_on: day(1), version: period.updated_at });
  await page.reload();
  await go(`#calendar?mode=agenda&kind=followup&month=${day(1).slice(0, 7)}`, 'ปฏิทินงาน');
  await page.locator(`[data-action="event"][data-id="followup:${period.id}"]`).first().click();
  await page.getByRole('button', { name: 'แก้วันติดตาม' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('[name="followup_on"]').fill(next);
  await saveDialog(page);
  assert.match(page.url(), /#calendar\?/);
  const saved = await page.evaluate(async (id) => (await (await fetch('/api/state')).json()).periods.find((item) => item.id === id), period.id);
  assert.equal(saved.followup_on, next);
  assert.equal(saved.submitted_at !== null, true);
});

test('home blocks can be hidden and reordered with buttons, and reset', async (t) => {
  const { page } = await open(t, 390);
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ข้อเสนอ NDP ล่าสุด').uncheck();
  const row = dialog.locator('li[data-key="waiting"]');
  for (let n = 0; n < 3; n += 1) await row.getByRole('button', { name: 'ขึ้น' }).click();
  await dialog.getByRole('button', { name: 'บันทึกเฉพาะฉัน' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.reload();
  await heading(page, 'ภาพรวมทีม').waitFor();
  assert.equal(await page.locator('.home-block').first().getAttribute('class'), 'home-block home-waiting');
  assert.equal(await page.locator('.home-ndp').count(), 0);
  await noPageScroll(page);
  assert.doesNotMatch(await page.locator('main').innerText(), /undefined|null|NaN/);
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  await dialog.getByRole('button', { name: 'คืนค่าเริ่มต้น' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.overview-grid').waitFor();
});

test('an admin edits a due date from the calendar and stays there', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'admin');
  const period = await page.evaluate(async () => (await (await fetch('/api/state')).json()).periods
    .find((item) => !item.waived && !item.update_id));
  const month = new Date(Date.parse(period.due_at) + 7 * 3600000).toISOString().slice(0, 7);
  await go(`#calendar?mode=agenda&scope=team&kind=due&month=${month}`, 'ปฏิทินงาน');
  await page.locator(`[data-action="event"][data-id="due:${period.id}"]`).first().click();
  await page.getByRole('button', { name: 'แก้วันกำหนดส่ง' }).click();
  await page.getByRole('dialog').locator('[name="due_local"]').fill(day(5) + 'T16:00');
  await saveDialog(page);
  assert.match(page.url(), /#calendar\?/);
  const due = await page.evaluate(async (id) => (await (await fetch('/api/state')).json()).periods.find((item) => item.id === id).due_at, period.id);
  assert.equal(due, new Date(day(5) + 'T16:00:00+07:00').toISOString());
});

test('a shared calendar link opens for another role with its filters and without edit buttons', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  const period = await page.evaluate(async () => (await (await fetch('/api/state')).json()).periods
    .find((item) => item.can_edit && !item.waived));
  await post(page, '/api/periods/' + period.id + '/update', { work_status: 'ontrack', summary: 'สมมติ', next_action: 'โทรติดตาม',
    followup_owner_id: 'demo-member', followup_on: day(1), version: period.updated_at });
  const hash = `#calendar?mode=agenda&scope=team&kind=followup&month=${day(1).slice(0, 7)}`;
  await changeRole(page, 'colleague');
  await go(hash, 'ปฏิทินงาน');
  assert.equal(await page.getByRole('combobox', { name: 'ประเภทงาน' }).inputValue(), 'followup');
  const chips = page.locator('[data-action="event"]');
  assert.equal((await chips.evaluateAll((all) => all.every((node) => node.dataset.id.startsWith('followup:')))), true);
  await page.locator(`[data-action="event"][data-id="followup:${period.id}"]`).first().click();
  await page.getByRole('dialog').getByRole('link', { name: 'เปิดรายการต้นทาง' }).waitFor();
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: /แก้|เลื่อน/ }).count(), 0);
});

test('a lead sets team templates and tags; only untouched new posts take them', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'lead');
  await go('#knowledge', 'คลังความรู้');
  await page.getByRole('button', { name: 'ปรับมุมมอง' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('เทมเพลตโพสต์และแท็กแนะนำของทีม').click();
  await dialog.getByLabel('เทมเพลต Insight').fill('สิ่งที่พบ:');
  await dialog.getByLabel('แท็กแนะนำ (คั่นด้วยจุลภาค)').fill('Power BI, OCR');
  await dialog.getByRole('button', { name: 'บันทึกเป็นค่าเริ่มต้นของทีม' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await changeRole(page, 'member');
  await page.locator('[data-action="knowledge-write"]').first().click();
  await dialog.locator('[name="type"]').selectOption('insight');
  assert.equal(await dialog.locator('[name="body"]').inputValue(), 'สิ่งที่พบ:');
  await dialog.getByText('แท็กที่ทีมแนะนำ: Power BI, OCR').waitFor();
  await dialog.locator('[name="type"]').selectOption('aar');
  assert.equal(await dialog.locator('[name="body"]').inputValue(), '');
  await dialog.locator('[name="body"]').fill('ข้อความของฉัน');
  await dialog.locator('[name="type"]').selectOption('insight');
  assert.equal(await dialog.locator('[name="body"]').inputValue(), 'ข้อความของฉัน');
});
