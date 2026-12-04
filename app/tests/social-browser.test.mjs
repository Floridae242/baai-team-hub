import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';

const post = 'demo-insight-report-handover';

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`member likes, saves, shares and comments on a post at ${width}px`, async (t) => {
    const server = await createDemoServer(':memory:');
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const browser = await chromium.launch({ channel: 'chrome' });
    t.after(async () => { await browser.close(); server.close(); });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const context = await browser.newContext({ viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'] });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${origin}/#knowledge?id=${post}`);

    const like = page.getByRole('button', { name: /^ถูกใจ/ });
    await like.click();
    await page.getByRole('button', { name: 'ถูกใจ 1' }).waitFor();
    assert.equal(await like.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'บันทึกไว้อ่าน' }).click();
    await page.getByRole('button', { name: 'บันทึกไว้แล้ว' }).waitFor();
    await page.getByRole('button', { name: 'คัดลอกลิงก์' }).click();
    await page.getByText('คัดลอกลิงก์แล้ว').waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${origin}/#knowledge?id=${post}`);

    await page.getByLabel('เพิ่มความคิดเห็น').fill('ความคิดเห็นทดลอง <img src=x>');
    await page.getByRole('button', { name: 'ส่งความคิดเห็น' }).click();
    await page.getByText('ความคิดเห็นทดลอง <img src=x>').waitFor();
    await page.getByRole('button', { name: 'แก้ไขความคิดเห็น' }).click();
    await page.locator('#modal textarea, dialog textarea').fill('แก้ไขความคิดเห็นแล้ว');
    await page.locator('dialog').getByRole('button', { name: 'บันทึก' }).click();
    await page.getByText('แก้ไขความคิดเห็นแล้ว', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'ลบความคิดเห็น' }).click();
    await page.locator('dialog').getByRole('button', { name: 'ลบความคิดเห็น' }).click();
    await page.getByText('ยังไม่มีความคิดเห็น').waitFor();

    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.goto(`${origin}/#knowledge?saved=1`);
    await page.getByRole('heading', { name: 'โพสต์ที่บันทึกไว้' }).waitFor();
    assert.equal(await page.locator('.knowledge-list .knowledge-card').count(), 1);
    assert.deepEqual(errors, []);
  });
}
