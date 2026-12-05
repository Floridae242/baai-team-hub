// First visit, honest empty states and the guided lessons, in a real browser.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heading, noPageScroll, open } from './support/app.mjs';

const empty = { empty: true };
const asRole = async (page, role) => {
  await page.evaluate(async (name) => {
    await fetch('/__demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: name }) });
    location.hash = '#overview';
  }, role);
  await page.reload();
  await heading(page, 'ภาพรวมทีม').waitFor();
};
// Waits until the card has decided whether its target is there.
const settled = (page) => page.waitForFunction(() => {
  const view = document.getElementById('coach')?.dataset.view;
  return view && !view.endsWith('waiting');
});
const coachState = (page) => page.evaluate(() => {
  const card = document.getElementById('coach');
  const target = document.querySelector('.tour-target');
  const a = card.getBoundingClientRect();
  const b = target?.getBoundingClientRect();
  return {
    view: card.dataset.view.split(',')[2], inline: card.classList.contains('coach-inline'),
    covers: Boolean(b) && b.bottom > a.top + 1 && b.top < a.bottom - 1 && b.right > a.left + 1 && b.left < a.right - 1,
    targetHeight: b?.height ?? 0, wide: document.documentElement.scrollWidth > innerWidth,
  };
});
const startLesson = async (page, go, id) => {
  await go('#guide', 'วิธีใช้');
  await page.locator(`#lesson-${id} summary`).click();
  await page.locator(`#lesson-${id} [data-tour="start"]`).click();
};
const posts = (page) => {
  const seen = [];
  page.on('request', (request) => {
    if (request.method() !== 'POST') return;
    const url = new URL(request.url());
    if (url.pathname === '/__demo') return;
    // Asking what a delete would affect changes nothing.
    if (url.pathname === '/api/trash/delete' && JSON.parse(request.postData()).preview === true) return;
    const key = url.pathname === '/api/preferences' ? JSON.parse(request.postData()).key : '';
    if (key !== 'tour') seen.push(url.pathname);
  });
  return seen;
};

// Follows one lesson the way a person would: press the target when told to, otherwise go on.
async function walk(page) {
  const views = [];
  for (let guard = 0; guard < 8; guard += 1) {
    await settled(page);
    const now = await coachState(page);
    const step = await page.evaluate(() => tour.lesson.steps[tour.index]);
    const index = await page.evaluate(() => tour.index);
    views.push(now.view);
    assert.equal(now.wide, false, `step ${index + 1} scrolls sideways`);
    if (!now.inline && now.targetHeight && now.targetHeight < 200) assert.equal(now.covers, false, `step ${index + 1} covers its target`);
    if (step.click && now.view === 'found') await page.locator('.tour-target').first().click();
    else if (step.change && now.view === 'found') await page.locator('.tour-target').first().selectOption({ index: 1 });
    else await page.locator('#coach [data-tour="next"]').click();
    await page.waitForFunction((n) => !tour || tour.index !== n, index);
    if (!await page.evaluate(() => Boolean(tour))) return views;
  }
  throw new Error('lesson did not finish');
}

test('an empty team shows no demo controls, sample names or invented numbers for any role', async (t) => {
  const { page, go } = await open(t, 1440, 900, {}, empty);
  for (const role of ['member', 'lead', 'admin']) {
    await asRole(page, role);
    for (const hash of ['#overview', '#knowledge', '#aar', '#my-knowledge', '#community', '#calendar', '#ctc', '#ndp', '#skills',
      '#learning', '#help', '#leaderboard', '#notifications', '#members', '#profile', '#guide']) {
      await go(hash);
      await page.waitForFunction(() => !document.querySelector('main [role="status"]')?.textContent.startsWith('กำลัง'));
      const text = await page.locator('body').textContent();
      assert.doesNotMatch(text, /ข้อมูลทดลอง|บัญชีทดลอง|มินตรา|ภัทร นที|นที วัฒน์|Atlas|Sora Operations|Lumen|dbt สำหรับ/, `${role} ${hash}`);
      assert.equal(await page.locator('#demo-role').count(), 0);
    }
  }
  for (const [hash, message] of [['#skills', 'ยังไม่มีหัวข้อทักษะ'], ['#ctc', 'ยังไม่มีไซต์ในทีม'], ['#community', 'ยังไม่มีกระทู้']]) {
    await go(hash);
    await page.getByRole('main').getByText(message).first().waitFor();
  }
  await go('#overview', 'ภาพรวมทีม');
  await page.getByText('ยังไม่มีอัปเดตไซต์').waitFor();
  await page.getByRole('button', { name: 'ตั้งกระทู้แรก' }).waitFor();
  await page.getByRole('button', { name: 'เสนอทักษะแรก' }).waitFor();
});

test('an empty team says nothing is there yet, not that a filter hid it, and offers the first step', async (t) => {
  const { page, go } = await open(t, 1440, 900, {}, empty);
  const main = page.getByRole('main');
  const loaded = () => page.waitForFunction(() => !document.querySelector('main [role="status"]')?.textContent.startsWith('กำลัง'));
  await asRole(page, 'member');
  await go('#ctc');
  await main.locator('.empty-action').getByRole('button', { name: 'เพิ่มไซต์' }).waitFor();
  for (const role of ['lead', 'admin']) {
    await asRole(page, role);
    for (const view of ['sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files']) {
      await go('#admin?view=' + view);
      await main.getByText('ยังไม่มีรายการ', { exact: true }).waitFor();
      assert.equal(await main.getByText('ตรงกับตัวกรอง').count(), 0, `${role} ${view}`);
    }
    await go('#admin?view=sites&q=zzz');
    await main.getByText('ไม่พบรายการที่ตรงกับตัวกรอง').waitFor();
    for (const hash of ['#admin', '#trash']) {
      await go(hash);
      await loaded();
      assert.doesNotMatch(await page.locator('body').textContent(), /ข้อมูลทดลอง|บัญชีทดลอง|มินตรา|Atlas|Sora Operations|Lumen/, `${role} ${hash}`);
    }
    await main.getByText('ไม่มีรายการในถังขยะ').waitFor();
  }
  await go('#admin?view=logs');
  await main.getByText('ยังไม่มีเหตุการณ์', { exact: true }).waitFor();
  await go('#admin?view=logs&q=zzz');
  await main.getByText('ไม่พบเหตุการณ์ที่ตรงกับตัวกรอง').waitFor();
});

for (const [width, height] of [[320, 640], [390, 844], [1440, 900]]) {
  test(`a new member sees where to start without scrolling at ${width}px`, async (t) => {
    const { page } = await open(t, width, height, {}, empty);
    const start = page.locator('#first-tasks button').first();
    const box = await start.boundingBox();
    assert.ok(box.y + box.height <= height - (width <= 760 ? 60 : 0), `first task ends at ${Math.round(box.y + box.height)}`);
    await page.getByRole('link', { name: 'สอนฉันทำ' }).waitFor();
    await noPageScroll(page);
    await start.click();
    await settled(page);
    assert.equal((await coachState(page)).covers, false);
    await page.locator('#coach [data-tour="close"]').click();
    await page.reload();
    await heading(page, 'ภาพรวมทีม').waitFor().catch(() => {});
    assert.equal(await page.locator('.welcome-card').count(), 0);
  });
}

test('each role is offered only the lessons it can do', async (t) => {
  const { page, go } = await open(t, 1440, 900, {}, empty);
  for (const [role, extra] of [['member', []], ['lead', ['assign']], ['admin', ['team']]]) {
    await asRole(page, role);
    await go('#guide', 'วิธีใช้');
    const ids = await page.locator('.lesson').evaluateAll((items) => items.map((item) => item.id.replace('lesson-', '')));
    assert.deepEqual(ids.filter((id) => ['assign', 'team'].includes(id)), extra, role);
    assert.equal(ids.length, 13 + extra.length);
  }
});

for (const [role, width] of [['admin', 1440], ['admin', 390], ['lead', 1440], ['member', 390], ['member', 320]]) {
  test(`${role} can walk every lesson at ${width}px and nothing is saved for them`, { timeout: 200000 }, async (t) => {
    const { page, go } = await open(t, width, 844);
    if (role !== 'member') await asRole(page, role);
    const writes = posts(page);
    const ids = await page.evaluate(() => myLessons().map((lesson) => lesson.id));
    const results = {};
    for (const id of ids) {
      await startLesson(page, go, id);
      results[id] = await walk(page);
      await page.evaluate(() => { if (modal.open) modal.close(); });
    }
    assert.deepEqual(writes, []);
    // On a team with content these lessons must find every target: a miss means a selector went stale.
    for (const id of ['start', 'skills', 'calendar', 'portfolio', 'find', 'team', 'share', 'report', 'views'].filter((item) => ids.includes(item))) {
      assert.deepEqual(results[id].filter((view) => view !== 'found'), [], `${id}: ${results[id]}`);
    }
    if (role !== 'lead') assert.deepEqual(results.ctc.filter((view) => view !== 'found'), [], `ctc: ${results.ctc}`);
  });
}

test('every lesson on an empty team explains what is missing and can be finished', { timeout: 200000 }, async (t) => {
  const { page, go } = await open(t, 390, 844, {}, empty);
  for (const role of ['member', 'admin']) {
    await asRole(page, role);
    const writes = posts(page);
    for (const id of await page.evaluate(() => myLessons().map((lesson) => lesson.id))) {
      await startLesson(page, go, id);
      await walk(page);
    }
    assert.deepEqual(writes, []);
  }
});

test('a lesson can be driven by keyboard, stepped back, closed and resumed, without motion', async (t) => {
  const { page, go } = await open(t, 1440, 900, { reducedMotion: 'reduce' }, empty);
  await go('#guide', 'วิธีใช้');
  await page.locator('#lesson-calendar summary').focus();
  await page.keyboard.press('Enter');
  await page.locator('#lesson-calendar [data-tour="start"]').focus();
  await page.keyboard.press('Enter');
  await settled(page);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'เลือกเดือน');
  assert.equal(await page.locator('#coach .baai-mascot').evaluate((element) => getComputedStyle(element).animationName), 'none');
  assert.match(await page.locator('#coach .coach-count').textContent(), /ขั้นที่ 1 จาก 3/);
  await page.locator('#coach [data-tour="next"]').focus();
  await page.keyboard.press('Enter');
  await page.getByText('ขั้นที่ 2 จาก 3').waitFor();
  await page.locator('#coach [data-tour="back"]').click();
  await page.getByText('ขั้นที่ 1 จาก 3').waitFor();
  await page.locator('#coach [data-tour="next"]').click();
  await page.getByText('ขั้นที่ 2 จาก 3').waitFor();
  const hash = await page.evaluate(() => location.hash);
  await page.locator('#coach [data-tour="close"]').click();
  assert.equal(await page.locator('#coach').count(), 0);
  assert.equal(await page.evaluate(() => location.hash), hash, 'closing keeps the page');
  await page.reload();
  await go('#guide', 'วิธีใช้');
  await page.getByRole('button', { name: 'กลับมาเรียนต่อ' }).click();
  await page.getByText('ขั้นที่ 2 จาก 3').waitFor();
});

test('profile, CTC report and NDP result survive a reload', async (t) => {
  const { page, go } = await open(t, 390, 844);
  await go('#profile', 'โปรไฟล์ของฉัน');
  await page.getByLabel('แนะนำตัว').fill('ดูแลรายงานของทีม');
  await page.getByLabel('เรื่องที่ถามฉันได้').fill('Power BI');
  await page.getByRole('button', { name: 'บันทึกโปรไฟล์' }).click();
  await page.getByText('บันทึกโปรไฟล์แล้ว').waitFor();
  await page.reload();
  await heading(page, 'โปรไฟล์ของฉัน').waitFor();
  await page.getByLabel('เรื่องที่ถามฉันได้').waitFor();
  assert.equal(await page.getByLabel('แนะนำตัว').inputValue(), 'ดูแลรายงานของทีม');

  await go('#ctc', 'อัปเดตไซต์ CTC');
  await page.getByRole('button', { name: 'เขียนอัปเดต' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/สถานะงาน/).selectOption('ontrack');
  await dialog.getByLabel(/ความคืบหน้า/).fill('ตรวจข้อมูลรอบนี้ครบแล้ว');
  await dialog.getByLabel(/แผนถัดไป/).fill('ส่งสรุปให้ลูกค้า');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByText('ตรวจข้อมูลรอบนี้ครบแล้ว').first().waitFor();

  await go('#ndp?id=dbt-demo');
  await page.getByRole('button', { name: '+ เพิ่มข้อมูล' }).click();
  await dialog.getByLabel(/ประเภทข้อมูล/).selectOption('result');
  await dialog.getByLabel(/หัวข้อ/).fill('ผลทดลองรอบแรก');
  await dialog.getByRole('button', { name: 'บันทึก' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByText('ผลทดลองรอบแรก').first().waitFor();
});

test('uploads switched off say so and offer a link; the report text names page, time and symptom', async (t) => {
  const { page, go } = await open(t, 390, 844, {}, { empty: true, uploads: 'off' });
  await go('#profile', 'โปรไฟล์ของฉัน');
  await page.getByText('ยังไม่ได้เปิดใช้การอัปโหลดไฟล์').waitFor();
  assert.equal(await page.locator('input[type="file"]').count(), 0);
  await go('#ndp', 'ข้อเสนอ NDP');
  await go('#knowledge');
  await go('#overview', 'ภาพรวมทีม');
  await page.getByRole('link', { name: /แจ้งปัญหา/ }).click();
  await heading(page, 'แจ้งปัญหา').waitFor();
  assert.equal(await page.getByLabel('หน้าที่พบปัญหา').inputValue(), 'overview');
  await page.getByLabel('อาการ').fill('กดบันทึกแล้วค้าง');
  await page.getByRole('button', { name: 'คัดลอกข้อความ' }).click();
  const text = await page.getByLabel('ข้อความสำหรับส่ง').inputValue();
  assert.match(text, /หน้า: ภาพรวม\nเวลา \(ไทย\): \d{4}-\d\d-\d\d \d\d:\d\d\nอาการ: กดบันทึกแล้วค้าง/);
  await noPageScroll(page);
});

test('a failing API says so and offers another try', async (t) => {
  const { page } = await open(t, 390, 844, {}, empty);
  await page.route('**/api/state', (route) => route.fulfill({ status: 503, contentType: 'application/json',
    body: JSON.stringify({ error: 'เชื่อมต่อระบบข้อมูลพนักงานไม่ได้ กรุณารอสักครู่แล้วลองอีกครั้ง', access: 'hub' }) }));
  await page.reload();
  await page.getByRole('alert').filter({ hasText: 'เชื่อมต่อระบบข้อมูลพนักงานไม่ได้' }).waitFor();
  await page.getByText('ถ้าเกิน 15 นาที').waitFor();
  await page.unroute('**/api/state');
  await page.getByRole('button', { name: 'ลองอีกครั้ง' }).click();
  await heading(page, 'ภาพรวมทีม').waitFor();
});

test('the allowed first admin is told to set up the account, not to ask an admin', async (t) => {
  const { page } = await open(t, 390, 844, {}, empty);
  await page.route('**/api/state', (route) => route.fulfill({ status: 403, contentType: 'application/json',
    body: JSON.stringify({ error: 'ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI', access: 'not_member', can_bootstrap: true, identity_subject: 'entra:t:o' }) }));
  await page.reload();
  await page.getByRole('button', { name: 'ตั้งค่าบัญชีผู้ดูแล' }).waitFor();
  assert.equal(await page.getByText('แจ้งรหัสบัญชีนี้กับผู้ดูแล').count(), 0);
  assert.equal(await page.getByText('ส่งรหัสบัญชีด้านล่าง').count(), 0);
});

test('editing site information still opens its own form', async (t) => {
  const { page, go } = await open(t, 390, 844);
  await go('#ctc?site=atlas');
  await page.getByRole('button', { name: 'แก้ข้อมูลไซต์และบริการ' }).click();
  await page.getByRole('dialog').waitFor();
});
