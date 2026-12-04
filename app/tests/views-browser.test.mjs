// CTC checklist, calendar and the home 7-day list. Data is added through the admin API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open, post, heading, changeRole, noPageScroll, day } from './support/app.mjs';

const longSite = 'ไซต์สมมติชื่อยาวมากสำหรับตรวจการตัดบรรทัดบนจอแคบของปฏิทินและรายการ';

async function addBusyDay(page) {
  await changeRole(page, 'admin');
  const ids = [];
  for (let n = 1; n <= 5; n += 1) {
    const { id } = await post(page, '/api/settings/sites',
      { site_code: `BUSY-${n}`, name: `${longSite} ${n}`, customer_name: 'ลูกค้าสมมติ', cadence: 'weekly', active: true });
    await post(page, '/api/settings/periods', { site_id: id, starts_on: day(-3), ends_on: day(0), due_local: day(1) + 'T17:00' });
    ids.push(id);
  }
  await changeRole(page, 'member');
  return ids;
}

test('CTC checklist groups rounds by status, counts the month and keeps the filter on Back', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#ctc', 'อัปเดตไซต์ CTC');
  for (const title of ['เลยกำหนด', 'ส่งแล้ว', 'ยกเว้น']) await page.locator('.round-group > h3', { hasText: title }).waitFor();
  assert.match(await page.locator('.round-summary').textContent(), /ส่งแล้ว \d+ จาก \d+ รอบ.*ครบ \d+ จาก \d+ ไซต์/s);
  assert.equal(await page.locator('.round-group article', { hasText: 'ฉันดูแล' }).count() > 0, true);
  const month = day(-7).slice(0, 7);
  await page.getByRole('combobox', { name: 'เดือนที่กำหนดส่ง' }).selectOption(month);
  await page.waitForURL(new RegExp('due=' + month));
  await page.locator('.round-group article').first().getByRole('link', { name: 'ดูรายละเอียด' }).click();
  await page.waitForURL(/id=/);
  await page.goBack();
  assert.equal(await page.getByRole('combobox', { name: 'เดือนที่กำหนดส่ง' }).inputValue(), month);
});

test('CTC lists an active site that has no round', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'admin');
  await post(page, '/api/settings/sites', { site_code: 'EMPTY-1', name: 'ไซต์ยังไม่มีรอบ', customer_name: 'ลูกค้าสมมติ', cadence: 'monthly', active: true });
  await changeRole(page, 'member');
  await go('#ctc', 'อัปเดตไซต์ CTC');
  const block = page.locator('.no-round');
  assert.match(await block.textContent(), /EMPTY-1.*รายเดือน.*ยังไม่มีรอบ/s);
});

test('calendar month shows three kinds of events, opens a dense day and links to the source', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await addBusyDay(page);
  // Four overlapping skill periods: three lanes are drawn and the rest are counted.
  await changeRole(page, 'lead');
  for (let n = 1; n <= 4; n += 1) {
    await post(page, '/api/skills', { site_id: 'atlas', title: `ซ้อนช่วง ${n}`, description: 'ข้อมูลทดสอบ', priority: 'low',
      starts_on: day(1), ends_on: day(2), status: 'open' });
  }
  await changeRole(page, 'member');
  await go(`#calendar?scope=team&month=${day(1).slice(0, 7)}`, 'ปฏิทินงาน');
  await page.locator('.cal-grid').waitFor();
  const lanes = await page.locator('.cal-week').evaluateAll((weeks) => weeks.map((week) => week.querySelectorAll('.cal-span').length));
  assert.equal(Math.max(...lanes), 3);
  const misplaced = await page.locator('.cal-week').evaluateAll((weeks) => weeks.flatMap((week) => {
    const bottom = Math.max(0, ...[...week.querySelectorAll('.cal-span')].map((bar) => bar.getBoundingClientRect().bottom));
    return [...week.querySelectorAll('.cal-cell')].filter((cell) => cell.getBoundingClientRect().top < bottom - 1);
  }).length);
  assert.equal(misplaced, 0);
  await page.getByRole('link', { name: /อีก \d+ รายการ/ }).first().click();
  await page.waitForURL(/day=/);
  const list = page.locator('.cal-day-list');
  await list.waitFor();
  assert.ok(await list.locator('.cal-event').count() >= 5);
  await list.getByRole('button', { name: /BUSY-1/ }).click();
  const dialog = page.getByRole('dialog');
  assert.match(await dialog.textContent(), /กำหนดส่ง.*เวลาไทย/s);
  await dialog.getByRole('link', { name: 'เปิดรายการต้นทาง' }).click();
  await page.waitForURL(/#ctc\?site=/);
  await dialog.waitFor({ state: 'hidden' });
  await page.goBack();
  await heading(page, 'ปฏิทินงาน').waitFor();
  assert.match(page.url(), /day=/);
  await go(`#calendar?scope=team&mode=agenda&month=${day(10).slice(0, 7)}`, 'ปฏิทินงาน');
  await page.getByRole('button', { name: /ช่วงใช้ทักษะ.*Power BI DAX/ }).first().waitFor();
  await go(`#calendar?scope=team&mode=agenda&month=${day(4).slice(0, 7)}`, 'ปฏิทินงาน');
  await page.getByRole('button', { name: /วันติดตาม/ }).first().waitFor();
  await page.getByRole('combobox', { name: 'ประเภทงาน' }).selectOption('followup');
  await page.waitForURL(/kind=followup/);
  assert.equal(await page.getByRole('button', { name: /กำหนดส่ง CTC/ }).count(), 0);
  await go('#calendar?month=2031-01&mode=agenda', 'ปฏิทินงาน');
  await page.getByText('ไม่มีรายการในเดือนนี้').waitFor();
  await page.getByRole('link', { name: 'เดือนถัดไป' }).click();
  await page.waitForURL(/month=2031-02/);
});

test('phones open the agenda and neither view scrolls sideways', async (t) => {
  for (const width of [390, 768]) {
    const { page, go } = await open(t, width, 844);
    await addBusyDay(page);
    await go('#calendar?scope=team', 'ปฏิทินงาน');
    assert.equal(await page.locator('.cal-grid').count(), width > 760 ? 1 : 0);
    await noPageScroll(page);
    await go(`#calendar?scope=team&mode=month&month=${day(1).slice(0, 7)}`);
    await page.locator('.cal-grid').waitFor();
    await noPageScroll(page);
    await go('#ctc', 'อัปเดตไซต์ CTC');
    await noPageScroll(page);
  }
});

test('all-day dates are the same on a device in another time zone', async (t) => {
  const { page, go } = await open(t, 1440, 900, { timezoneId: 'America/New_York' });
  await changeRole(page, 'lead');
  const state = await page.evaluate(async () => (await fetch('/api/state')).json());
  await post(page, '/api/skills', { title: 'ข้ามเดือน', site_id: state.sites[0].id, priority: 'low', status: 'open',
    starts_on: '2031-03-31', ends_on: '2031-04-02' });
  await changeRole(page, 'member');
  await go('#calendar?scope=team&mode=month&month=2031-03', 'ปฏิทินงาน');
  const bar = page.locator('.cal-bar[data-from="2031-03-31"]', { hasText: 'ข้ามเดือน' });
  await bar.waitFor();
  // 31 March to 2 April 2031 is Monday to Wednesday: three of the seven columns.
  const share = await bar.evaluate((element) => element.getBoundingClientRect().width / element.closest('.cal-week').getBoundingClientRect().width);
  assert.ok(share > 0.38 && share < 0.45, `bar covers ${share} of the week`);
  await go('#calendar?scope=team&mode=month&month=2031-04');
  await page.locator('.cal-bar[data-to="2031-04-02"]', { hasText: 'ข้ามเดือน' }).first().waitFor();
});

test('home lists my next work for 7 days and opens it in one click', async (t) => {
  const { page } = await open(t, 390, 844);
  const next = page.getByRole('region', { name: 'งานถัดไปของฉัน' });
  await next.locator('.next-item', { hasText: 'เลยกำหนด' }).first().waitFor();
  await next.getByRole('link', { name: 'เปิดปฏิทินเต็ม' }).waitFor();
  await next.locator('.next-item a').first().click();
  await page.waitForURL(/#(ctc|skills)\?/);
});

test('the calendar works from the keyboard', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await go('#calendar?scope=team&mode=agenda', 'ปฏิทินงาน');
  const event = page.locator('.cal-event').first();
  await event.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await event.evaluate((element) => element === document.activeElement), true);
});

test('a member finds a topic, opens the lesson and reaches the sharer', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#knowledge', 'คลังความรู้');
  await page.getByText('สำรวจตามหัวข้อ').click();
  await page.locator('.topic-list').getByRole('link', { name: /Dashboard.*AAR 1/ }).click();
  await page.waitForURL(/tag=Dashboard/);
  await page.getByRole('link', { name: 'ตรวจยอดขายด้วย Power BI และ DAX' }).click();
  await page.locator('.route-map [aria-current="step"]', { hasText: 'เผยแพร่' }).waitFor();
  await page.getByText(/เชื่อมด้วยแท็ก Dashboard/).waitFor();
  await page.getByRole('button', { name: 'ถามผู้แชร์ในความคิดเห็น' }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'comment-body');
  await noPageScroll(page);
});

test('a lead picks a range and sees which assessments are missing', async (t) => {
  const { page, go } = await open(t, 390);
  await changeRole(page, 'lead');
  await go('#skills?tab=ready', 'ทักษะที่ทีมต้องการ');
  const row = page.locator('table.stack tbody tr', { hasText: 'Power BI DAX' });
  assert.match(await row.textContent(), /ตอบแล้ว 1 จาก 4 คน.*ยังไม่ประเมิน 3 คน.*ระดับ 0: 1 คน/s);
  await noPageScroll(page);
  await page.getByLabel('ถึงวันที่').fill(day(1));
  await page.getByText('ไม่มีความต้องการทักษะในช่วงนี้').waitFor();
  await changeRole(page, 'member');
  await go('#skills?tab=ready', 'ทักษะที่ทีมต้องการ');
  assert.equal(await page.locator('table.stack').count(), 0);
});

test('CTC opens a pending round from the site table, submits it and returns to the new status', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  const from = day(-62).slice(0, 7);
  await go(`#ctc?tab=history&from=${from}`, 'อัปเดตไซต์ CTC');
  const table = page.getByRole('region', { name: 'ตารางอัปเดตไซต์ตามรอบ' });
  const pending = table.locator('tbody tr', { hasText: 'CTC-01' }).locator('a.round-chip', { hasText: 'ยังไม่ส่ง' });
  const target = await pending.getAttribute('href');
  const round = table.locator(`a.round-chip[href="${target}"]`);
  await pending.click();
  await page.waitForURL(/id=/);
  await page.getByRole('button', { name: 'เขียนอัปเดต' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ความคืบหน้า').fill('ส่งครบแล้ว');
  await dialog.getByLabel('แผนถัดไป').fill('ติดตามรอบหน้า');
  await dialog.getByLabel('สถานะงาน').selectOption('ontrack');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.goBack();
  await round.filter({ hasText: 'ส่งแล้ว' }).waitFor();
  assert.match(page.url(), new RegExp(`tab=history&from=${from}`));
  assert.doesNotMatch(await round.textContent(), /ยังไม่ส่ง/);
});

test('NDP board, community filters, timeline and monthly view', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#ndp', 'ข้อเสนอ NDP');
  await page.getByRole('region', { name: 'ข้อเสนอประเภทเทคโนโลยี' }).getByText('dbt สำหรับคลังข้อมูลทีม').waitFor();
  await noPageScroll(page);
  await go('#community', 'ชุมชน BAAI');
  const answers = page.getByRole('navigation', { name: 'การตอบ' });
  await answers.getByRole('link', { name: 'ยังไม่มีคำตอบ 2' }).click();
  await page.waitForURL(/answers=none/);
  await answers.locator('[aria-current]', { hasText: 'ยังไม่มีคำตอบ' }).waitFor();
  assert.equal(await page.locator('.forum-row').count(), 2);
  await go('#learning?tab=timeline', 'การแชร์และการเรียนรู้');
  await page.locator('.timeline-month').getByRole('link', { name: 'ส่งต่องาน CTC ด้วยเช็กลิสต์สั้น ๆ' }).waitFor();
  await noPageScroll(page);
  await changeRole(page, 'lead');
  await go('#learning?tab=monthly', 'การแชร์และการเรียนรู้');
  await page.locator('table.monthly tbody tr').first().waitFor();
  assert.equal(await page.locator('table.monthly tbody tr').count(), 6);
  await noPageScroll(page);
  await page.locator('table.monthly a').first().click();
  await page.waitForURL(/knowledge\?month=/);
  await page.locator('.knowledge-card').first().waitFor();
});

test('a hand-edited address never breaks a view', async (t) => {
  const { page, go } = await open(t, 390);
  await changeRole(page, 'lead');
  for (const [hash, title] of [
    ['#ctc?due=abc', 'อัปเดตไซต์ CTC'], ['#ctc?tab=history&from=x&to=2026-99', 'อัปเดตไซต์ CTC'],
    ['#calendar?month=2026-13&day=2026-02-31', 'ปฏิทินงาน'], ['#calendar?day=2026-99-99', 'ปฏิทินงาน'],
    ['#skills?tab=ready&from=abc&to=2026-99-99', 'ทักษะที่ทีมต้องการ'],
  ]) await go(hash, title);
});
