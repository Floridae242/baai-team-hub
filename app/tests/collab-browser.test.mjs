// The acceptance journeys in a real browser, on a phone and a desktop width.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRole, day, heading, noPageScroll, open, post } from './support/app.mjs';

const dialog = (page) => page.getByRole('dialog');
const save = async (page) => {
  await dialog(page).getByRole('button', { name: 'บันทึก', exact: true }).click();
  await dialog(page).waitFor({ state: 'hidden' });
  const close = page.getByRole('button', { name: 'ปิดข้อความแจ้งเตือน' });
  if (await close.count()) await close.click();
};
const button = (page, name) => page.getByRole('button', { name, exact: true });
const space = (page) => page.getByRole('region', { name: 'พื้นที่ทำงานของทีม' });
const tab = (page, name) => space(page).getByRole('navigation', { name: 'ส่วนของหัวข้อ' }).getByRole('link', { name: new RegExp('^' + name) });

for (const [width, height] of [[390, 844], [1440, 900]]) {
  test(`site update, mention, notification and reply at ${width}px`, async (t) => {
    const { page, go } = await open(t, width, height);
    await changeRole(page, 'colleague');
    await go('#ctc?site=atlas', 'อัปเดตไซต์ CTC');
    await space(page).waitFor();

    await button(page, '+ เพิ่มข้อมูล').click();
    await dialog(page).getByLabel('ประเภทข้อมูล').selectOption('issue');
    await dialog(page).getByLabel('หัวข้อ').fill('ยอดสาขาไม่ตรง <b>x</b>');
    await dialog(page).getByLabel('ผลกระทบ').fill('รายงานช้า');
    await dialog(page).getByLabel('เลือกไฟล์จากเครื่อง').setInputFiles({ name: 'หลักฐาน.txt', mimeType: 'text/plain', buffer: Buffer.from('log') });
    await dialog(page).getByText('พร้อมบันทึก').waitFor();
    await noPageScroll(page);
    await save(page);
    const card = page.locator('.topic-card.is-target');
    await card.waitFor();
    assert.match(await card.innerText(), /ยอดสาขาไม่ตรง <b>x<\/b>[\s\S]*รายงานช้า[\s\S]*หลักฐาน\.txt[\s\S]*ภัทร นที/);

    await tab(page, 'การสนทนา').click();
    await button(page, 'เขียนความคิดเห็น').click();
    await dialog(page).getByLabel('@ กล่าวถึงเพื่อนร่วมทีม').selectOption({ label: 'มินตรา ใจดี' });
    await dialog(page).getByLabel('ความคิดเห็น *').pressSequentially('ช่วยตรวจหน่อย');
    await save(page);
    await page.locator('.topic-comment.is-target').waitFor();

    await changeRole(page, 'member');
    await page.getByRole('link', { name: 'การแจ้งเตือน ยังไม่อ่าน 1 รายการ' }).click();
    await heading(page, 'การแจ้งเตือน').waitFor();
    await noPageScroll(page);
    await page.getByRole('link', { name: /ภัทร นที กล่าวถึงคุณ/ }).click();
    const target = page.locator('.topic-comment.is-target');
    await target.waitFor();
    assert.match(await target.innerText(), /@มินตรา ใจดี ช่วยตรวจหน่อย/);
    await page.getByRole('link', { name: 'การแจ้งเตือน ยังไม่อ่าน 0 รายการ' }).waitFor();

    await target.getByRole('button', { name: 'ตอบกลับ' }).click();
    await dialog(page).getByLabel('คำตอบ *').fill('ดูให้แล้ว');
    await dialog(page).getByLabel('เลือกไฟล์จากเครื่อง').setInputFiles({ name: 'ผลตรวจ.txt', mimeType: 'text/plain', buffer: Buffer.from('ok') });
    await dialog(page).getByText('พร้อมบันทึก').waitFor();
    await noPageScroll(page);
    await save(page);
    await page.locator('.topic-reply.is-target').getByText('ดูให้แล้ว').waitFor();
    await page.locator('.topic-reply.is-target').getByText('ผลตรวจ.txt').first().waitFor();
    await noPageScroll(page);

    await changeRole(page, 'colleague');
    await go('#notifications', 'การแจ้งเตือน');
    await page.getByRole('link', { name: /มินตรา ใจดี ตอบความคิดเห็นของคุณ/ }).waitFor();
  });
}

test('another person edits a shared entry; a save made on old data keeps both and asks first', async (t) => {
  const { page, go } = await open(t, 390);
  const { id } = await post(page, '/api/topics/site/atlas/entries', { type: 'note', title: 'บันทึกเดิม', request_key: 'a' });
  await changeRole(page, 'colleague');
  await go('#ctc?site=atlas&section=updates', 'อัปเดตไซต์ CTC');
  await button(page, 'แก้ไข').click();
  await dialog(page).getByLabel('หัวข้อ *').fill('ฉบับของภัทร');
  const version = await dialog(page).locator('[name="version"]').inputValue();
  await post(page, '/api/entries/' + id, { title: 'ฉบับที่มาก่อน', version, status: 'open' });
  await button(page, 'บันทึก').click();
  await dialog(page).getByText('มีคนบันทึกก่อนคุณ').waitFor();
  assert.match(await dialog(page).locator('.latest-version').innerText(), /ฉบับที่มาก่อน/);
  assert.equal(await dialog(page).getByLabel('หัวข้อ *').inputValue(), 'ฉบับของภัทร');
  await save(page);
  await page.getByRole('heading', { name: 'ฉบับของภัทร' }).waitFor();
  await page.getByText('Timeline และประวัติการแก้ไข').click();
  assert.ok(await page.getByText(/แก้ไขหัวข้อย่อย|แก้ไขบันทึก|แก้ไข/).count());
});

test('member proposes a skill, a colleague adds a case and the lead confirms it into the calendar', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#skills', 'ทักษะที่ทีมต้องการ');
  await button(page, 'เสนอทักษะที่ทีมต้องการ').click();
  await dialog(page).getByLabel('ชื่อทักษะ *').fill('Power BI DAX');
  await dialog(page).getByLabel('ชื่อทักษะ *').press('Tab');
  await dialog(page).getByText('มีหัวข้อชื่อใกล้เคียง').waitFor();
  await dialog(page).getByLabel('ชื่อทักษะ *').fill('งานอ่านเอกสาร OCR');
  await dialog(page).getByLabel('ระดับความต้องการ *').selectOption('medium');
  await dialog(page).getByLabel('คาดว่าเริ่มใช้ *').fill(day(2));
  await dialog(page).getByLabel('ถึง *').fill(day(4));
  await save(page);
  await page.getByText('เสนอแล้ว').first().waitFor();
  const url = await page.evaluate(() => location.hash);

  await changeRole(page, 'colleague');
  await go(url);
  await button(page, '+ เพิ่มข้อมูล').click();
  await dialog(page).getByLabel('ประเภทข้อมูล').selectOption('example');
  await dialog(page).getByLabel('หัวข้อ *').fill('ใบแจ้งหนี้สแกน');
  await save(page);
  await page.getByRole('heading', { name: 'ใบแจ้งหนี้สแกน' }).waitFor();

  await go(`#calendar?scope=team&mode=agenda&kind=skill&month=${day(2).slice(0, 7)}`, 'ปฏิทินงาน');
  assert.equal(await page.getByRole('button', { name: /งานอ่านเอกสาร OCR/ }).count(), 0);
  await changeRole(page, 'lead');
  await go(url);
  await button(page, 'ยืนยันช่วงใช้จริง').click();
  await save(page);
  await page.getByText('ยืนยันแล้ว').first().waitFor();
  await go(`#calendar?scope=team&mode=agenda&kind=skill&month=${day(2).slice(0, 7)}`, 'ปฏิทินงาน');
  await page.getByRole('button', { name: /งานอ่านเอกสาร OCR/ }).first().waitFor();
});

test('changing owner and date moves the work in the calendar by person, and back keeps the filters', async (t) => {
  const { page, go } = await open(t, 390);
  const { id } = await post(page, '/api/topics/ndp/dbt-demo/entries', { type: 'task', title: 'ลองชุดทดสอบ', request_key: 'a' });
  await changeRole(page, 'lead');
  await go('#ndp?id=dbt-demo&section=updates', 'ข้อเสนอ NDP');
  await button(page, 'แก้ไข').click();
  await dialog(page).getByLabel('ผู้รับผิดชอบ').selectOption('demo-colleague');
  await dialog(page).getByLabel('วันติดตาม').fill(day(2));
  await save(page);
  const month = day(2).slice(0, 7);
  await go(`#calendar?mode=agenda&scope=members&month=${month}`, 'ปฏิทินงาน');
  await page.getByRole('checkbox', { name: 'ภัทร นที' }).check();
  const event = page.getByRole('button', { name: /งานติดตาม · ลองชุดทดสอบ/ });
  await event.waitFor();
  await noPageScroll(page);
  const filtered = await page.evaluate(() => location.hash);
  await event.click();
  await dialog(page).getByRole('link', { name: 'เปิดรายการต้นทาง' }).click();
  await page.locator('#e-' + id).waitFor();
  await page.goBack();
  await heading(page, 'ปฏิทินงาน').waitFor();
  assert.equal(await page.evaluate(() => location.hash), filtered);
  await page.getByRole('checkbox', { name: 'ภัทร นที' }).uncheck();
  await page.getByRole('checkbox', { name: 'มินตรา ใจดี' }).check();
  await page.getByRole('checkbox', { name: 'มินตรา ใจดี', checked: true }).waitFor();
  assert.equal(await event.count(), 0);
  await changeRole(page, 'colleague');
  await go('#overview', 'ภาพรวมทีม');
  await page.getByRole('link', { name: /งานติดตาม · ลองชุดทดสอบ/ }).waitFor();
});

test('everyone is on the leaderboard, and a colleague portfolio opens without private records', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#leaderboard', 'อันดับการแบ่งปัน');
  await page.getByRole('heading', { name: 'สมาชิกทุกคนในทีม' }).waitFor();
  const rows = page.locator('.rank-list li');
  assert.equal(await rows.count(), 4);
  assert.ok(await page.getByText('ยังไม่มีคะแนนในรอบนี้').count());
  await page.getByLabel('ค้นหาชื่อสมาชิก').fill('ภัทร');
  assert.equal(await page.locator('.rank-list li:visible').count(), 1);
  await button(page, 'ไปที่ชื่อฉัน').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'board-mine');
  await noPageScroll(page);

  const requests = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await rows.getByRole('link', { name: 'ภัทร นที' }).click();
  await page.getByRole('region', { name: 'พอร์ตของ ภัทร นที' }).waitFor();
  await button(page, 'ขอคำปรึกษา').waitFor();
  assert.equal(await page.getByText('เปิด Timeline').count(), 0);
  assert.deepEqual(requests.filter((path) => path.startsWith('/api/learning')), []);
  await noPageScroll(page);

  await go('#members', 'สมาชิกและพอร์ต');
  await page.getByRole('link', { name: 'เปิดพอร์ต' }).first().waitFor();
  assert.equal(await page.getByRole('link', { name: 'เปิดพอร์ต' }).count(), 4);
});

test('a link to another team\'s site, proposal or skill shows nothing of it', async (t) => {
  const { page, go } = await open(t, 390);
  for (const [hash, kind, id] of [['#ctc?site=other-site', 'site', 'other-site'], ['#ndp?id=other-proposal', 'ndp', 'other-proposal'],
    ['#skills?id=other-demand', 'skill', 'other-demand']]) {
    await go(hash);
    await page.waitForLoadState('networkidle');
    const text = await page.locator('body').innerText();
    assert.doesNotMatch(text, /Confidential|Other tenant|Other team|PRIVATE/);
    assert.equal(await page.locator('.topic-card, .topic-comment').count(), 0);
    assert.equal(await page.getByRole('button', { name: '+ เพิ่มข้อมูล' }).count(), 0);
    assert.equal(await page.evaluate(async (path) => (await fetch(path)).status, `/api/topics/${kind}/${id}`), 404);
  }
});

test('a late similar-name answer does not replace the one for the newer name', async (t) => {
  const { page, go } = await open(t, 390);
  await go('#skills', 'ทักษะที่ทีมต้องการ');
  const held = [];
  await page.route('**/api/skills-similar*', (route) => held.push(route));
  await button(page, 'เสนอทักษะที่ทีมต้องการ').click();
  const name = dialog(page).getByLabel('ชื่อทักษะ *');
  for (const title of ['ชื่อเก่า', 'ชื่อใหม่']) {
    await name.fill(title);
    await name.press('Tab');
  }
  const answer = (title) => ({ json: { similar: [{ id: title, title: 'คำตอบของ' + title, starts_on: day(1), ends_on: day(2) }] } });
  await held[1].fulfill(answer('ชื่อใหม่'));
  await dialog(page).getByText('คำตอบของชื่อใหม่').waitFor();
  const late = page.waitForResponse((response) => response.url().includes('skills-similar'));
  await held[0].fulfill(answer('ชื่อเก่า'));
  await (await late).finished();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)));
  assert.equal(await dialog(page).getByText('คำตอบของชื่อเก่า').count(), 0);
});
