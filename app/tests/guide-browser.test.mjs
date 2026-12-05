// The help centre as a person meets it: from each page and back, by button name, and what is really on screen.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { sources } from '../scripts/sources.mjs';
import { changeRole, heading, open } from './support/app.mjs';

const topicCode = sources('uat').ui.filter((file) => file.includes('ui/guide/topics-')).map((file) => readFileSync(file, 'utf8')).join('\n');
const topics = vm.runInNewContext(topicCode + '\nguideTopics', {});
const patterns = topics.flatMap((topic) => topic.buttons.split('|'))
  .map((name) => new RegExp('^' + name.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));

const pageTitles = [['#overview', 'ภาพรวม'], ['#knowledge', 'คลังความรู้และ AAR'], ['#aar', 'คลังความรู้และ AAR'], ['#community', 'ชุมชน'],
  ['#calendar', 'ปฏิทินงาน'], ['#ctc', 'อัปเดตไซต์ CTC'], ['#ndp', 'ข้อเสนอ NDP'], ['#skills', 'ทักษะที่ทีมต้องการ'],
  ['#learning', 'การแชร์ การเรียนรู้ และพอร์ต'], ['#help', 'หาคนช่วย'], ['#leaderboard', 'อันดับการแบ่งปัน'], ['#trash', 'ถังขยะ'],
  ['#profile', 'โปรไฟล์'], ['#notifications', 'การแจ้งเตือน'], ['#members', 'สมาชิกและพอร์ต'], ['#report', 'แจ้งปัญหา']];

test('every page opens its own help and leads back to where the person was', { timeout: 200000 }, async (t) => {
  for (const [width, role] of [[390, 'member'], [1440, 'admin']]) {
    const { page, go } = await open(t, width);
    await changeRole(page, role);
    const visits = role === 'admin' ? [...pageTitles, ['#admin', 'Admin Center'], ['#overview?settings=1', 'ตั้งค่าทีม']] : pageTitles;
    for (const [hash, name] of visits) {
      await go(hash);
      await page.waitForFunction((next) => location.hash === next, hash);
      await page.getByRole('link', { name: 'วิธีใช้หน้านี้' }).click();
      await heading(page, 'วิธีใช้: ' + name).waitFor();
      assert.ok(await page.locator('.help-topic').count() > 0, name);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, name + ' scrolls sideways');
      await page.getByRole('link', { name: 'กลับไปงานเดิม' }).click();
      await page.waitForFunction((next) => location.hash === next, hash);
    }
  }
});

test('filters survive a visit to the help, and an outside return address is not offered', async (t) => {
  const { page, go } = await open(t, 1440);
  await go('#knowledge?q=Power', 'คลังความรู้');
  await page.getByRole('link', { name: 'วิธีใช้หน้านี้' }).click();
  await page.getByRole('link', { name: 'ค้นชื่อปุ่ม' }).click();
  await page.getByRole('link', { name: 'กลับไปงานเดิม' }).click();
  await page.waitForFunction(() => location.hash === '#knowledge?q=Power');
  for (const bad of ['javascript:alert(1)', 'https://example.com', '//example.com', '#guide', '#nowhere']) {
    await go('#guide?from=' + encodeURIComponent(bad), 'วิธีใช้');
    assert.equal(await page.getByRole('link', { name: 'กลับไปงานเดิม' }).count(), 0, bad);
  }
});

test('a button name or an everyday phrase finds its article', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#guide?tab=buttons', 'วิธีใช้');
  const box = page.getByRole('searchbox', { name: 'ค้นชื่อปุ่มหรือสิ่งที่อยากทำ' });
  for (const [typed, id] of [['กู้คืน', 'trash-restore'], ['ดูงานของเพื่อน', 'calendar-who'], ['เดือนถัดไป', 'calendar-move'], ['ลบโพสต์', 'post-delete']]) {
    await box.fill(typed);
    await page.locator('#topic-' + id).waitFor({ state: 'visible' });
  }
  await box.fill('ไม่มีคำนี้แน่นอน');
  await page.getByText('ไม่พบหัวข้อ').waitFor();
  assert.equal(await page.locator('.help-topic:visible').count(), 0);
});

test('an article for another role says so, and offers no way into a page that would refuse', async (t) => {
  const { page, go } = await open(t, 1440);
  await changeRole(page, 'member');
  await go('#guide?topic=admin-change');
  await heading(page, 'วิธีใช้: แก้ เปลี่ยนสถานะ และทำหลายรายการ').waitFor();
  await page.getByText('บัญชีของคุณยังใช้ปุ่มในหัวข้อนี้ไม่ได้').waitFor();
  assert.equal(await page.getByRole('link', { name: 'ไปหน้า Admin Center' }).count(), 0);
});

test('a lesson with nothing to point at offers the written steps, and can be started over', async (t) => {
  const { page, go } = await open(t, 390, 844, {}, { empty: true });
  await go('#guide', 'วิธีใช้');
  await page.locator('#lesson-find summary').click();
  await page.locator('#lesson-find [data-tour="start"]').click();
  await page.getByText('ขั้นที่ 1 จาก 4').waitFor();
  await page.locator('#coach [data-tour="next"]').click();
  await page.getByText('ขั้นที่ 2 จาก 4').waitFor();
  await page.locator('#coach [data-tour="restart"]').click();
  await page.getByText('ขั้นที่ 1 จาก 4').waitFor();
  await page.locator('#coach [data-tour="next"]').click();
  await page.locator('#coach [data-tour="next"]').click();
  await page.getByText('ยังไม่มีบทเรียนในรายการ').waitFor();
  await page.locator('#coach [data-tour="read"]').click();
  await heading(page, 'วิธีใช้: ค้นและกรองบทเรียน').waitFor();
  assert.equal(await page.locator('#coach').count(), 0);
  await page.getByRole('link', { name: 'กลับไปงานเดิม' }).waitFor();
});

// Names of the controls on screen. A link that is only a record's, person's or tag's title is not a button.
const controlNames = (page) => page.evaluate(() => [...document.querySelectorAll('#app button, #app summary, #app a.btn, #app a.textbtn, #app .filter-links a, #app label')]
  .filter((element) => element.getClientRects().length && !element.closest('.nav, .sidebar, .lesson, .help-topic, .bell, .post-card, .badges') &&
    !(element.tagName === 'A' && /[?&](id|member|site|tag|author)=/.test(element.getAttribute('href')) && !element.dataset.action) &&
    !element.closest('label input[type=checkbox]') && element.id !== 'demo-role' && element.getAttribute('for') !== 'demo-role')
  .map((element) => (element.getAttribute('aria-label') || (element.matches('label') ?
    [...element.childNodes].filter((node) => !['SELECT', 'INPUT', 'TEXTAREA'].includes(node.nodeName)).map((node) => node.textContent).join('') :
    element.textContent)).replace(/\*/g, '').replace(/\s+/g, ' ').trim())
  .filter((name) => name && !state.members.some((member) => member.display_name === name)));

test('every control on the main pages is named in the help', { timeout: 200000 }, async (t) => {
  const unnamed = new Set();
  for (const [width, role] of [[1440, 'admin'], [390, 'member']]) {
    const { page, go } = await open(t, width);
    await changeRole(page, role);
    for (const [hash] of [...pageTitles, ...(role === 'admin' ? [['#admin'], ['#admin?view=members'], ['#admin?view=sites'], ['#admin?view=logs'], ['#overview?settings=1']] : [])]) {
      await go(hash);
      await page.waitForFunction((next) => location.hash === next && !document.querySelector('[aria-busy="true"], .skeleton'), hash);
      await page.waitForTimeout(250);
      for (const name of await controlNames(page)) if (!patterns.some((pattern) => pattern.test(name))) unnamed.add(`${hash}: ${name}`);
    }
  }
  assert.deepEqual([...unnamed], []);
});
