// The React calendar next to the old one: the same events, the same page, the same behaviour.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRole, day, heading, open, post } from './support/app.mjs';

const month = (offset) => day(offset).slice(0, 7);

// One entry of every kind, a day with more than fits, skill periods that overlap and cross weeks.
async function seed(page) {
  await changeRole(page, 'admin');
  const state = await page.evaluate(async () => (await fetch('/api/state')).json());
  for (let n = 1; n <= 4; n += 1) {
    await post(page, '/api/skills', { site_id: n === 1 ? '' : state.sites[0].id, title: `ซ้อนช่วง ${n}`, description: 'ข้อมูลทดสอบ',
      priority: 'low', starts_on: day(1), ends_on: day(n * 3), status: 'open' });
  }
  for (let n = 1; n <= 5; n += 1) {
    await post(page, '/api/topics/ndp/dbt-demo/entries', { type: 'task', title: `งานซ้อน ${n}`, due_on: day(1), request_key: 'busy' + n,
      owner_id: n < 4 ? 'demo-member' : '' });
  }
  const period = state.periods.find((item) => !item.waived && !item.update_id);
  await post(page, '/api/periods/' + period.id + '/update', { work_status: 'ontrack', summary: 'สมมติ', impact: '', next_action: 'โทรติดตาม',
    followup_owner_id: 'demo-member', followup_on: day(2), version: period.updated_at });
  await changeRole(page, 'member');
  await post(page, '/api/help-requests', { kind: 'consult', recipient_id: 'demo-colleague', title: 'ขอปรึกษา', problem: 'สมมติ',
    due_on: day(3), request_key: 'help' });
  await page.reload();
  await heading(page, 'ภาพรวมทีม').waitFor();
}

// What a person can see and use, element by element, with its place on screen.
const snapshot = (page) => page.evaluate(() => {
  const root = document.querySelector('.content');
  const kept = ['class', 'href', 'aria-label', 'aria-current', 'aria-hidden', 'title', 'data-action', 'data-id', 'data-from', 'data-to',
    'type', 'id', 'for', 'src', 'alt', 'tabindex'];
  return [...root.querySelectorAll('*')].filter((element) => element.id !== 'react-page').map((element) => {
    const box = element.getBoundingClientRect();
    const words = [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('')
      .replace(/\s+/g, ' ').trim();
    return [element.tagName, ...kept.map((name) => element.getAttribute(name) || ''), words,
      element.tagName === 'SELECT' || element.type === 'checkbox' ? `${element.value}:${element.checked ?? ''}` : '',
      [box.x, box.y, box.width, box.height].map(Math.round).join()].join('|');
  });
});

async function show(page, stack, hash) {
  const url = new URL(page.url());
  await page.goto(`${url.origin}/${stack === 'legacy' ? '?ui=legacy' : ''}${hash}`);
  await heading(page, 'ปฏิทินงาน').waitFor();
  assert.equal(await page.locator('[data-stack="react"]').count(), stack === 'legacy' ? 0 : 1, `${stack} ${hash}`);
  await page.evaluate(() => Promise.all([...document.images].map((image) => { image.loading = 'eager'; return image.decode().catch(() => {}); })));
  await page.evaluate(() => scrollTo(0, 0));
}

const views = () => [
  '#calendar',
  `#calendar?mode=month&scope=team&month=${month(1)}`,
  `#calendar?mode=agenda&scope=team&month=${month(1)}`,
  `#calendar?mode=month&scope=team&month=${month(1)}&day=${day(1)}`,
  `#calendar?mode=agenda&scope=mine&kind=task&month=${month(1)}`,
  `#calendar?mode=month&scope=members&who=demo-member,demo-colleague&month=${month(1)}`,
  `#calendar?mode=agenda&scope=members&month=${month(1)}`,
  `#calendar?owner=demo-member&site=atlas&month=${month(1)}`,
  '#calendar?month=2031-01&mode=agenda',
  '#calendar?month=2031-01&mode=month&scope=mine&day=2031-01-05',
  '#calendar?month=2026-13&day=2026-02-31&kind=nothing&site=nowhere&mode=week&scope=all',
];

for (const [width, height, options] of [[1440, 900, {}], [390, 844, {}], [1440, 900, { timezoneId: 'America/New_York' }]]) {
  test(`the React calendar shows what the old one shows at ${width}px${options.timezoneId ? ' in another time zone' : ''}`, { timeout: 280000 }, async (t) => {
    const { page } = await open(t, width, height, options);
    await seed(page);
    let kinds;
    for (const role of options.timezoneId ? ['member'] : ['member', 'lead', 'admin']) {
      if (role !== 'member') {
        await page.goto(new URL(page.url()).origin + '/#overview');
        await changeRole(page, role);
      }
      for (const hash of views()) {
        await show(page, 'legacy', hash);
        const before = await snapshot(page);
        await show(page, 'react', hash);
        assert.deepEqual(await snapshot(page), before, `${role} ${hash}`);
      }
      // The same entries, field by field, as the old model still used by the entry dialog and the home list.
      const [react, old] = await page.evaluate(async () => {
        const url = [...performance.getEntriesByType('resource')].map((entry) => entry.name).find((name) => name.includes('team-hub-react.js'));
        const { buildEvents } = await import(url);
        const words = { reports: labels.reports, priority: labels.priority, helpStatus, helpKinds, entries: entryLabels };
        return [JSON.parse(JSON.stringify(buildEvents(state, words))), JSON.parse(JSON.stringify(workEvents()))];
      });
      assert.deepEqual(react, old, role);
      kinds = new Set(react.map((event) => event.kind));
      if (role === 'member') assert.deepEqual([...kinds].sort(), ['due', 'followup', 'help', 'skill', 'task']);
    }
  });
}

test('filters, focus, Back and the tutorial work on the React calendar', { timeout: 120000 }, async (t) => {
  const { page, go } = await open(t, 390, 700);
  await seed(page);
  await go(`#calendar?mode=agenda&scope=team&month=${month(1)}`, 'ปฏิทินงาน');
  await page.locator('[data-stack="react"] h1').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H1');
  await page.getByRole('combobox', { name: 'ประเภทงาน' }).focus();
  await page.getByRole('combobox', { name: 'ประเภทงาน' }).selectOption('task');
  await page.waitForURL(/kind=task/);
  await page.waitForFunction(() => document.activeElement.id === 'cal-kind');
  await page.getByRole('link', { name: 'ตามสมาชิก' }).click();
  await page.getByRole('checkbox', { name: 'มินตรา ใจดี' }).focus();
  await page.keyboard.press('Space');
  await page.waitForURL(/who=demo-member/);
  await page.waitForFunction(() => document.activeElement.dataset.person === 'demo-member');
  // Back returns to the same place in the list.
  await go(`#calendar?mode=agenda&scope=team&month=${month(1)}`, 'ปฏิทินงาน');
  const place = () => page.evaluate(() => Math.round(scroller().scrollTop));
  await page.evaluate(() => { scroller().scrollTop = 350; });
  const left = await place();
  assert.ok(left > 100);
  await go('#overview', 'ภาพรวมทีม');
  await page.goBack();
  await page.locator('[data-stack="react"] .cal-agenda').waitFor();
  await page.waitForFunction((wanted) => Math.abs(scroller().scrollTop - wanted) < 3, left);
  // The lesson points at the same controls.
  await go('#guide', 'วิธีใช้');
  await page.locator('#lesson-calendar summary').click();
  await page.locator('#lesson-calendar [data-tour="start"]').click();
  await page.locator('[data-stack="react"] #jump-month.tour-target').waitFor();
  await page.locator('#coach [data-tour="next"]').click();
  await page.locator('nav[aria-label="ขอบเขตงาน"].tour-target').waitFor();
  await page.locator('#coach [data-tour="next"]').click();
  await page.locator('[data-stack="react"] .cal-event.tour-target').waitFor();
});

test('a React bundle that does not load leaves the old calendar working', async (t) => {
  const { page, go } = await open(t, 1440, 900, { allowFallback: true });
  await page.route('**/assets/team-hub-react.js*', (route) => route.abort());
  await go('#calendar', 'ปฏิทินงาน');
  await page.getByText('เปิดปฏิทินแบบใหม่ไม่สำเร็จ ใช้แบบเดิมแทน').waitFor();
  assert.equal(await page.locator('[data-stack="react"]').count(), 0);
  await page.getByRole('link', { name: 'เดือนถัดไป' }).click();
  await page.waitForURL(/month=/);
  await heading(page, 'ปฏิทินงาน').waitFor();
});

test('the app setting turns the old calendar back on', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  await page.route('**/api/state', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), legacy_pages: ['calendar'] } });
  });
  await page.reload();
  await heading(page, 'ภาพรวมทีม').waitFor();
  const asked = [];
  page.on('request', (request) => { if (request.url().includes('team-hub-react')) asked.push(request.url()); });
  await go('#calendar', 'ปฏิทินงาน');
  assert.equal(await page.locator('[data-stack="react"]').count(), 0);
  assert.deepEqual(asked, []);
});

test('a lesson keeps keyboard focus while the calendar is still arriving', async (t) => {
  const { page, go } = await open(t, 1440, 900);
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/assets/team-hub-react.js*', async (route) => { await held; await route.continue(); });
  await go('#guide', 'วิธีใช้');
  await page.locator('#lesson-calendar summary').click();
  await page.locator('#lesson-calendar [data-tour="start"]').press('Enter');
  const title = page.locator('#coach h2');
  await page.waitForFunction(() => document.activeElement === document.querySelector('#coach h2'));
  release();
  await page.locator('[data-stack="react"] #jump-month.tour-target').waitFor();
  await page.waitForFunction(() => document.activeElement === document.querySelector('#coach h2'));
  assert.equal(await title.textContent(), 'เลือกเดือน');
});
