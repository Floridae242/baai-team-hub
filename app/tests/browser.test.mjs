import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';
import { menuLink } from './support/menu.mjs';

async function scenario(t, viewport) {
  const root = mkdtempSync(join(tmpdir(), 'baai-ui-'));
  const server = await createDemoServer(join(root, 'demo-pg'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(() => {
    rmSync(root, { recursive: true, force: true });
    resolve();
  })));
  const chromePath = process.env.BAAI_CHROME_PATH || (
    existsSync(chromium.executablePath()) ? undefined :
      ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync)
  );
  const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
  t.after(() => browser.close());
  const page = await browser.newPage(viewport ? { viewport, isMobile: true, hasTouch: true } : {});
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.getByRole('heading', { name: 'ภาพรวมทีม' }).waitFor();
  return { page, errors };
}

const save = async (page) => {
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const notice = page.getByRole('status').filter({ hasText: 'บันทึกสำเร็จ' });
  await notice.waitFor();
  assert.equal(await notice.locator('img[src*="bee-success.webp?v="]').count(), 1);
};
const nav = menuLink;

test('desktop journeys: overdue CTC, NDP enrichment, level zero, lead results and role-gated creation', async (t) => {
  const { page, errors } = await scenario(t);
  await page.getByRole('heading', { name: 'รอบรายงานที่ยังไม่ส่ง' }).waitFor();
  const overdue = page.locator('article', { hasText: 'เลยกำหนด' });
  await overdue.getByRole('link', { name: 'เปิดรอบเพื่อส่งรายงาน' }).click();
  await page.getByText('DEMO-1002', { exact: false }).waitFor();
  const details = page.locator('section', { has: page.getByRole('heading', { name: 'รายละเอียดรอบรายงาน' }) });
  await details.getByRole('button', { name: 'เขียนอัปเดต' }).click();
  await page.getByLabel('สถานะงาน').selectOption('risk');
  await page.getByLabel('ความคืบหน้า').fill('ตรวจสอบข้อมูลรอบก่อนแล้ว');
  await page.getByLabel('ปัญหาหรือผลกระทบ').fill('รอนัดยืนยันกับลูกค้าสมมติ');
  await page.getByLabel('แผนถัดไป').fill('นัดคุยรอบถัดไป');
  assert.equal(await page.getByLabel('ผู้รับผิดชอบติดตาม').isVisible(), false);
  await page.getByLabel('มีเรื่องต้องติดตามลูกค้า').check();
  await page.getByLabel('ผู้รับผิดชอบติดตาม').selectOption('demo-member');
  await page.getByLabel('วันติดตามลูกค้า').fill('2030-01-05');
  await save(page);
  await details.getByText('ตรวจสอบข้อมูลรอบก่อนแล้ว', { exact: true }).waitFor();
  await page.reload();
  await details.getByText('ตรวจสอบข้อมูลรอบก่อนแล้ว', { exact: true }).waitFor();

  await (await nav(page, 'ข้อเสนอ NDP')).click();
  await page.getByRole('button', { name: 'เพิ่มข้อเสนอ' }).click();
  await page.getByLabel('ประเภทข้อเสนอ').selectOption('technology');
  await page.getByLabel('ชื่อข้อเสนอ').fill('ทดสอบ dbt ในรายงาน');
  await page.getByLabel('สิ่งที่ช่วยแก้หรือปรับปรุง').fill('ลดเวลาทดสอบข้อมูล');
  await page.getByLabel('วิธีนำมาใช้กับทีม').fill('เพิ่มใน pipeline ตัวอย่าง');
  await save(page);
  await page.getByRole('button', { name: 'แก้ไขข้อเสนอ' }).click();
  await page.getByLabel('กลุ่มลูกค้าเป้าหมาย').fill('ธุรกิจค้าปลีกสมมติ');
  await page.getByLabel('ไอเดียต่อยอดขาย').fill('บริการทดลองตรวจคุณภาพ');
  await save(page);
  await page.getByText('บริการทดลองตรวจคุณภาพ', { exact: true }).waitFor();

  await (await nav(page, 'ทักษะที่ทีมต้องการ')).click();
  await page.getByRole('heading', { name: 'ทักษะที่ทีมต้องการ' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'เสนอทักษะที่ทีมต้องการ' }).count(), 1);
  await page.locator('article', { hasText: 'Data Pipeline Monitoring' }).getByRole('link', { name: 'เปิดหัวข้อ' }).click();
  await page.getByRole('button', { name: 'ประเมินทักษะของฉัน' }).click();
  await page.getByRole('group', { name: 'เกณฑ์ประเมินระดับปัจจุบัน' }).waitFor();
  await page.getByRole('radio', { name: /ระดับ 0/ }).check();
  await save(page);
  await page.reload();
  await page.getByText('ระดับ 0 · ยังไม่มีประสบการณ์', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'ผลประเมินรายคน' }).count(), 0);
  await page.getByLabel('บัญชีทดลอง').selectOption('lead');
  const table = page.getByRole('table');
  await table.getByRole('row', { name: /มินตรา ใจดี.*ระดับ 0/ }).waitFor();
  await table.getByRole('row', { name: /ภัทร นที.*ยังไม่ประเมิน/ }).waitFor();

  await page.getByRole('button', { name: 'เสนอทักษะที่ทีมต้องการ' }).click();
  await page.getByLabel('ชื่อทักษะ').fill('SQL Quality Review');
  await page.getByLabel('ไซต์ที่เกี่ยวข้อง').selectOption('sora');
  await page.getByLabel('ระดับความต้องการ').selectOption('high');
  await page.getByLabel('คาดว่าเริ่มใช้').fill('2030-02-05');
  await page.getByRole('textbox', { name: 'ถึง *' }).or(page.locator('#field-ends_on')).first().fill('2030-02-20');
  await save(page);
  await page.getByRole('heading', { level: 2, name: 'SQL Quality Review' }).waitFor();
  assert.deepEqual(errors, []);
});

test('mobile form retains input after server validation and admin can configure a site and period', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  await page.getByLabel('บัญชีทดลอง').selectOption('admin');
  await page.getByRole('link', { name: 'Admin Center' }).click();
  await page.getByRole('link', { name: 'ตั้งค่าทีม', exact: true }).click();
  await page.getByRole('button', { name: 'เพิ่มไซต์' }).click();
  const form = page.getByRole('dialog');
  const submitBox = await form.getByRole('button', { name: 'บันทึก', exact: true }).boundingBox();
  assert.ok(submitBox.y + submitBox.height <= 844, 'Save is visible on a mobile screen');
  await form.getByLabel('รหัสไซต์').fill('CTC-01');
  await form.getByLabel('ชื่อไซต์').fill('Mobile acceptance site');
  await form.getByLabel('ชื่อลูกค้า').fill('บริษัทสมมติ');
  await form.getByLabel('ความถี่รายงาน').selectOption('monthly');
  await form.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await form.getByRole('alert').filter({ hasText: 'รหัสไซต์นี้มีอยู่' }).waitFor();
  assert.equal(await form.getByLabel('ชื่อไซต์').inputValue(), 'Mobile acceptance site');
  await form.getByLabel('รหัสไซต์').fill('MOB-01');
  await save(page);
  await page.getByRole('heading', { name: 'MOB-01 · Mobile acceptance site' }).waitFor();
  await page.getByRole('button', { name: 'เพิ่มรอบรายงาน' }).click();
  await form.getByLabel('ไซต์', { exact: false }).selectOption({ label: 'MOB-01 · Mobile acceptance site' });
  await form.getByLabel('วันเริ่มต้น').fill('2030-02-01');
  await form.getByLabel('วันสิ้นสุด').fill('2030-02-28');
  await form.getByLabel('วันและเวลากำหนดส่ง (เวลาไทย)').fill('2030-03-01T00:30');
  await save(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  await page.getByLabel('ไซต์', { exact: true }).selectOption({ label: 'MOB-01 · Mobile acceptance site' });
  await page.getByText('บริษัทสมมติ', { exact: false }).first().waitFor();
  // Admins may report any active site, including one with nobody assigned yet.
  assert.equal(await page.getByRole('button', { name: 'เขียนอัปเดต' }).count(), 1);

  await page.getByRole('link', { name: 'Admin Center' }).click();
  await page.getByRole('link', { name: 'ตั้งค่าทีม', exact: true }).click();
  await page.locator('article', { hasText: 'มินตรา ใจดี' }).getByRole('button', { name: 'แก้ไขสมาชิก' }).click();
  // The plain form cannot change role or access; only the previewed Admin Center commands can.
  assert.equal(await form.getByLabel('เปิดใช้งานสมาชิก').count(), 0);
  assert.equal(await form.getByLabel('บทบาท').count(), 0);
  await form.getByRole('button', { name: 'ยกเลิก' }).click();
  await page.evaluate(() => { location.hash = '#admin?view=members&q=' + encodeURIComponent('มินตรา'); });
  await page.getByRole('article').getByRole('button', { name: 'ปิดสมาชิก' }).click();
  await form.getByRole('button', { name: 'ดูผลกระทบ' }).click();
  await form.getByText('เลือกผู้รับผิดชอบใหม่ก่อนยืนยัน').waitFor();
  await form.getByLabel('ย้ายงานให้').selectOption({ label: 'ภัทร นที' });
  await form.getByLabel('เหตุผล', { exact: false }).fill('ย้ายทีม');
  await form.getByRole('button', { name: 'ดูผลกระทบ' }).click();
  await form.getByRole('button', { name: 'ยืนยัน' }).click();
  await form.waitFor({ state: 'hidden' });
  await page.evaluate(() => { location.hash = '#overview?settings=1'; });
  await page.getByRole('heading', { name: 'ตั้งค่าทีม' }).waitFor();
  await page.getByLabel('บัญชีทดลอง').selectOption('member');
  await page.getByRole('alert').filter({ hasText: 'สิทธิ์เข้าใช้ทีม BAAI ของคุณถูกปิดแล้ว' }).waitFor();
  await page.getByRole('button', { name: 'กลับบัญชีผู้ดูแลทดลอง' }).click();
  await page.getByRole('heading', { name: 'ตั้งค่าทีม' }).waitFor();
  assert.deepEqual(errors, []);
});

test('an admin suggests the next CTC period and hands it off to the assigned member', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  await page.getByLabel('บัญชีทดลอง').selectOption('admin');
  await page.getByRole('link', { name: 'Admin Center' }).click();
  await page.getByRole('link', { name: 'ตั้งค่าทีม', exact: true }).click();
  const site = page.locator('article', { hasText: 'Lumen Finance' }).filter({
    has: page.getByRole('button', { name: 'สร้างรอบถัดไป', exact: true }),
  });
  const dialog = page.getByRole('dialog');
  // A fixed leap-year month checks both its last day and preservation of the Bangkok deadline.
  await page.getByRole('button', { name: 'เพิ่มรอบรายงาน' }).click();
  await dialog.getByLabel('ไซต์', { exact: false }).selectOption('lumen');
  await dialog.getByLabel('วันเริ่มต้น').fill('2032-01-01');
  await dialog.getByLabel('วันสิ้นสุด').fill('2032-01-31');
  await dialog.getByLabel('วันและเวลากำหนดส่ง (เวลาไทย)').fill('2032-02-02T00:30');
  await save(page);
  await site.getByRole('button', { name: 'สร้างรอบถัดไป' }).click();
  assert.equal(await dialog.getByLabel('วันเริ่มต้น').inputValue(), '2032-02-01');
  assert.equal(await dialog.getByLabel('วันสิ้นสุด').inputValue(), '2032-02-29');
  assert.equal(await dialog.getByLabel('วันและเวลากำหนดส่ง (เวลาไทย)').inputValue(), '2032-03-02T00:30');
  await save(page);
  await page.getByLabel('บัญชีทดลอง').selectOption('colleague');
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  await page.getByLabel('ไซต์', { exact: true }).selectOption('lumen');
  await page.getByRole('link', { name: 'รอบที่ฉันต้องส่ง' }).click();
  const row = page.locator('article', { hasText: '29 ก.พ.' });
  await row.getByRole('button', { name: 'เขียนอัปเดต' }).waitFor();

  assert.deepEqual(errors, []);
});

test('personal queue and searchable lists preserve context across details and reloads', async (t) => {
  const { page, errors } = await scenario(t);
  await page.getByRole('link', { name: /รอบของไซต์ที่ฉันดูแล/ }).click();
  await page.getByRole('link', { name: 'รอบที่ฉันต้องส่ง' }).waitFor();
  assert.equal(await page.getByRole('link', { name: 'รอบที่ฉันต้องส่ง' }).getAttribute('aria-current'), 'true');
  assert.equal(await page.locator('#search-results article:visible').count(), 2);
  const box = page.getByRole('searchbox', { name: 'ค้นหาไซต์หรือรอบ' });
  await box.fill('demo-1002');
  assert.equal(await page.locator('#search-results article:visible').count(), 1);
  await page.reload();
  await box.waitFor();
  assert.equal(await box.inputValue(), 'demo-1002');
  assert.equal(await page.locator('#search-results article:visible').count(), 1);
  await page.getByRole('link', { name: 'ดูรายละเอียด' }).click();
  await page.getByRole('heading', { name: 'รายละเอียดรอบรายงาน' }).waitFor();
  await page.getByRole('link', { name: 'กลับรายการ' }).click();
  await page.getByRole('heading', { name: 'รายละเอียดรอบรายงาน' }).waitFor({ state: 'hidden' });
  assert.equal(await page.getByLabel('ไซต์', { exact: true }).inputValue(), '');
  assert.equal(await box.inputValue(), 'demo-1002');
  await box.fill('ไซต์ที่ไม่มีอยู่');
  await page.getByText('ไม่พบรายการที่ตรงกับคำค้น').waitFor();
  await page.locator('.empty-action').getByRole('button', { name: 'ล้างคำค้น' }).click();
  assert.equal(await page.locator('#search-results article:visible').count(), 2);
  await (await nav(page, 'ข้อเสนอ NDP')).click();
  const ndp = page.getByRole('searchbox', { name: 'ค้นหาข้อเสนอ' });
  await ndp.fill('dbt');
  assert.equal(await page.locator('#search-results article:visible').count(), 1);
  await (await nav(page, 'ทักษะที่ทีมต้องการ')).click();
  await page.getByRole('link', { name: 'ฉันประเมินแล้ว' }).click();
  await page.locator('.filter-links a[aria-current="true"]').filter({ hasText: 'ฉันประเมินแล้ว' }).waitFor();
  await page.getByText('ออกแบบโมเดลข้อมูล', { exact: true }).waitFor();
  assert.equal(await page.locator('#search-results article:visible').count(), 1);
  assert.deepEqual(errors, []);
});

test('asset kit images decode on each page and have consistent decorative markup', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  const asset = '/assets/baai/pixel/';
  const mediaURL = (path) => new URL(asset + path, page.url()).href;
  const favicon = await page.request.get(mediaURL('brand/favicon.png'));
  assert.equal(favicon.status(), 200);
  assert.equal(favicon.headers()['content-type'], 'image/png');
  const missing = await page.request.get(mediaURL('icons/does-not-exist.webp'));
  assert.equal(missing.status(), 404);
  for (const [label, pageName, artwork, menuIcon] of [
    ['ภาพรวม', 'ภาพรวมทีม', 'welcome', 'dashboard'],
    ['อัปเดตไซต์ CTC', 'อัปเดตไซต์ CTC', 'ctc', 'site'],
    ['ข้อเสนอ NDP', 'ข้อเสนอ NDP', 'ndp', 'idea'],
    ['ทักษะที่ทีมต้องการ', 'ทักษะที่ทีมต้องการ', 'skills', 'skill-demand'],
  ]) {
    await (await nav(page, label)).click();
    await page.getByRole('heading', { level: 1, name: pageName }).waitFor();
    const image = page.locator(artwork === 'welcome' ? `img[src^="${asset}artwork/bee-twilight-office.webp?v="]` :
      `img[src^="${asset}mascot/bee-${artwork}.webp?v="]`);
    assert.equal(await image.getAttribute('alt'), '');
    assert.equal(await image.evaluate(async (element) => {
      await element.decode();
      return element.naturalWidth > 0 && element.naturalHeight > 0;
    }), true);
    assert.equal(await (await nav(page, label)).locator(`img[src^="${asset}icons/${menuIcon}.webp?v="]`).count(), 1);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  await page.getByRole('searchbox', { name: 'ค้นหาไซต์หรือรอบ' }).fill('ไม่มีไซต์นี้');
  await page.getByText('ไม่พบรายการที่ตรงกับคำค้น').waitFor();
  const emptyArtwork = page.locator('img[src*="bee-empty.webp?v="]');
  await emptyArtwork.scrollIntoViewIfNeeded();
  await emptyArtwork.evaluate((image) => image.decode());
  assert.deepEqual(errors, []);
});

test('community supports composing, filtering, responding, and reopening a persisted discussion', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  await (await nav(page, 'ชุมชน')).click();
  await page.getByRole('heading', { name: 'ชุมชน BAAI' }).waitFor();
  await page.getByRole('button', { name: 'ตั้งกระทู้ใหม่' }).click();
  await page.getByRole('dialog').getByRole('combobox', { name: /หมวดกระทู้/ }).selectOption('question');
  await page.getByRole('dialog').getByRole('textbox', { name: /หัวข้อ/ }).fill('ทดสอบวิธีเตรียมข้อมูลรายสัปดาห์');
  await page.getByRole('dialog').getByRole('textbox', { name: /ข้อความ/ }).fill('อยากแลกเปลี่ยนวิธีเตรียมข้อมูล');
  await save(page);
  await page.getByRole('heading', { name: 'ทดสอบวิธีเตรียมข้อมูลรายสัปดาห์' }).waitFor();
  await page.getByLabel('บัญชีทดลอง').selectOption('colleague');
  await page.locator('#demo-role:enabled').waitFor();
  await page.getByRole('button', { name: 'เขียนคำตอบ' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /คำตอบ/ }).fill('เริ่มด้วยเช็กลิสต์รายการที่ต้องตรวจ');
  await save(page);
  await page.getByText('เริ่มด้วยเช็กลิสต์รายการที่ต้องตรวจ', { exact: true }).waitFor();
  await page.getByRole('button', { name: /เป็นประโยชน์/ }).click();
  await page.getByRole('button', { name: /เป็นประโยชน์/, pressed: true }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: /เป็นประโยชน์/, pressed: true }).waitFor();
  await page.getByRole('link', { name: 'กลับไปยังกระทู้ทั้งหมด' }).click();
  await page.getByRole('navigation', { name: 'หมวดกระทู้' }).getByRole('link', { name: /ถาม–ตอบ/ }).click();
  await page.getByRole('searchbox', { name: 'ค้นหากระทู้' }).fill('ทดสอบวิธีเตรียม');
  await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
  await page.getByRole('link', { name: 'ทดสอบวิธีเตรียมข้อมูลรายสัปดาห์', exact: true }).click();
  await page.getByText('เริ่มด้วยเช็กลิสต์รายการที่ต้องตรวจ', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

test('employee header and personal Coach & Mentor view show the source window and distinguish zero from no pairing', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  await page.route('**/api/state', async (route) => {
    const response = await route.fetch();
    const state = await response.json();
    await route.fulfill({ json: { ...state, cm_enabled: true, employee: {
      name: 'พนักงานตัวอย่าง', employeeGroupName: 'ทีมตัวอย่าง',
    } } });
  });
  await page.route('**/api/me/cm-stats', (route) => route.fulfill({ json: {
    available: true, periodFrom: '2026-09-01', periodTo: '2026-11-29',
    roles: {
      coach: { sessions: 0, coveragePct: 0, rating: 'low' },
      mentor: { sessions: 0, coveragePct: null, rating: null },
      coachee: { sessions: null, coveragePct: null, rating: null },
      mentee: { sessions: 2, coveragePct: 100, rating: 'good' },
    },
  } }));
  await page.reload();
  await page.getByText('พนักงานตัวอย่าง', { exact: true }).waitFor();
  await page.getByText('ทีมตัวอย่าง', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'สถิติ CM ของฉัน' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(/ช่วงข้อมูล/).waitFor();
  await dialog.getByText(/คุยแล้ว 0%/).waitFor();
  await dialog.getByText(/ไม่มีคู่ในบทบาทนี้/).waitFor();
  assert.deepEqual(errors, []);
});

test('a question owner marks a reply, sees it at the top, filters it, and can undo', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  const title = 'ทีมมีวิธีตรวจความครบของข้อมูลก่อนทำแดชบอร์ดอย่างไรบ้าง';
  await page.evaluate(() => { location.hash = '#community?id=demo-community-question&category=question'; });
  await page.getByRole('heading', { name: title }).waitFor();
  await page.getByLabel('บัญชีทดลอง').selectOption('colleague');
  await page.locator('#demo-role:enabled').waitFor();
  await page.getByRole('button', { name: 'เขียนคำตอบ' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: /คำตอบ/ }).fill('ตรวจจำนวนแถวแล้วเทียบยอดรายวัน');
  await save(page);
  await page.getByText('ตรวจจำนวนแถวแล้วเทียบยอดรายวัน', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'เลือกเป็นคำตอบที่ช่วยได้' }).count(), 0);
  await page.getByLabel('บัญชีทดลอง').selectOption('member');
  await page.getByRole('button', { name: 'เลือกเป็นคำตอบที่ช่วยได้' }).click();
  await page.getByRole('heading', { name: 'คำตอบที่เจ้าของกระทู้เลือก' }).waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'คำตอบที่เจ้าของกระทู้เลือก' }).waitFor();
  assert.equal(await page.getByText('ตรวจจำนวนแถวแล้วเทียบยอดรายวัน', { exact: true }).count(), 1);
  await page.getByRole('link', { name: 'กลับไปยังกระทู้ทั้งหมด' }).click();
  await page.getByRole('navigation', { name: 'สถานะคำตอบ' }).getByRole('link', { name: 'มีคำตอบที่ช่วยได้' }).click();
  await page.getByRole('link', { name: title, exact: true }).click();
  await page.getByRole('button', { name: 'ยกเลิกการเลือกคำตอบ' }).click();
  await page.getByRole('button', { name: 'เลือกเป็นคำตอบที่ช่วยได้' }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'คำตอบที่เจ้าของกระทู้เลือก' }).count(), 0);
  assert.deepEqual(errors, []);
});

test('the dedicated login preview returns to the requested workspace view', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  const next = '/#community?category=question&resolution=unresolved';
  await page.goto(new URL('/login?' + new URLSearchParams({ next }), page.url()).href);
  await page.getByRole('heading', { name: 'ยินดีต้อนรับสู่ BAAI Team Hub' }).waitFor();
  await page.getByRole('status').filter({ hasText: 'โหมดทดลอง' }).waitFor();
  const button = page.getByRole('link', { name: 'เข้าพื้นที่ทดลอง' });
  assert.equal(await button.getAttribute('href'), next);
  await button.click();
  await page.getByRole('heading', { name: 'ชุมชน BAAI' }).waitFor();
  const waiting = page.getByRole('link', { name: 'รอคำตอบที่ช่วยได้' });
  await waiting.waitFor();
  assert.equal(await waiting.getAttribute('aria-current'), 'true');
  assert.deepEqual(errors, []);
});

test('a protected deep link presents the Microsoft action and passes only the local destination', async (t) => {
  const { page, errors } = await scenario(t);
  const next = '/#skills?view=mine';
  await page.route('**/api/state', (route) => route.fulfill({ status: 401, json: {
    error: 'กรุณาลงชื่อเข้าใช้เพื่อเปิดพื้นที่ทีม', sign_in: '/auth/login',
  } }));
  await page.goto(new URL(next, page.url()).href);
  await page.reload();
  const button = page.getByRole('link', { name: 'เข้าสู่ระบบด้วย Microsoft' });
  await button.waitFor();
  assert.equal(new URL(page.url()).pathname, '/login');
  assert.equal(new URL(page.url()).searchParams.get('next'), next);
  assert.equal(await button.getAttribute('href'), '/auth/login?' + new URLSearchParams({ next }));
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  assert.deepEqual(errors, []);
});

test('pixel success animation uses a still image when reduced motion is enabled', async (t) => {
  const { page, errors } = await scenario(t);
  const response = await page.request.get(new URL('/assets/baai/pixel/animations/bee-success.apng', page.url()).href);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()['content-type'], 'image/apng');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await (await nav(page, 'ข้อเสนอ NDP')).click();
  await page.getByRole('button', { name: 'เพิ่มข้อเสนอ', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: /ประเภทข้อเสนอ/ }).selectOption('technology');
  await dialog.getByRole('textbox', { name: /ชื่อข้อเสนอ/ }).fill('ทดสอบภาพ Pixel');
  await dialog.getByRole('textbox', { name: /สิ่งที่ช่วยแก้หรือปรับปรุง/ }).fill('ทดสอบการแสดงผล');
  await dialog.getByRole('textbox', { name: /วิธีนำมาใช้กับทีม/ }).fill('ทดสอบในสภาพแวดล้อมสมมติ');
  await save(page);
  await page.waitForFunction(() => document.querySelector('#toast picture img')?.currentSrc.includes('bee-success.apng?v='));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelector('#toast picture img')?.currentSrc.includes('bee-success.webp?v='));
  assert.deepEqual(errors, []);
});

test('a member finds the Power BI AAR from mobile search and can find its source and contact', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  const main = page.getByRole('main');
  const query = main.getByRole('searchbox', { name: 'ค้นหาความรู้' });
  await query.fill('DAX');
  await query.press('Enter');
  await main.getByRole('heading', { name: 'คลังความรู้', exact: true }).waitFor();
  await main.getByLabel('ประเภท', { exact: true }).selectOption('aar');
  if (!page.url().includes('type=aar')) await main.getByRole('button', { name: 'ค้นหา', exact: true }).click();
  await page.waitForURL(/type=aar/);
  const result = main.getByRole('link', { name: 'ตรวจยอดขายด้วย Power BI และ DAX', exact: true });
  await result.click();
  await main.getByRole('heading', { name: 'ตรวจยอดขายด้วย Power BI และ DAX', exact: true }).waitFor();
  const original = main.locator('a[href="/demo-sources/aar-power-bi"]');
  await original.waitFor();
  const [source] = await Promise.all([page.waitForEvent('popup'), original.click()]);
  await source.getByRole('heading', { name: 'แบบบันทึกการกระทบยอดก่อนส่งแดชบอร์ด' }).waitFor();
  await source.close();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const contact = main.getByRole('link', { name: 'ภัทร นที', exact: true }).first();
  await contact.click();
  await page.waitForURL(/author=demo-colleague/);
  await result.waitFor();
  assert.deepEqual(errors, []);
});

test('an author saves a tagged Insight as a draft and publishes it for the team', async (t) => {
  const { page, errors } = await scenario(t);
  await page.getByRole('button', { name: 'แชร์ความรู้', exact: true }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('ชื่อเรื่อง').fill('วิธีรับไฟล์ทดสอบก่อนเปลี่ยนไซต์');
  await form.getByLabel('ประเภท').selectOption('insight');
  await form.getByText('ข้อมูลเพิ่มเติม (ไม่บังคับ)', { exact: true }).click();
  await form.getByLabel('ที่มา').selectOption('ctc');
  await form.getByLabel('สรุปสั้น').fill('วิธีตรวจว่าไฟล์ครบก่อนเริ่มทำรายงาน');
  await form.getByLabel('เนื้อหา').fill('ตรวจรายชื่อไฟล์และยอดรวมก่อนเริ่มทำรายงาน');
  await form.getByLabel('แท็ก').fill('PowerBI, ตรวจไฟล์');
  await form.getByRole('button', { name: 'บันทึกฉบับร่าง', exact: true }).click();
  await form.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'แก้ไขโพสต์' }).click();
  await form.getByRole('button', { name: 'เผยแพร่', exact: true }).click();
  await form.waitFor({ state: 'hidden' });
  await page.getByLabel('บัญชีทดลอง').selectOption('colleague');
  await page.locator('#demo-role:enabled').waitFor();
  await page.reload();
  await page.getByRole('heading', { name: 'วิธีรับไฟล์ทดสอบก่อนเปลี่ยนไซต์', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'แก้ไขโพสต์' }).count(), 0);
  await page.getByRole('link', { name: 'Power BI', exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
});

test('CTC opens a site AAR with just the site code and finds it again through Knowledge', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  const title = 'ทบทวนวิธีกระทบยอดก่อนส่งข้อมูล';
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  await page.getByLabel('ไซต์', { exact: true }).selectOption('atlas');
  const panel = page.getByRole('region', { name: 'บทเรียนจากไซต์ CTC' });
  await panel.getByRole('link', { name: 'ตรวจยอดขายด้วย Power BI และ DAX' }).waitFor();
  await panel.getByRole('button', { name: 'เขียน AAR จากไซต์' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByText(/ที่มา CTC · ไซต์ CTC-01/).waitFor();
  assert.equal(await editor.getByLabel('ประเภท').inputValue(), 'aar');
  assert.equal(await editor.getByLabel('ชื่อเรื่อง').inputValue(), '');
  assert.equal(await editor.getByLabel('เนื้อหา').inputValue(), '');
  await editor.getByText('ข้อมูลเพิ่มเติม (ไม่บังคับ)', { exact: true }).click();
  assert.equal(await editor.getByLabel('ที่มา').inputValue(), 'ctc');
  assert.equal(await editor.getByLabel('บริบทโครงการหรือรหัสไซต์').inputValue(), 'ไซต์ CTC-01');
  await editor.getByLabel('ชื่อเรื่อง').fill(title);
  await editor.getByLabel('สรุปสั้น').fill('เทียบยอดตามวันและสาขา');
  await editor.getByLabel('แท็ก').fill('ตรวจยอดขาย');
  await editor.getByLabel('เนื้อหา').fill('สิ่งที่ควรทำครั้งหน้า: ยืนยันข้อมูลจากต้นทางก่อนสรุปยอด');
  await editor.getByRole('button', { name: 'เผยแพร่', exact: true }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  await page.getByLabel('ไซต์', { exact: true }).selectOption('atlas');
  await panel.getByRole('link', { name: 'ค้นบทเรียนด้วยรหัสไซต์' }).click();
  await page.waitForURL(/source=ctc.*q=CTC-01/);
  await page.getByRole('link', { name: title, exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('NDP offers Research, POC, and proposals for a BAAI lead', async (t) => {
  const { page, errors } = await scenario(t);
  await page.getByLabel('บัญชีทดลอง').selectOption('lead');
  await (await nav(page, 'ข้อเสนอ NDP')).click();
  const panel = page.getByRole('region', { name: 'สิ่งที่ค้นคว้าและทดลองใน NDP' });
  await panel.getByRole('link', { name: 'กติกาตรวจความครบของข้อมูลก่อนทำรายงาน' }).waitFor();
  await page.getByRole('button', { name: 'เพิ่มข้อเสนอ', exact: true }).waitFor();
  await panel.getByRole('button', { name: 'แชร์ Research' }).click();
  const editor = page.getByRole('dialog');
  assert.equal(await editor.getByLabel('ประเภท').inputValue(), 'research');
  await editor.getByRole('button', { name: 'ปิดหน้าต่าง' }).click();
  await panel.getByRole('button', { name: 'แชร์ผล POC' }).click();
  const title = 'ทดลองเทียบแหล่งข้อมูลก่อนคำนวณ';
  await editor.getByText(/ที่มา NDP/).waitFor();
  assert.equal(await editor.getByLabel('ประเภท').inputValue(), 'poc');
  await editor.getByLabel('ชื่อเรื่อง').fill(title);
  await editor.getByLabel('สรุปสั้น').fill('เทียบยอดระหว่างไฟล์สองชุด');
  await editor.getByLabel('แท็ก').fill('Data Quality');
  await editor.getByLabel('เนื้อหา').fill('ทดลองเปรียบเทียบยอดจากชุดข้อมูลสมมติสองแหล่ง พบว่าต้องกำหนดเวลาตัดรอบให้ตรงกัน');
  await editor.getByRole('button', { name: 'เผยแพร่', exact: true }).click();
  await page.getByRole('heading', { name: title, exact: true }).waitFor();
  await (await nav(page, 'ข้อเสนอ NDP')).click();
  await panel.getByRole('link', { name: title, exact: true }).waitFor();
  await panel.getByRole('link', { name: 'ดูทั้งหมดในคลังความรู้' }).click();
  await page.waitForURL(/source=ndp/);
  await page.getByRole('link', { name: title, exact: true }).waitFor();
  assert.deepEqual(errors, []);
});

test('a BAAI member creates a site and an NDP proposal from their own pages', async (t) => {
  const { page, errors } = await scenario(t, { width: 390, height: 844 });
  await (await nav(page, 'อัปเดตไซต์ CTC')).click();
  const add = page.getByRole('button', { name: 'เพิ่มไซต์', exact: true });
  await add.click();
  const form = page.getByRole('dialog');
  await form.getByLabel('รหัสไซต์').fill('QUICK-CTC');
  await form.getByLabel('ชื่อไซต์').fill('ไซต์ทดสอบจากหน้า CTC');
  await form.getByLabel('ชื่อลูกค้า').fill('ลูกค้าสมมติ');
  await form.getByLabel('ความถี่รายงาน').selectOption('monthly');
  await save(page);
  await page.waitForURL(/#ctc\?site=/);
  await page.getByRole('heading', { name: 'ไซต์ทดสอบจากหน้า CTC', exact: true }).waitFor();

  await (await nav(page, 'ข้อเสนอ NDP')).click();
  await page.getByRole('button', { name: 'เพิ่มข้อเสนอ', exact: true }).click();
  await form.getByLabel('ประเภทข้อเสนอ').selectOption('technology');
  await form.getByLabel('ชื่อข้อเสนอ').fill('ข้อเสนอจากสมาชิก BAAI');
  await form.getByLabel('สิ่งที่ช่วยแก้หรือปรับปรุง').fill('ตรวจความครบของไฟล์');
  await form.getByLabel('วิธีนำมาใช้กับทีม').fill('ทดลองเช็กไฟล์สมมติก่อนทำรายงาน');
  await save(page);
  await page.getByRole('heading', { name: 'ข้อเสนอจากสมาชิก BAAI', exact: true, level: 2 }).waitFor();
  assert.deepEqual(errors, []);
});
