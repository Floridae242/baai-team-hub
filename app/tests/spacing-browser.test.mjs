// Neighbouring boxes and controls keep their distance where they used to touch.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { open, post } from './support/app.mjs';

// Vertical distance from the bottom of one element to the top of the next.
const gap = (page, first, second) => page.evaluate(([a, b]) =>
  document.querySelector(b).getBoundingClientRect().top - document.querySelector(a).getBoundingClientRect().bottom, [first, second]);

for (const width of [320, 1440]) {
  test(`panels, filters and buttons do not touch at ${width}px`, async (t) => {
    const { page, go } = await open(t, width);
    for (const [hash, ready, first, second] of [
      ['#notifications', '#notice-content .panel', '.content > .panel', '#notice-content > .panel'],
      ['#community', '.community-feed .panel', '.community-feed > nav.filter-links:last-of-type', '.community-feed > .panel'],
      ['#leaderboard', '.rank-list', '#leaderboard > .panel', '.work-permission'],
      ['#learning', '.page-tabs', '.content p > .btn', '.page-tabs a'],
      ['#ctc?id=atlas-before', '.evidence-panel', '.evidence-panel > p.sub', '.evidence-panel > .btn'],
    ]) {
      await go(hash);
      await page.locator(ready).first().waitFor();
      await page.locator(second).first().waitFor();
      const distance = await gap(page, first, second);
      assert.ok(distance >= 4, `${hash}: ${first} to ${second} is ${distance}px`);
    }
  });
}

test('portfolio card facts stack, and leaderboard columns line up', async (t) => {
  const { page, go } = await open(t, 1440);
  await post(page, '/api/portfolio-cards', { type: 'project', title: 'ผลงาน', role_text: 'บทบาท '.repeat(20), outcome: 'ผล '.repeat(30), evidence: [] });
  await go('#learning', 'การแชร์และการเรียนรู้');
  await page.locator('.pf-card').first().waitFor();
  const columns = await page.locator('.pf-card-body .metadata').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
  assert.equal(columns, 1);
  await go('#leaderboard', 'อันดับการแบ่งปัน');
  await page.locator('.rank-list li').first().waitFor();
  const lefts = await page.locator('.rank-name').evaluateAll((items) => items.map((el) => Math.round(el.getBoundingClientRect().left)));
  assert.equal(new Set(lefts).size, 1, 'names start at ' + lefts);
});

test('keyboard: the phone menu and a dialog close with Escape and return focus', async (t) => {
  const { page, go } = await open(t, 320, 640);
  const more = page.locator('.nav-more');
  await more.focus();
  await page.keyboard.press('Enter');
  assert.equal(await more.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  assert.equal(await more.getAttribute('aria-expanded'), 'false');
  assert.equal(await more.evaluate((el) => el === document.activeElement), true);

  await go('#ctc?site=atlas', 'อัปเดตไซต์ CTC');
  const add = page.getByRole('button', { name: '+ เพิ่มข้อมูล' });
  await add.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  for (let n = 0; n < 25; n += 1) {
    await page.keyboard.press('Tab');
    const visible = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el.closest('dialog')) return true;
      const r = (el.matches('.sr-only') ? el.parentElement : el).getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.right <= innerWidth;
    });
    assert.ok(visible, 'focused control is off screen after ' + (n + 1) + ' tabs');
  }
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await add.evaluate((el) => el === document.activeElement), true);

  await go('#notifications', 'การแจ้งเตือน');
  const box = page.getByRole('checkbox', { name: 'กล่าวถึงคุณ' });
  await box.focus();
  await page.keyboard.press('Space');
  assert.equal(await box.isChecked(), false);
});
