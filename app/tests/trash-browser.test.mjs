// Delete and restore in a real browser: the owner's menu, the team trash and the Admin Center.
import { test } from 'node:test';
import { changeRole, heading, noPageScroll, open, post } from './support/app.mjs';

const draftPost = { title: 'โพสต์ที่จะย้ายไปถังขยะ', type: 'insight', summary: 'สรุป', body: 'เนื้อหา', tags: ['ทดสอบ'], status: 'published' };

for (const width of [390, 1440]) {
  test(`an owner deletes a post from its menu and restores it at ${width}px`, async (t) => {
    const { page, go } = await open(t, width);
    const { id } = await post(page, '/api/knowledge', draftPost);
    await go('#knowledge?id=' + id);
    await page.getByRole('heading', { name: draftPost.title }).waitFor();
    await page.locator('.more-menu > summary').click();
    await page.getByRole('button', { name: 'ลบโพสต์' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('ผลที่จะเกิด').or(dialog.getByText('ไม่มีรายการย่อยที่ได้รับผล')).waitFor();
    await dialog.getByRole('button', { name: 'ย้ายไปถังขยะ' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await go('#trash', 'ถังขยะของฉัน');
    const row = page.locator('.trash-row', { hasText: draftPost.title });
    await row.waitFor();
    await noPageScroll(page);
    await row.getByRole('button', { name: 'กู้คืน' }).click();
    await row.waitFor({ state: 'detached' });
    await go('#knowledge?id=' + id);
    await page.getByRole('heading', { name: draftPost.title }).waitFor();
  });
}

test('an owner deletes a Community topic from the list menu and restores it at 390px', async (t) => {
  const { page, go } = await open(t, 390);
  const title = 'กระทู้ที่จะย้ายไปถังขยะ';
  const { id } = await post(page, '/api/community', { category: 'question', title, body: 'รายละเอียด' });
  await go('#community');
  const row = page.locator('article', { hasText: title });
  await row.locator('.more-menu > summary').click();
  await noPageScroll(page);
  await row.getByRole('button', { name: 'ลบโพสต์' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'ย้ายไปถังขยะ' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await row.waitFor({ state: 'detached' });
  await go('#trash', 'ถังขยะของฉัน');
  const entry = page.locator('.trash-row', { hasText: title });
  await entry.getByRole('button', { name: 'กู้คืน' }).click();
  await entry.waitFor({ state: 'detached' });
  await go('#community?id=' + id);
  await page.locator('.more-menu > summary').click();
  await page.getByRole('button', { name: 'ลบโพสต์' }).waitFor();
});

test('the knowledge list card carries the owner menu', async (t) => {
  const { page, go } = await open(t, 390);
  await post(page, '/api/knowledge', draftPost);
  await go('#knowledge');
  const card = page.locator('.knowledge-card', { hasText: draftPost.title }).first();
  await card.locator('.more-menu > summary').click();
  await card.getByRole('button', { name: 'ลบโพสต์' }).waitFor();
  await noPageScroll(page);
});

for (const role of ['lead', 'admin']) {
  test(`${role} deletes a site from the Admin Center and brings it back from the team trash`, async (t) => {
    const { page, go } = await open(t, 1440, 900);
    await changeRole(page, role);
    await post(page, '/api/settings/sites', { site_code: 'DEL-01', name: 'ไซต์ที่จะลบ', customer_name: 'ลูกค้าทดสอบ', cadence: 'weekly', active: true });
    await page.reload();
    await go('#admin?view=sites');
    const line = page.locator('.adm-row', { hasText: 'DEL-01' });
    await line.getByRole('button', { name: 'ลบ', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('เหตุผล').fill('สร้างซ้ำ');
    await dialog.getByRole('button', { name: 'ย้ายไปถังขยะ' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await line.waitFor({ state: 'detached' });
    await go('#trash?scope=team', 'ถังขยะของทีม');
    const row = page.locator('.trash-row', { hasText: 'ไซต์ที่จะลบ' });
    await row.getByText('สร้างซ้ำ').waitFor();
    await row.getByRole('button', { name: 'กู้คืน' }).click();
    await row.waitFor({ state: 'detached' });
    await go('#admin?view=sites');
    await line.waitFor();
    await heading(page, 'ไซต์และผู้รับผิดชอบ').or(page.locator('#admin-content')).first().waitFor();
    await noPageScroll(page);
  });
}
