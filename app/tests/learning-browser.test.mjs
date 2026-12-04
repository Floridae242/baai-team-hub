import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { chromium } from 'playwright';
import { createDemoServer } from '../scripts/dev.mjs';
import { menuLink } from './support/menu.mjs';

for (const width of [390, 768, 1440]) {
  test(`learning portfolio and sharing view at ${width}px`, async (t) => {
    const server = await createDemoServer(':memory:');
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const executablePath = process.env.BAAI_CHROME_PATH || (existsSync(chromium.executablePath()) ? undefined :
      ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync));
    const browser = await chromium.launch({ executablePath });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const heading = (name) => page.getByRole('heading', { name, exact: true });
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const changeRole = async (role) => {
      await page.getByRole('combobox', { name: 'บัญชีทดลอง' }).selectOption(role);
      await page.locator('#demo-role:enabled').waitFor();
    };

    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await (await menuLink(page, 'การแชร์และการเรียนรู้')).click();
    await heading('พอร์ตของฉัน').waitFor();
    assert.equal(await heading('การแชร์รายคน').count(), 0);

    await page.getByRole('button', { name: 'เพิ่มการเรียนรู้' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('ชื่อหลักสูตรหรือใบรับรอง').fill('หลักสูตรสมมติ <b>Power BI</b>');
    await dialog.getByLabel('ผู้ออกหรือแหล่งเรียน').fill('Microsoft Learn');
    await dialog.getByLabel('วันที่เรียนจบ').fill('2026-01-15');
    await dialog.getByLabel('ลิงก์หลักฐาน').fill('https://example.com/demo/certificate');
    await dialog.getByRole('button', { name: 'บันทึก' }).click();
    await heading('หลักสูตรสมมติ <b>Power BI</b>').waitFor();
    // The records now sit under the showcase, where the notice can cover the button.
    await page.getByRole('button', { name: 'ปิดข้อความแจ้งเตือน' }).click();
    await page.getByRole('button', { name: 'แก้ไข', exact: true }).click();
    await dialog.getByLabel('ผู้ออกหรือแหล่งเรียน').fill('ผู้ออกสมมติ');
    await dialog.getByRole('button', { name: 'บันทึก' }).click();
    await page.getByText('ผู้ออกสมมติ').waitFor();
    await fits();
    if (width <= 760) {
      for (const narrow of [width, 320]) {
        await page.setViewportSize({ width: narrow, height: 900 });
        const gap = await page.evaluate(() => document.querySelector('.nav').getBoundingClientRect().top -
          document.getElementById('toast').getBoundingClientRect().bottom);
        assert.ok(gap >= 0, `notice overlaps the menu by ${-gap}px at ${narrow}px`);
      }
      await page.setViewportSize({ width, height: 900 });
    }

    await changeRole('lead');
    await heading('พอร์ตของทีม').waitFor();
    await heading('หลักสูตรสมมติ <b>Power BI</b>').waitFor();
    const table = page.getByRole('table');
    await table.waitFor();
    assert.equal(await table.getByRole('row').count(), 5);
    await fits();
    if (process.env.BAAI_SHOTS) await page.screenshot({ path: `${process.env.BAAI_SHOTS}/learning-${width}.png`, fullPage: true });
    assert.deepEqual(errors, []);
  });
}
