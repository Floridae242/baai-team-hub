// Walks every page as every local role at two widths, records each control a person can meet, and writes
// docs/guide-coverage.md. Takes about five minutes: `npm run build && npm run guide:coverage`.
import { after, test } from 'node:test';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { changeRole, open } from '../tests/support/app.mjs';
import { sources } from './sources.mjs';

const observed = [];

const routes = ['overview', 'overview?settings=1', 'knowledge', 'aar', 'my-knowledge', 'knowledge?saved=1', 'knowledge?status=archived',
  'community', 'calendar', 'calendar?scope=members', 'calendar?mode=agenda', 'ctc', 'ctc?tab=history', 'ndp', 'skills', 'skills?tab=ready',
  'learning', 'learning?tab=timeline', 'learning?tab=monthly', 'learning?edit=1', 'help', 'help?tab=inbox', 'help?tab=sent', 'leaderboard',
  'trash', 'trash?scope=team', 'profile', 'guide', 'notifications', 'members', 'report', 'admin',
  ...['members', 'sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files', 'portfolios', 'schedule',
    'audit', 'system', 'team', 'logs'].map((view) => 'admin?view=' + view)];

const read = () => {
  const modal = document.getElementById('modal');
  const root = modal.open ? modal : document.body;
  const name = (el) => (el.getAttribute('aria-label') || (el.labels?.[0]?.firstChild?.textContent) ||
    (el.matches('input,select,textarea') ? el.getAttribute('placeholder') || el.name || el.id : el.innerText || el.textContent) ||
    el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 70);
  return [...root.querySelectorAll('button,a[href],summary,input:not([type=hidden]),select,textarea,[data-action],[role=button]')]
    .filter((el) => !el.closest('#coach, .help-topic, .lesson'))
    .map((el) => ({ name: name(el), tag: el.tagName.toLowerCase() + (el.type && el.tagName === 'INPUT' ? ':' + el.type : ''),
      area: el.closest('dialog') ? 'dialog:' + (modal.querySelector('h2')?.textContent || '') : el.closest('.sidebar') ? 'menu' :
        el.closest('.topbar') ? 'topbar' : el.closest('.panel')?.querySelector('h2')?.textContent.trim() || 'page',
      data: Object.fromEntries(Object.entries(el.dataset).filter(([k]) => !['id', 'name', 'status', 'event'].includes(k) || k === 'name')),
      href: el.getAttribute('href') || '', visible: !!el.getClientRects().length, disabled: !!el.disabled }));
};

async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(150);
}

for (const width of [1440, 390]) for (const role of ['admin', 'lead', 'member', 'colleague']) {
  test(`${role} ${width}`, { timeout: 600000 }, async (t) => {
    const { page, go } = await open(t, width);
    page.on('dialog', (d) => d.dismiss());
    if ((await page.locator('#demo-role').inputValue()) !== role) await changeRole(page, role);
    const out = [];
    const seen = new Set();
    // The same button opens a different form on another page.
    const keyOf = (where, action) => where.split(/[?\s]/)[0] + ':' + action;
    const record = async (where) => out.push({ where, controls: await page.evaluate(read) });
    const visit = async (hash) => {
      await go('#' + hash);
      await settle(page);
      await record(hash.replace(/id=[^&]+/, 'id=*'));
    };
    const dialogs = async (where) => {
      const actions = await page.evaluate(() => [...new Set([...document.querySelectorAll('#app [data-action]')]
        .filter((el) => el.getClientRects().length).map((el) => el.dataset.action))]);
      for (const action of actions) {
        if (seen.has(keyOf(where, action)) || ['nav-more', 'logout', 'demo-admin', 'render', 'retry'].includes(action)) continue;
        const target = page.locator(`#app [data-action="${action}"]:visible`).first();
        if (!await target.count()) continue;
        await target.click({ timeout: 2000 }).catch(() => {});
        await settle(page);
        if (await page.evaluate(() => document.getElementById('modal').open)) {
          seen.add(keyOf(where, action));
          await record(`${where} → [${action}]`);
          await page.evaluate(() => document.getElementById('modal').close());
        }
        await go('#' + where.replace('id=*', ''));
      }
    };
    const details = [];
    for (const route of routes) {
      await visit(route);
      const links = await page.evaluate(() => [...document.querySelectorAll('#app .content a[href^="#"]')]
        .map((a) => a.getAttribute('href').slice(1)).filter((h) => /[?&](id|member|site)=/.test(h)));
      const firsts = new Map();
      for (const link of links) {
        const key = link.replace(/=[^&]+/g, '=*');
        if (!firsts.has(key)) firsts.set(key, link);
      }
      details.push(...firsts);
      await dialogs(route);
      for (const summary of await page.locator('#app .content details > summary:visible').all().catch(() => [])) {
        await summary.click({ timeout: 1000 }).catch(() => {});
      }
      await record(route + ' (opened sections)');
    }
    const done = new Set();
    for (const [key, link] of details) {
      if (done.has(key)) continue;
      done.add(key);
      await go('#' + link);
      await settle(page);
      for (const summary of await page.locator('#app .content details > summary:visible').all().catch(() => [])) {
        await summary.click({ timeout: 1000 }).catch(() => {});
      }
      await record(key);
      const tabs = await page.evaluate(() => [...document.querySelectorAll('#app .content a[href*="section="]')].map((a) => a.getAttribute('href').slice(1)));
      const actions = await page.evaluate(() => [...new Set([...document.querySelectorAll('#app [data-action]')]
        .filter((el) => el.getClientRects().length).map((el) => el.dataset.action))]);
      for (const action of actions) {
        if (seen.has(keyOf(key, action)) || ['nav-more', 'logout', 'demo-admin', 'render', 'retry'].includes(action)) continue;
        await go('#' + link);
        await settle(page);
        const target = page.locator(`#app [data-action="${action}"]:visible`).first();
        if (!await target.count()) continue;
        await target.click({ timeout: 2000 }).catch(() => {});
        await settle(page);
        if (await page.evaluate(() => document.getElementById('modal').open)) {
          seen.add(keyOf(key, action));
          await record(`${key} → [${action}]`);
          await page.evaluate(() => document.getElementById('modal').close());
        }
      }
      for (const tab of tabs) {
        await go('#' + tab);
        await settle(page);
        await record(tab.replace(/id=[^&]+/, 'id=*').replace(/site=[^&]+/, 'site=*'));
      }
    }
    // Buttons that are not data-action: Admin Center commands, logs, calendar entries and attachment rows.
    const close = () => page.evaluate(() => { const modal = document.getElementById('modal'); if (modal.open) modal.close(); });
    const opens = async (where, selector, then) => {
      const target = page.locator(selector).first();
      if (!await target.isVisible().catch(() => false)) return;
      await target.click({ timeout: 2000 }).catch(() => {});
      await settle(page);
      await record(where);
      if (then) { await then().catch(() => {}); await settle(page); await record(where + ' (next step)'); }
      await close();
    };
    if (['admin', 'lead'].includes(role)) {
      const commands = new Set();
      for (const view of ['members', 'sites', 'periods', 'proposals', 'skills', 'knowledge', 'community', 'portfolios']) {
        const hash = 'admin?view=' + view;
        await visit(hash);
        const names = await page.evaluate(() => [...new Set([...document.querySelectorAll('#app [data-adm="act"]')].map((el) => el.dataset.name))]);
        for (const name of names) {
          if (commands.has(name)) continue;
          commands.add(name);
          await go('#' + hash);
          await settle(page);
          // Asking for the effect changes nothing; nothing is confirmed.
          await opens(`${hash} → [${name}]`, `#app [data-adm="act"][data-name="${name}"]`, async () => {
            const reason = page.locator('#modal textarea[name="reason"]');
            if (await reason.count()) await reason.fill('ตรวจคู่มือ');
            for (const choice of await page.locator('#modal select[required]').all()) await choice.selectOption({ index: 1 });
            await page.locator('#modal button:has-text("ดูผลกระทบ")').click({ timeout: 2000 });
          });
        }
        await go('#' + hash);
        await settle(page);
        await opens(hash + ' → [export]', '#app [data-adm="export"]', () => page.locator('#modal button[type=submit]').click({ timeout: 2000 }));
      }
      await visit('admin?view=logs');
      await opens('admin?view=logs → [detail]', '#app [data-log="open"]');
      await opens('admin?view=logs → [note]', '#app [data-log="note"]');
    }
    await go('#calendar?mode=agenda');
    await settle(page);
    const kinds = await page.locator('#app .cal-event:visible').count();
    for (let index = 0; index < Math.min(kinds, 6); index += 1) {
      await go('#calendar?mode=agenda');
      await settle(page);
      await opens('calendar → [event ' + index + ']', `#app .cal-event:visible >> nth=${index}`);
    }
    for (const post of ['knowledge', 'aar', 'my-knowledge']) {
      await go('#' + post);
      await settle(page);
      await opens(post + ' → [view-settings]', '#app [data-action="view-settings"]');
    }
    await go('#knowledge');
    await settle(page);
    await opens('knowledge → [attachment row]', '#app [data-action="knowledge-write"]', async () => {
      await page.locator('#modal summary').first().click({ timeout: 1000 }).catch(() => {});
    });
    await go('#learning');
    await settle(page);
    await opens('learning → [attachment row]', '#app [data-action="portfolio-card"]', async () => {
      await page.locator('#modal [data-evidence-editor] input[type=url]').fill('https://example.com/a');
      await page.locator('#modal [data-ev="link"]').click({ timeout: 2000 });
    });
    observed.push({ role, width, views: out });
  });
}

// ---- The table ----
const read_ = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const ui = sources('uat').ui;
const { topics, pageNames } = vm.runInNewContext(ui.filter((file) => file.includes('ui/guide/topics-')).map(read_).join('\n') +
  '\n({ topics: guideTopics, pageNames: guidePageNames })', {});
// A page moved to React is looked up there first, but only for that page's own articles.
const react = readdirSync(new URL('../web/', import.meta.url), { recursive: true }).filter((file) => file.endsWith('.tsx')).map((file) => 'web/' + file);
const lines_ = (files) => files.map((file) => [file, read_(file).split('\n')]);
const screens = lines_(ui.filter((file) => !/ui\/guide\/(topics-|lessons)/.test(file)));
const screensOf = (page) => [...lines_(react.filter((file) => file.startsWith(`web/${page}/`))), ...screens];
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const matcher = (name) => new RegExp('^' + name.split('*').map(escapeRe).join('.*') + '$');
const roleNames = { admin: 'ผู้ดูแล', lead: 'หัวหน้าทีม', member: 'สมาชิก', colleague: 'เพื่อนสมาชิก' };
const whoNames = { manager: 'หัวหน้าทีม ผู้ดูแล', admin: 'ผู้ดูแล', lead: 'หัวหน้าทีม' };

const pageOf = (where) => {
  const [route] = where.split(' ');
  const page = route.split('?')[0];
  if (route.startsWith('overview?settings')) return 'settings';
  return ['aar', 'my-knowledge'].includes(page) ? 'knowledge' : page;
};
const sourceOf = (name, topic) => {
  const literal = name.split('*').sort((a, b) => b.length - a.length)[0].trim();
  if (!literal) return '';
  const e = escapeRe(literal);
  // Written as a label: right after a quote or tag end, or right before one.
  const asLabel = new RegExp(`['">\`]\\s*(\\+ |— |[0-9]+ )?${e}|${e}[^'"<\`\\n]{0,3}['"<\`]`);
  const hooks = (topic.hooks ?? '').split(' ').filter(Boolean).map((hook) => hook.slice(hook.indexOf(':') + 1));
  const found = [];
  for (const [file, lines] of screensOf(topic.page)) {
    lines.forEach((text, line) => {
      if (asLabel.test(text)) found.push({ at: `\`${file}:${line + 1}\``, hooked: hooks.some((hook) => text.includes(`'${hook}'`) || text.includes(`"${hook}"`)) });
    });
  }
  const best = found.find((item) => item.hooked) ?? found[0];
  if (!best) return 'ข้อความประกอบจากข้อมูล';
  return best.at + (!best.hooked && found.length > 1 ? ` (ข้อความนี้มี ${found.length} ที่)` : '');
};

// A label that only a real sign-in or a UAT setting can show.
const needsUat = new Set(['sign-in', 'access-denied', 'logout', 'cm-stats']);
const testFiles = readdirSync(new URL('../tests/', import.meta.url)).filter((file) => file.endsWith('.test.mjs') && !file.startsWith('guide'))
  .map((file) => [file, read_('tests/' + file)]);

// Which of the app's own words are never a button: record titles, people and the demo account switch.
const ignored = (control) => control.name === 'บัญชีทดลอง' ||
  (control.tag === 'a' && /[?&](id|member|site|tag|author)=/.test(control.href) && !Object.keys(control.data).length);

after(() => {
  if (observed.length !== 8) return;
  const rows = new Map();
  const unnamed = new Set();
  const people = new Set(['นที วัฒน์', 'ภัทร นที', 'มินตรา ใจดี', 'ผู้ดูแลทดลอง']);
  for (const topic of topics) for (const name of topic.buttons.split('|')) {
    rows.set(`${topic.page}|${name}`, { page: topic.page, name, topic, seen: new Set(), places: new Set() });
  }
  for (const { role, width, views } of observed) for (const view of views) for (const control of view.controls) {
    if (!control.visible || ignored(control)) continue;
    const name = control.name.trim().replace(/\*/g, '').trim();
    if (!name || people.has(name) || /^(input|select|textarea)/.test(control.tag) && /^[a-z_]+$/.test(name)) continue;
    const page = ['menu', 'topbar'].includes(control.area) ? 'common' : pageOf(view.where);
    const hits = [...rows.values()].filter((row) => matcher(row.name).test(name));
    const row = hits.find((item) => item.page === page) ?? hits.find((item) => item.page === 'space') ??
      hits.find((item) => item.page === 'common') ?? hits[0];
    if (!row) { unnamed.add(`${view.where}: ${name} (${control.tag})`); continue; }
    row.seen.add(`${roleNames[role]} ${width}`);
    row.places.add(view.where.replace(' (opened sections)', ''));
  }
  const cell = (text) => String(text ?? '').replaceAll('|', '\\|');
  const seenBy = (row) => {
    if (!row.seen.size) {
      if (needsUat.has(row.topic.id)) return 'ต้องตรวจบน UAT (ใช้บัญชีจริงหรือการตั้งค่าของ UAT)';
      const literal = row.name.split('*')[0].trim();
      const named = literal.length > 3 && testFiles.find(([, text]) => text.includes(`'${literal}'`));
      return 'ไม่พบในการสำรวจ: ต้องมีสถานะหรือข้อมูลเฉพาะ' + (named ? ` · มีเทสต์อ้างชื่อนี้ \`tests/${named[0]}\`` : ' · ยังไม่ได้ยืนยันบนจอ');
    }
    const roles = [...new Set([...row.seen].map((item) => item.replace(/ \d+$/, '')))];
    const widths = [...new Set([...row.seen].map((item) => item.match(/\d+$/)[0]))].sort();
    return `เห็นบนเว็บ local: ${roles.join(', ')} · จอ ${widths.join(', ')}`;
  };
  const all = [...rows.values()];
  const out = ['# ตารางความครอบคลุมคู่มือ', '',
    'สร้างด้วย `npm run guide:coverage` จากหน้าเว็บ local (ข้อมูลทดลอง 4 บัญชี จอ 1440 และ 390) ห้ามแก้ด้วยมือ', '',
    '- “เห็นบนเว็บ local” หมายถึงพบปุ่มบนหน้าจอ ไม่ได้ยืนยันว่ากดครบทุกผลลัพธ์',
    '- **ยังไม่มีแถวใดยืนยันบน UAT** (บัญชี Microsoft จริง ฐาน PostgreSQL และการตั้งค่าอัปโหลด/CM ของ UAT)',
    '- ปุ่มเฉพาะ local/test (ตัวเลือก “บัญชีทดลอง” ปุ่มเข้าด้วยบัญชีทดลอง/Google) อยู่ใน `ui/core/modes-dev.js` ไม่อยู่ใน build UAT และไม่อยู่ในคู่มือผู้ใช้',
    '- ชื่อที่มี `*` คือส่วนที่เปลี่ยนตามข้อมูล', '',
    `รวม ${all.length} แถว · เห็นบนเว็บ ${all.filter((row) => row.seen.size).length} · ไม่พบในการสำรวจ ${all.filter((row) => !row.seen.size).length}`, ''];
  for (const [page, title] of Object.entries(pageNames)) {
    const own = all.filter((row) => row.page === page);
    if (!own.length) continue;
    out.push(`## ${title}`, '', '| ปุ่ม ช่อง หรือลิงก์ | หน้า/สถานะที่พบ | บทคู่มือ | ซอร์ส | การตรวจ |', '|---|---|---|---|---|');
    for (const row of own) {
      const places = [...row.places];
      out.push(`| ${cell(row.name)} | ${cell(places.slice(0, 3).join('; '))}${places.length > 3 ? ` (+${places.length - 3})` : ''} | [${cell(row.topic.title)}](#บทความ) \`${row.topic.id}\` | ${sourceOf(row.name, row.topic)} | ${seenBy(row)} |`);
    }
    out.push('');
  }
  out.push('## บทความ', '', 'เปิดในเว็บที่ `#guide?topic=<รหัส>` · ต้นฉบับ `ui/guide/topics-*.js`', '',
    '| รหัส | ทำอะไร | ผลหลังทำ | เงื่อนไข และเหตุที่ปุ่มไม่แสดง | ใครทำได้ |', '|---|---|---|---|---|');
  for (const topic of topics) {
    out.push(`| \`${topic.id}\` | ${cell(topic.title)} | ${cell(topic.after)} | ${cell(topic.missing)} | ${whoNames[topic.who] ?? 'ทุกบทบาทตามเงื่อนไข'} |`);
  }
  out.push('', '## ข้อความบนจอที่ยังไม่มีบทความรองรับ', '',
    unnamed.size ? [...unnamed].map((item) => '- ' + item).join('\n') : 'ไม่มี', '');
  writeFileSync(new URL('../docs/guide-coverage.md', import.meta.url), out.join('\n'));
});
