// From a CTC round to a request, the other side's inbox, assigning, and the leaderboard, in Chrome.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open, post, heading, changeRole, noPageScroll, day } from './support/app.mjs';

const dialogOf = (page) => page.getByRole('dialog');
const publishPoc = (page, extra = {}) => post(page, '/api/knowledge', { type: 'poc', title: 'POC อ่านใบแจ้งหนี้ด้วย OCR',
  summary: 'ทดลอง OCR', body: 'รายละเอียด', tags: ['OCR'], status: 'published', ...extra });
const closeNotice = async (page) => {
  const close = page.locator('#toast.show button');
  if (await close.count()) await close.click();
};
const send = async (page, button) => {
  await dialogOf(page).getByRole('button', { name: button, exact: true }).click();
  await dialogOf(page).waitFor({ state: 'hidden' });
  await closeNotice(page);
};

for (const width of [390, 1440]) {
  test(`from a CTC round: find OCR, open the work, ask, and the recipient answers (${width}px)`, async (t) => {
    const { page, go } = await open(t, width, 900);
    await changeRole(page, 'colleague');
    await publishPoc(page);
    await changeRole(page, 'member');
    await go('#ctc?site=atlas&id=atlas-open', 'อัปเดตไซต์ CTC');
    await page.locator('a.btn[href*="from=ctc"]').click();
    await heading(page, 'หาคนช่วย').waitFor();
    await page.getByLabel('ทักษะที่จำเป็น (คั่นด้วยจุลภาค)').fill('OCR, SAP');
    await page.getByRole('button', { name: 'ค้นหาคน' }).click();
    const card = page.locator('[data-person="demo-colleague"]');
    await card.waitFor();
    await card.getByText('ยังไม่พบ SAP').waitFor();
    await card.getByText('ความพร้อม: ยังไม่ระบุความพร้อม').waitFor();
    await page.getByText('ยังไม่มีคนที่ตรงครบทุกทักษะ').waitFor();
    assert.equal(await card.getByRole('link', { name: 'ดูพอร์ต' }).count(), 1);
    assert.equal(await card.getByRole('button', { name: 'มอบหมายงาน' }).count(), 0);
    await noPageScroll(page);
    await card.getByRole('link', { name: 'POC อ่านใบแจ้งหนี้ด้วย OCR' }).click();
    await page.getByRole('heading', { name: 'POC อ่านใบแจ้งหนี้ด้วย OCR' }).first().waitFor();
    await page.goBack();
    await card.getByRole('button', { name: 'ขอคำปรึกษา' }).click();
    const dialog = dialogOf(page);
    await dialog.getByText('จะเห็น:').waitFor();
    assert.match(await dialog.getByLabel('หัวข้อ').inputValue(), /CTC-01/);
    await dialog.getByLabel('ปัญหา').fill('อ่านค่าไม่ครบ <b>x</b>');
    await dialog.getByLabel('วันที่อยากได้คำตอบ').fill(day(3));
    await send(page, 'ส่งคำขอ');

    await changeRole(page, 'colleague');
    await go('#overview', 'ภาพรวมทีม');
    await page.getByRole('link', { name: 'คำขอและงานที่รอคุณ 1' }).click();
    const item = page.locator('.help-item');
    await item.getByRole('link', { name: /CTC-01/ }).waitFor();
    await item.getByRole('button', { name: 'รับเรื่อง' }).click();
    await send(page, 'บันทึก');
    await item.getByText('กำลังช่วย').first().waitFor();
    await item.getByText('อ่านค่าไม่ครบ <b>x</b>').waitFor();
    await noPageScroll(page);
    for (const who of ['colleague', 'member']) {
      await changeRole(page, who);
      await go('#ctc?site=atlas&id=atlas-open', 'อัปเดตไซต์ CTC');
      await page.locator('.source-requests').getByText('กำลังช่วย').waitFor();
      await noPageScroll(page);
    }
    await changeRole(page, 'colleague');
    await go(`#calendar?mode=agenda&kind=help&month=${day(3).slice(0, 7)}`, 'ปฏิทินงาน');
    await page.locator('[data-action="event"][data-id^="help:"]').first().click();
    await dialogOf(page).getByRole('heading', { name: /CTC-01/ }).waitFor();
    await dialogOf(page).getByRole('link', { name: 'เปิดรายการต้นทาง' }).click();
    await page.locator('.help-item').waitFor();
    await changeRole(page, 'lead');
    await go(`#calendar?mode=agenda&kind=help&scope=team&month=${day(3).slice(0, 7)}`, 'ปฏิทินงาน');
    assert.equal(await page.locator('[data-action="event"][data-id^="help:"]').count(), 0);
  });
}

test('the lead opens a portfolio from the finder and assigns; both sides see the same status', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'colleague');
  await publishPoc(page);
  await changeRole(page, 'lead');
  await go('#help?must=OCR', 'หาคนช่วย');
  const card = page.locator('[data-person="demo-colleague"]');
  await card.getByRole('link', { name: 'ดูพอร์ต' }).click();
  await page.locator('#portfolio .showcase').waitFor();
  await page.goBack();
  await card.getByRole('button', { name: 'มอบหมายงาน' }).click();
  await dialogOf(page).getByLabel('หัวข้อ').fill('สรุปผล OCR');
  await dialogOf(page).getByLabel('เป้าหมายของงาน').fill('หนึ่งหน้า');
  await dialogOf(page).getByLabel('วันกำหนดส่ง').fill(day(2));
  await send(page, 'ยืนยันมอบหมาย');
  await changeRole(page, 'colleague');
  await go('#help?tab=inbox', 'หาคนช่วย');
  await page.getByRole('button', { name: 'รับเรื่อง' }).click();
  await send(page, 'บันทึก');
  await changeRole(page, 'lead');
  await go('#help?tab=sent', 'หาคนช่วย');
  await page.locator('.help-item').getByText('กำลังช่วย').first().waitFor();
});

test('markup typed into a search link is shown as text', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'colleague');
  await publishPoc(page);
  await changeRole(page, 'member');
  await go('#help?must=' + encodeURIComponent('OCR, <b>x</b>'), 'หาคนช่วย');
  await page.locator('.person-card').getByText('ยังไม่พบ <b>x</b>').waitFor();
  assert.equal(await page.locator('.person-card b').count(), 0);
});

test('the leaderboard shows the real number of people, my score and the rules, on a phone', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#leaderboard', 'อันดับการแบ่งปัน');
  await page.locator('.my-score').waitFor();
  await page.getByRole('heading', { name: 'กติกาของรอบนี้' }).waitFor();
  await publishPoc(page);
  await page.reload();
  await page.locator('.podium-card', { hasText: 'มินตรา' }).getByText('อันดับ 1').waitFor();
  assert.ok(await page.locator('.podium-card').count() <= 3);
  await noPageScroll(page);
  await page.getByRole('link', { name: 'เดือนนี้' }).click();
  await page.waitForURL(/period=month/);
  await page.getByRole('link', { name: 'รอบก่อนหน้า' }).click();
  await page.waitForURL(/back=1/);
  await page.locator('.my-score').waitFor();
  await changeRole(page, 'admin');
  await go('#leaderboard', 'อันดับการแบ่งปัน');
  await page.getByRole('button', { name: 'ตั้งกติกาคะแนน' }).click();
  await dialogOf(page).getByLabel('แชร์ผล POC (0 = ไม่นับ, สูงสุด 20)').fill('5');
  await send(page, 'บันทึก');
  await page.getByRole('heading', { name: /กติกาใหม่สำหรับรอบที่เริ่มตั้งแต่/ }).waitFor();
});
