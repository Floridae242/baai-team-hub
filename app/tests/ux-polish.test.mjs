import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

const lesson = 'ตรวจยอดขายด้วย Power BI และ DAX';
const research = 'กติกาตรวจความครบของข้อมูลก่อนทำรายงาน';
const insight = 'ตรวจไฟล์รับเข้าก่อนย้ายไซต์';
const draft = 'ทดลองตรวจยอดก่อนประมวลผล';
const originalLink = 'https://example.com/demo/result';
const summary = 'เทียบจำนวนรายการจากระบบสมมติก่อนคำนวณผล';
const body = 'ใช้ชุดข้อมูลสมมติจากสองแหล่งแล้วเปรียบเทียบจำนวนรายการตามวัน';
const heading = (scope, name) => scope.getByRole('heading', { name, exact: true });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const link = (scope, name) => scope.getByRole('link', { name, exact: true });
const field = (scope, name) => scope.getByRole('textbox', { name, exact: true })
  .or(scope.getByRole('combobox', { name, exact: true }));
const search = (scope) => scope.getByRole('searchbox', { name: 'ค้นหาความรู้' });
const notice = (scope, message) => scope.getByRole('status').filter({ hasText: message });
const isFocused = (control) => control.evaluate((element) => element === document.activeElement);

async function fixture(t, device) {
  const server = await createDemoServer(':memory:');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const executablePath = process.env.BAAI_CHROME_PATH || (
    existsSync(chromium.executablePath()) ? undefined :
      ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync)
  );
  const browser = await chromium.launch({ executablePath });
  t.after(() => browser.close());

  return async (step) => {
    const page = await browser.newPage(device);
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', (error) => errors.push(error.message));
    step.after(async () => {
      await page.close();
      assert.deepEqual(errors, []);
    });
    await page.goto(url);
    await heading(page, 'ภาพรวมทีม').waitFor();
    return page;
  };
}

async function noHorizontalOverflow(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function changeRole(page, role) {
  const changed = page.waitForResponse((response) => response.url().endsWith('/__demo') && response.ok());
  await field(page, 'บัญชีทดลอง').selectOption(role);
  await changed;
  await page.locator('#demo-role:enabled').waitFor();
}

async function openEditor(page) {
  await button(page.getByRole('main'), 'แชร์ความรู้').click();
  const editor = page.getByRole('dialog');
  await editor.waitFor();
  return editor;
}

async function fillEditor(editor, { title, type, source, tags }) {
  await field(editor, 'ชื่อเรื่อง').fill(title);
  await field(editor, 'ประเภท').selectOption(type);
  await field(editor, 'สรุปสั้น').fill(summary);
  await field(editor, 'แท็ก').fill(tags);
  await field(editor, 'เนื้อหา').fill(body);
  await editor.getByText('ข้อมูลเพิ่มเติม (ไม่บังคับ)', { exact: true }).click();
  await field(editor, 'ที่มา').selectOption(source);
}

const devices = [
  ['desktop', { viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' }],
  ['mobile', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }],
];

for (const [name, device] of devices) {
  test(`knowledge UX on ${name}`, async (t) => {
    const openPage = await fixture(t, device);

    await t.test('a new member searches in English and Thai, filters to AAR, and finds the contact', async (step) => {
      const page = await openPage(step);
      const main = page.getByRole('main');
      await noHorizontalOverflow(page);

      await search(main).fill('DAX');
      await search(main).press('Enter');
      await heading(main, 'คลังความรู้').waitFor();
      const result = link(main, lesson);
      await result.waitFor();
      await search(main).fill('ตรวจยอดขาย');
      await search(main).press('Enter');
      const filters = main.getByRole('list', { name: 'ตัวกรองที่ใช้อยู่' });
      await link(filters, 'ลบคำค้น ตรวจยอดขาย').waitFor();
      await search(main).focus();
      await page.keyboard.press('Tab');
      assert.ok(await isFocused(button(main, 'ค้นหา')));
      await page.keyboard.press('Tab');
      assert.ok(await isFocused(field(main, 'ประเภท')));
      await field(main, 'ประเภท').selectOption('aar');
      const apply = button(main, 'ใช้ตัวกรอง');
      for (let count = 0; count < 9 && !await isFocused(apply); count++) await page.keyboard.press('Tab');
      assert.ok(await isFocused(apply));
      await page.keyboard.press('Enter');
      await link(filters, 'ลบประเภท AAR').waitFor();
      assert.equal(await search(main).inputValue(), 'ตรวจยอดขาย');
      await noHorizontalOverflow(page);

      await result.click();
      await heading(main, lesson).waitFor();
      await main.getByRole('heading', { name: 'สิ่งที่ควรทำครั้งหน้า', exact: true }).waitFor();
      const contactSection = main.locator('section', { has: heading(page, 'ผู้ติดต่อที่แนะนำ') });
      const contact = link(contactSection, 'ภัทร นที');
      await contact.waitFor();
      assert.match(await contact.getAttribute('href'), /author=demo-colleague/);
      await link(main, /เปิดเอกสารต้นฉบับ/).waitFor();
      await noHorizontalOverflow(page);
      await contact.click();
      await link(filters, 'ลบผู้แชร์ ภัทร นที').waitFor();
      await result.waitFor();
    });

    await t.test('a CTC member checks a tagged Insight in preview, then publishes it for peers', async (step) => {
      const page = await openPage(step);
      const editor = await openEditor(page);
      await field(editor, 'ชื่อเรื่อง').focus();
      await page.keyboard.press('Tab');
      assert.ok(await isFocused(field(editor, 'ประเภท')));
      await fillEditor(editor, { title: insight, type: 'insight', source: 'ctc', tags: 'PowerBI, ตรวจไฟล์' });
      await noHorizontalOverflow(page);

      let writes = 0;
      page.on('request', (request) => {
        if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/knowledge') writes += 1;
      });
      const sourceLink = field(editor, 'ลิงก์ต้นฉบับ');
      await sourceLink.fill('เอกสารยังไม่มีที่อยู่');
      await button(editor, 'ดูตัวอย่าง').click();
      await editor.getByText(/ใช้ลิงก์ HTTPS หรือ HTTP ที่ไม่มีชื่อผู้ใช้หรือรหัสผ่าน/).waitFor();
      assert.equal(await sourceLink.getAttribute('aria-invalid'), 'true');
      assert.ok(await isFocused(sourceLink));
      assert.equal(await field(editor, 'สรุปสั้น').inputValue(), summary);
      await sourceLink.fill('');
      await button(editor, 'ดูตัวอย่าง').click();
      await heading(editor, insight).waitFor();
      await editor.getByText(summary, { exact: true }).waitFor();
      await editor.getByText('ตรวจไฟล์', { exact: true }).waitFor();
      assert.equal(writes, 0);
      await button(editor, 'กลับไปแก้ไข').click();
      assert.equal(await field(editor, 'ชื่อเรื่อง').inputValue(), insight);
      await button(editor, 'ดูตัวอย่าง').click();
      await button(editor, 'เผยแพร่').click();
      await editor.waitFor({ state: 'hidden' });
      const confirmation = notice(page, 'เผยแพร่ความรู้แล้ว');
      await confirmation.waitFor();
      const asset = device.reducedMotion === 'reduce' ? 'bee-success.webp' : 'bee-success.apng';
      await page.waitForFunction((file) => document.querySelector('#toast picture img')?.currentSrc.includes(file + '?v='), asset);
      await link(confirmation, 'ดูโพสต์').click();
      const main = page.getByRole('main');
      await heading(main, insight).waitFor();
      const publishedPost = main.getByRole('article').filter({ has: heading(page, insight) });
      await link(publishedPost, 'Power BI').waitFor();
      assert.equal(writes, 1);

      await changeRole(page, 'colleague');
      await page.reload();
      await heading(main, insight).waitFor();
      assert.equal(await button(main, 'แก้ไขโพสต์').count(), 0);
    });

    await t.test('an NDP member saves a POC with a link, resumes it, and keeps the draft private', async (step) => {
      const page = await openPage(step);
      await changeRole(page, 'colleague');
      const editor = await openEditor(page);
      await fillEditor(editor, { title: draft, type: 'poc', source: 'ndp', tags: 'Dashboard, ตรวจยอด' });
      await editor.getByText(/สมมติฐาน/).waitFor();
      await field(editor, 'ลิงก์ต้นฉบับ').fill(originalLink);
      await button(editor, 'บันทึกฉบับร่าง').click();
      await editor.waitFor({ state: 'hidden' });
      const main = page.getByRole('main');
      await heading(main, draft).waitFor();
      const draftURL = page.url();

      await link(page.getByRole('navigation', { name: 'เมนูหลัก' }), 'รายการของฉัน').click();
      await link(main, draft).click();
      await button(main, 'แก้ไขโพสต์').click();
      assert.equal(await field(editor, 'ชื่อเรื่อง').inputValue(), draft);
      assert.equal(await field(editor, 'ประเภท').inputValue(), 'poc');
      assert.equal(await field(editor, 'ลิงก์ต้นฉบับ').inputValue(), originalLink);
      const revision = 'เพิ่มกรณีที่ระบบต้นทางไม่มีข้อมูลหนึ่งวัน';
      await field(editor, 'เนื้อหา').fill(revision);
      await button(editor, 'บันทึกฉบับร่าง').click();
      await editor.waitFor({ state: 'hidden' });
      await main.getByText(revision, { exact: true }).waitFor();

      await changeRole(page, 'member');
      await page.goto(draftURL);
      await heading(main, 'เปิดโพสต์ไม่ได้').waitFor();
      await main.getByRole('alert').waitFor();
      assert.equal(await heading(main, draft).count(), 0);
    });

    await t.test('a lead follows recently shared work to a related AAR', async (step) => {
      const page = await openPage(step);
      await changeRole(page, 'lead');
      const recent = page.getByRole('region', { name: 'แชร์ล่าสุด' });
      await heading(recent, 'แชร์ล่าสุด').waitFor();
      await link(recent, research).click();
      const main = page.getByRole('main');
      await heading(main, research).waitFor();
      const related = main.getByRole('region', { name: 'เรื่องที่เกี่ยวข้อง', exact: true });
      await link(related, lesson).click();
      await heading(main, lesson).waitFor();
      await noHorizontalOverflow(page);
    });

    await t.test('loading, no posts, no results, and a failed save give the user a next step', async (step) => {
      const page = await openPage(step);
      // Hold the response so this check does not depend on network timing.
      const release = Promise.withResolvers();
      const overviewURL = new URL('/api/knowledge', page.url()).href;
      await page.route(overviewURL, async (route) => {
        await release.promise;
        await route.fulfill({ json: { posts: [], total: 0, page: 1, per_page: 20, tags: [] } });
      }, { times: 1 });
      try {
        await page.reload();
        await notice(page, 'กำลังโหลดความรู้ล่าสุด').waitFor();
      } finally {
        release.resolve();
      }
      await page.getByText(/ยังไม่มีโพสต์ที่เผยแพร่/).waitFor();

      const main = page.getByRole('main');
      await search(main).fill('ไม่พบตัวอย่างทดสอบนี้');
      await search(main).press('Enter');
      await main.getByText('ไม่พบโพสต์สำหรับ “ไม่พบตัวอย่างทดสอบนี้”', { exact: true }).waitFor();
      assert.equal(await search(main).inputValue(), 'ไม่พบตัวอย่างทดสอบนี้');
      await main.getByRole('link', { name: /ล้างตัวกรอง/ }).first().click();
      await link(main, lesson).waitFor();

      const editor = await openEditor(page);
      await fillEditor(editor, { title: 'ฉบับร่างที่บันทึกไม่สำเร็จ', type: 'insight', source: 'ctc', tags: 'ตรวจไฟล์' });
      await page.route(overviewURL, (route) => route.fulfill({
        status: 503, json: { error: 'บันทึกไม่สำเร็จ ลองอีกครั้ง' },
      }), { times: 1 });
      await button(editor, 'บันทึกฉบับร่าง').click();
      await editor.getByRole('alert').filter({ hasText: 'บันทึกไม่สำเร็จ ลองอีกครั้ง' }).waitFor();
      assert.equal(await field(editor, 'สรุปสั้น').inputValue(), summary);
      assert.equal(await field(editor, 'เนื้อหา').inputValue(), body);
      assert.equal(await field(editor, 'แท็ก').inputValue(), 'ตรวจไฟล์');
      await button(editor, 'บันทึกฉบับร่าง').click();
      await editor.waitFor({ state: 'hidden' });
      await heading(main, 'ฉบับร่างที่บันทึกไม่สำเร็จ').waitFor();
    });
  });
}

test('knowledge overview, library, AAR and form fit a 768px viewport', async (t) => {
  const openPage = await fixture(t, { viewport: { width: 768, height: 1024 }, reducedMotion: 'reduce' });
  const page = await openPage(t);
  const main = page.getByRole('main');
  const hero = await search(main).boundingBox();
  assert.ok(hero && hero.y >= 0 && hero.y + hero.height <= 1024);
  await noHorizontalOverflow(page);

  await search(main).fill('DAX');
  await search(main).press('Enter');
  await link(main, lesson).waitFor();
  await noHorizontalOverflow(page);
  await link(main, lesson).click();
  await heading(main, lesson).waitFor();
  await noHorizontalOverflow(page);

  const nav = page.getByRole('navigation', { name: 'เมนูหลัก' });
  await link(nav, 'ภาพรวม').click();
  const editor = await openEditor(page);
  const preview = await button(editor, 'ดูตัวอย่าง').boundingBox();
  assert.ok(preview && preview.y >= 0 && preview.y + preview.height <= 1024);
  await noHorizontalOverflow(page);
});


test('the saved-post link retries workspace loading after a successful save', async (t) => {
  const openPage = await fixture(t, { viewport: { width: 1440, height: 900 } });
  const page = await openPage(t);
  const editor = await openEditor(page);
  const title = 'โพสต์ที่บันทึกแล้วแต่โหลดข้อมูลซ้ำไม่สำเร็จ';
  await fillEditor(editor, { title, type: 'insight', source: 'ctc', tags: 'ตรวจไฟล์' });
  await page.route('**/api/state', (route) => route.fulfill({
    status: 503, json: { error: 'โหลดพื้นที่ทีมไม่สำเร็จ' },
  }), { times: 1 });
  await button(editor, 'เผยแพร่').click();
  const confirmation = notice(page, 'บันทึกสำเร็จ แต่โหลดข้อมูลล่าสุดไม่สำเร็จ');
  await link(confirmation, 'ดูโพสต์').click();
  await heading(page.getByRole('main'), title).waitFor();
});

test('an early next-time phrase stays in context and related posts can match a later tag', async (t) => {
  const openPage = await fixture(t, { viewport: { width: 1440, height: 900 } });
  const page = await openPage(t);
  const editor = await openEditor(page);
  const title = 'ตรวจตัวกรองเมื่อเจอคำว่าครั้งหน้าในบริบท';
  await fillEditor(editor, { title, type: 'aar', source: 'ctc', tags: 'AA-เฉพาะโพสต์, Dashboard' });
  await field(editor, 'เนื้อหา').fill(
    'ระหว่างคุยมีคนบอกว่า ครั้งหน้าจะช่วยดูข้อมูล แต่วันนี้ต้องทบทวนสูตรเดิม\n\n' +
    'จากนั้นปรับตัวกรองและเทียบยอดอีกครั้ง\n\n' +
    'สิ่งที่ควรทำครั้งหน้า: ตรวจทั้งรอบที่มียอดและไม่มียอด'
  );
  await button(editor, 'เผยแพร่').click();
  const main = page.getByRole('main');
  await heading(main, title).waitFor();
  const content = main.locator('section.knowledge-detail-section', { has: heading(page, 'บทเรียนจากการทบทวนงาน') });
  const paragraphs = await content.locator('.knowledge-prose').allTextContents();
  assert.match(paragraphs[0], /ครั้งหน้าจะช่วยดูข้อมูล แต่วันนี้/);
  assert.match(paragraphs[1], /จากนั้นปรับตัวกรอง/);
  assert.match(paragraphs[2], /ตรวจทั้งรอบที่มียอดและไม่มียอด/);
  await link(main.getByRole('region', { name: 'เรื่องที่เกี่ยวข้อง', exact: true }), lesson).waitFor();
});
