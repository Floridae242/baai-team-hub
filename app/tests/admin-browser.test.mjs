// The Admin Center in a real browser: spot it, fix it, see it elsewhere, on desktop and phone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRole, heading, noPageScroll, open, post } from './support/app.mjs';

const loaded = (page) => page.waitForFunction(() => !document.querySelector('main [role="status"]')?.textContent.startsWith('กำลัง'));
async function admin(t, width, height = 844) {
  const opened = await open(t, width, height);
  await changeRole(opened.page, 'admin');
  return opened;
}
const addSite = (page) => post(page, '/api/settings/sites', { site_code: 'NEW-01', name: 'ไซต์รอคนดูแล', customer_name: 'ลูกค้าใหม่', cadence: 'weekly', active: true });

for (const width of [390, 1440]) {
  test(`from a card to the fix and back at ${width}px`, async (t) => {
    const { page, go } = await admin(t, width);
    await addSite(page);
    await page.reload();
    await go('#admin', 'Admin Center');
    await loaded(page);
    const keys = await page.locator('[data-card]').evaluateAll((cards) => cards.map((card) => card.dataset.card));
    assert.ok(keys.includes('site_no_owner'));
    for (const key of keys) {
      await go('#admin', 'Admin Center');
      await page.locator(`[data-card="${key}"]`).waitFor();
      const count = await page.locator(`[data-card="${key}"] .adm-count`).textContent();
      await page.locator(`[data-card="${key}"]`).click();
      await page.getByRole('heading', { name: new RegExp(`· ${count} รายการ$`) }).waitFor();
      await noPageScroll(page);
    }
    await go('#admin?view=sites&filter=no_owner');
    await page.getByRole('button', { name: 'เปลี่ยนผู้รับผิดชอบ' }).last().waitFor();
    await page.locator('.adm-row [data-name="site.owner"]').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('ผู้รับผิดชอบใหม่').selectOption({ label: 'ภัทร นที' });
    await dialog.getByRole('button', { name: 'ดูผลกระทบ' }).click();
    await dialog.getByText('จะเปลี่ยน 1 รายการ').waitFor();
    await dialog.getByRole('button', { name: 'ยืนยัน' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.getByText('บันทึกแล้ว 1 รายการ').waitFor();
    // The result links back to the source, and Back returns to the same filter.
    await page.getByRole('link', { name: 'เปิด NEW-01 · ไซต์รอคนดูแล' }).click();
    await page.getByText('ภัทร นที').first().waitFor();
    await page.goBack();
    await loaded(page);
    assert.match(await page.evaluate(() => location.hash), /view=sites&filter=no_owner/);
    assert.equal(await page.locator('#adm-f-filter').inputValue(), 'no_owner');
    await go('#admin?view=audit');
    await page.getByText('ในนามผู้ดูแล').first().waitFor();
    await noPageScroll(page);
  });
}

test('every section opens without sideways scroll or errors at 390px', async (t) => {
  const { page, go } = await admin(t, 390);
  for (const view of ['members', 'sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files', 'portfolios', 'schedule', 'audit', 'system', 'team']) {
    await go('#admin?view=' + view);
    await page.locator('#admin-content .panel').first().waitFor();
    assert.equal(await page.locator('#admin-content [role="alert"]').count(), 0, view);
    await noPageScroll(page);
  }
  await go('#admin?search=Atlas');
  await page.getByText('ผลค้นหา “Atlas”').waitFor();
});

test('a bulk change lists its effect, and a download holds what the filter shows', async (t) => {
  const { page, go } = await admin(t, 1440, 900);
  await go('#admin?view=sites');
  await page.locator('[data-adm-pick]').nth(0).check();
  await page.locator('[data-adm-pick]').nth(1).check();
  await page.locator('[data-adm="bulk"][data-name="site.archive"]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('เหตุผล', { exact: false }).fill('จบสัญญา');
  await dialog.getByRole('button', { name: 'ดูผลกระทบ' }).click();
  await dialog.getByText('จะเปลี่ยน 2 รายการ').waitFor();
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await go('#admin?view=sites&status=archived');
  await page.getByRole('heading', { name: /· 2 รายการ$/ }).waitFor();
  await page.getByRole('button', { name: 'ส่งออก CSV' }).click();
  await dialog.getByText('2 รายการ', { exact: true }).waitFor();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'ดาวน์โหลด' }).click();
  assert.match((await download).suggestedFilename(), /^baai-sites-\d{4}-\d\d-\d\d\.csv$/);
});

test('team help is previewed before it is published and then shows in วิธีใช้', async (t) => {
  const { page, go } = await admin(t, 390);
  await go('#admin?view=team');
  await page.getByLabel('ข้อความแนะนำของทีม').fill('ถามเรื่องสิทธิ์ที่ผู้ดูแลได้');
  const publish = page.getByRole('button', { name: 'เผยแพร่' });
  assert.equal(await publish.isDisabled(), true);
  await page.getByRole('button', { name: 'ดูตัวอย่าง' }).click();
  await publish.click();
  await page.getByText('บันทึกการตั้งค่าทีมแล้ว').waitFor();
  await go('#guide', 'วิธีใช้');
  await page.getByText('ถามเรื่องสิทธิ์ที่ผู้ดูแลได้').waitFor();
});

test('a member is turned away from the Admin Center', async (t) => {
  const { page, go } = await open(t, 390);
  await changeRole(page, 'member');
  await go('#admin');
  await heading(page, 'ภาพรวมทีม').waitFor();
  assert.equal(await page.getByRole('link', { name: 'Admin Center' }).count(), 0);
});

test('a team lead gets the content screens without the people and system ones', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await changeRole(page, 'lead');
  await go('#admin');
  await page.locator('.adm-modules').waitFor();
  const modules = await page.locator('.adm-modules a').allInnerTexts();
  assert.ok(modules.some((name) => name.includes('ไซต์และลูกค้า')));
  assert.ok(!modules.some((name) => /สมาชิกและบทบาท|ประวัติการเปลี่ยนแปลง|สถานะระบบ|ตั้งค่าทีม/.test(name)), modules.join());
  assert.equal(await page.getByRole('button', { name: 'เพิ่มสมาชิก' }).count(), 0);
  await go('#admin?view=audit');
  await page.getByText('หน้านี้เปิดได้เฉพาะผู้ดูแล').waitFor();
  await go('#admin?view=sites');
  await page.locator('.adm-row [data-name="site.owner"]').first().waitFor();
  assert.equal(await page.getByRole('button', { name: 'ส่งออก CSV' }).count(), 0);
});

test('a new owner sees the site in their own work and calendar, the old one does not', async (t) => {
  const { page, go } = await admin(t, 1440, 900);
  await go('#admin?view=sites&q=ctc-01');
  await page.locator('.adm-row [data-name="site.owner"]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('ผู้รับผิดชอบใหม่').selectOption({ label: 'ภัทร นที' });
  await dialog.getByRole('button', { name: 'ดูผลกระทบ' }).click();
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click();
  await dialog.waitFor({ state: 'hidden' });
  for (const [role, mine] of [['colleague', true], ['member', false]]) {
    await changeRole(page, role);
    await go('#ctc?view=mine', 'อัปเดตไซต์ CTC');
    assert.equal((await page.locator('#search-results').textContent()).includes('Atlas Retail'), mine, role + ' my work');
    await go('#calendar', 'ปฏิทินงาน');
    await loaded(page);
    assert.equal(await page.locator('.cal-panel .cal-due', { hasText: 'CTC-01' }).count() > 0, mine, role + ' calendar');
  }
});

test('editing from the Admin Center leaves role and archive to the previewed commands', async (t) => {
  const { page, go } = await admin(t, 390);
  const dialog = page.getByRole('dialog');
  await go('#admin?view=members&q=' + encodeURIComponent('มินตรา'));
  await page.locator('.adm-row [data-name="member.edit"]').click();
  assert.equal(await dialog.getByLabel('บทบาท').count(), 0);
  await dialog.getByLabel(/ชื่อสมาชิก/).fill('มินตรา ใจดีมาก');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.getByRole('heading', { name: /มินตรา ใจดีมาก/ }).waitFor();
  await page.locator('.adm-row .pill', { hasText: 'ใช้งาน' }).waitFor();
  await go('#admin?view=sites&q=ctc-01');
  await page.locator('.adm-row [data-name="site.edit"]').click();
  assert.equal(await dialog.getByLabel('เปิดใช้งานไซต์').count(), 0);
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.adm-row .pill', { hasText: 'ใช้งาน' }).waitFor();
});

test('a member row opens that person\'s permission history', async (t) => {
  const { page, go } = await admin(t, 390);
  await go('#admin?view=members&q=' + encodeURIComponent('มินตรา'));
  await page.locator('.adm-row [data-name="member.role"]').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('บทบาทใหม่').selectOption('lead');
  await dialog.getByLabel(/เหตุผล/).fill('ปรับตามการจัดทีม');
  await dialog.getByRole('button', { name: 'ดูผลกระทบ' }).click();
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.locator('.adm-row').getByRole('link', { name: 'ประวัติสิทธิ์' }).click();
  await page.getByText('บทบาท: หัวหน้าทีม').waitFor();
});

test('every edit button opens a filled form', async (t) => {
  const { page, go } = await admin(t, 1440, 900);
  const dialog = page.getByRole('dialog');
  for (const [view, name] of [['members', 'member.edit'], ['sites', 'site.edit'], ['sites', 'site.assign'], ['periods', 'period.edit'], ['skills', 'skill.edit']]) {
    await go('#admin?view=' + view);
    await page.locator(`.adm-row [data-name="${name}"]`).first().click();
    await dialog.waitFor();
    assert.ok(await dialog.locator('input:not([type="hidden"]), select, textarea').count() > 0, name);
    if (name === 'skill.edit') {
      assert.notEqual(await dialog.getByLabel(/หัวข้อ|ชื่อ/).first().inputValue(), '', 'the skill form is prefilled');
      const before = await page.locator('.adm-row').count();
      await dialog.getByLabel(/ชื่อทักษะ/).fill('ทักษะที่แก้จาก Admin');
      await dialog.locator('button[type="submit"]').click();
      await dialog.waitFor({ state: 'hidden' });
      await page.getByRole('heading', { name: /ทักษะที่แก้จาก Admin/ }).waitFor();
      assert.equal(await page.locator('.adm-row').count(), before, 'saving updates, not creates');
      continue;
    }
    await dialog.getByRole('button', { name: 'ยกเลิก' }).click();
    await dialog.waitFor({ state: 'hidden' });
  }
});

// Straight from the Admin Center, without ever opening team settings.
test('on an empty team the admin adds the first member from the Admin Center, and it is still there after a reload', async (t) => {
  const { page, go } = await open(t, 1440, 900, {}, { empty: true });
  await post(page, '/__demo', { role: 'admin' });
  await page.reload();
  await heading(page, 'ภาพรวมทีม').waitFor();
  const dialog = page.getByRole('dialog');
  await go('#admin', 'Admin Center');
  await loaded(page);
  await page.getByRole('main').getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
  await dialog.getByLabel('รหัสบัญชีผู้ใช้').fill('entra:first-tenant:first-member');
  await dialog.getByLabel('ชื่อสมาชิก').fill('สมาชิกคนแรก');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.reload();
  await go('#admin?view=members');
  await page.getByRole('main').getByText('สมาชิกคนแรก').first().waitFor();
  await page.getByRole('main').getByRole('button', { name: 'เพิ่มสมาชิก' }).click();
  await dialog.getByLabel('รหัสบัญชีผู้ใช้').waitFor();
});
