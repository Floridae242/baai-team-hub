// Admin Center through the real API: who may, what changes, what is recorded and what stays hidden.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { BAAI, seedDemoCommunity, seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
async function setup(t, env = {}) {
  const db = await testDB(t);
  await seedDemoCommunity(db);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  // Each server serves one team; the other team's admin signs in to its own.
  const req = async (path, who, body) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { 'oai-authenticated-user-id': who, Origin: origin, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    }), { DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: who?.startsWith('other-') ? 'other' : 'baai', ...env });
    return { status: response.status, data: await response.json() };
  };
  const ok = async (path, who, body) => {
    const result = await req(path, who, body);
    assert.equal(result.status, 200, `${path} ${who}: ${JSON.stringify(result.data)}`);
    return result.data;
  };
  const list = (section, extra = {}, who = 'demo-admin') => ok('admin/list?' + new URLSearchParams({ section, ...extra }), who);
  // Preview, then confirm exactly what was shown.
  const act = async (action, ids, extra = {}, who = 'demo-admin') => {
    const body = { action, ids, reason: 'ปรับตามการจัดทีม', ...extra };
    const plan = await ok('admin/action', who, { ...body, preview: true });
    const done = await req('admin/action', who, { ...body, expected: plan.expected });
    return { plan, ...done };
  };
  const rows = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  return { db, req, ok, list, act, rows };
}

// One row per admin route. A new route without a row here fails the next test.
const routes = [
  ['admin/overview'], ['admin/list?section=members'], ['admin/search?q=a'], ['admin/audit'], ['admin/status'],
  ['admin/action', { action: 'site.archive', ids: ['atlas'], preview: true }],
  ['admin/export', { section: 'members', preview: true }],
  ['admin/logs'], ['admin/note', { body: 'บันทึกทดสอบ' }],
];

// What a team lead is turned away from; everything else is content both managers look after.
const adminOnly = ['admin/list?section=members', 'admin/audit', 'admin/status', 'admin/export', 'admin/logs', 'admin/note'];

test('only managers of this team reach the Admin Center, and people and system screens stay with the admin', async (t) => {
  const { req } = await setup(t);
  for (const [path, body] of routes) {
    for (const who of ['demo-member', 'demo-colleague', 'nobody']) {
      assert.equal((await req(path, who, body)).status, 403, `${path} ${who}`);
    }
    assert.equal((await req(path, 'demo-lead', body)).status, adminOnly.includes(path) ? 403 : 200, path);
    assert.equal((await req(path, 'demo-admin', body)).status, 200, path);
  }
  const source = readFileSync('worker/admin/admin-system.js', 'utf8').match(/\/api\/admin\/[a-z]+/g);
  assert.deepEqual([...new Set(source)].sort(), routes.map(([path]) => '/api/' + path.split('?')[0]).sort());
});

test('an admin of another team sees and changes only their own', async (t) => {
  const { req, ok, list, rows } = await setup(t);
  await ok('settings/sites', 'demo-admin', { site_code: 'BAAI-NEW', name: 'ไซต์ใหม่', customer_name: 'ลูกค้า', cadence: 'weekly', active: true });
  for (const section of ['members', 'sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files', 'portfolios', 'schedule']) {
    const text = JSON.stringify(await list(section, {}, 'other-admin'));
    assert.doesNotMatch(text, /Atlas|BAAI-NEW|มินตรา|dbt/, section);
  }
  assert.equal((await ok('admin/audit', 'other-admin')).items.length, 0);
  assert.doesNotMatch(JSON.stringify(await ok('admin/search?q=Atlas', 'other-admin')), /Atlas Retail/);
  assert.doesNotMatch((await ok('admin/export', 'other-admin', { section: 'sites' })).csv, /Atlas|BAAI-NEW/);
  for (const [action, id, extra] of [['site.archive', 'atlas'], ['member.role', 'demo-member', { role: 'admin' }], ['ndp.archive', 'dbt-demo'],
    ['community.hide', 'demo-community-idea'], ['knowledge.archive', 'demo-aar-power-bi'], ['skill.archive', 'powerbi']]) {
    assert.equal((await req('admin/action', 'other-admin', { action, ids: [id], preview: true, ...extra })).status, 404, action);
  }
  assert.equal((await rows('SELECT active FROM sites WHERE id=?', 'atlas'))[0].active, 1);
  // A mixed list fails as a whole.
  assert.equal((await req('admin/action', 'demo-admin', { action: 'site.archive', ids: ['atlas', 'other-site'], preview: true })).status, 404);
});

test('each card counts exactly the items its list shows, and fixing one clears it', async (t) => {
  const { ok, list, act, rows } = await setup(t);
  const { id } = await ok('settings/sites', 'demo-admin', { site_code: 'NOOWN', name: 'ยังไม่มีคนดูแล', customer_name: 'ลูกค้า', cadence: 'weekly', active: true });
  const overview = await ok('admin/overview', 'demo-admin');
  assert.ok(overview.cards.length >= 3);
  for (const card of overview.cards) {
    assert.equal((await list(card.section, { filter: card.filter })).total, card.count, card.key);
  }
  assert.deepEqual((await list('sites', { filter: 'no_owner' })).rows.map((row) => row.id), [id]);
  assert.equal((await act('site.owner', [id], { transfer_to: 'demo-colleague' })).status, 200);
  assert.equal((await list('sites', { filter: 'no_owner' })).total, 0);
  assert.ok(!(await ok('admin/overview', 'demo-admin')).cards.some((card) => card.key === 'site_no_owner'));
  assert.equal((await rows("SELECT count(*) AS n FROM audit_events WHERE action='ctc.site.create' AND target_id=?", id))[0].n, 1);
});

test('a new site owner shows the same on the site, their work and the calendar, and keeps authorship apart', async (t) => {
  const { ok, list, act } = await setup(t);
  const done = await act('site.owner', ['atlas'], { transfer_to: 'demo-colleague' });
  assert.equal(done.status, 200);
  assert.match(done.plan.lines.join(), /มินตรา ใจดี → ภัทร นที/);
  const state = await ok('state', 'demo-colleague');
  assert.deepEqual(state.sites.find((site) => site.id === 'atlas').assignees, ['demo-colleague']);
  assert.equal(state.periods.find((period) => period.id === 'atlas-open').can_edit, 1);
  assert.equal((await ok('state', 'demo-member')).periods.find((period) => period.id === 'atlas-open').can_edit, 0);
  assert.ok((await list('schedule', { person: 'demo-colleague' })).rows.some((row) => row.title === 'ส่งรายงาน CTC-01'));
  assert.ok(!(await list('schedule', { person: 'demo-member' })).rows.some((row) => row.title === 'ส่งรายงาน CTC-01'));
  const site = (await list('sites', { q: 'ctc-01' })).rows[0];
  assert.match(site.sub, /ผู้รับผิดชอบ: ภัทร นที/);
  assert.match(site.sub, /แก้ล่าสุด: ผู้ดูแลทดลอง/);
  assert.ok((await ok('topics/site/atlas', 'demo-member')).history.some((row) => row.summary.startsWith('แก้โดยผู้ดูแล')));
  assert.equal((await ok('notifications', 'demo-colleague')).items[0].type, 'assigned');
});

test('closing a member shows what they hold, needs a new owner and moves everything', async (t) => {
  const { req, ok, act, rows, db } = await setup(t);
  await ok('help-requests', 'demo-lead', { kind: 'consult', recipient_id: 'demo-member', title: 'เรื่องลับของคำขอ', problem: 'รายละเอียดลับ', request_key: 'h1' });
  const body = { action: 'member.deactivate', ids: ['demo-member'], reason: 'ย้ายทีม' };
  const blocked = await ok('admin/action', 'demo-admin', { ...body, preview: true });
  assert.equal(blocked.blocked, true);
  assert.match(blocked.lines.join('\n'), /มีงานติดตาม \d+ รายการ[\s\S]*เลือกผู้รับผิดชอบใหม่ก่อน/);
  assert.equal((await req('admin/action', 'demo-admin', { ...body, expected: blocked.expected })).status, 409);
  assert.equal((await req('settings/members', 'demo-admin', { member_id: 'demo-member', identity_subject: 'demo-member', display_name: 'มินตรา ใจดี', role: 'member', active: false })).status, 409);
  assert.equal((await rows('SELECT active FROM memberships WHERE user_id=?', 'demo-member'))[0].active, 1);

  const shown = await ok('admin/action', 'demo-admin', { ...body, transfer_to: 'demo-colleague', preview: true });
  // The work changes after the preview, so the confirmation no longer matches.
  await db.prepare("INSERT INTO site_assignments VALUES (?,'lumen','demo-member')").bind(BAAI).run();
  assert.equal((await req('admin/action', 'demo-admin', { ...body, transfer_to: 'demo-colleague', expected: shown.expected })).status, 409);
  assert.equal((await act('member.deactivate', ['demo-member'], { transfer_to: 'demo-colleague' })).status, 200);
  assert.equal((await rows('SELECT count(*) AS n FROM site_assignments WHERE user_id=?', 'demo-member'))[0].n, 0);
  assert.equal((await rows('SELECT count(*) AS n FROM site_assignments WHERE user_id=?', 'demo-colleague'))[0].n, 3);
  assert.equal((await req('state', 'demo-member')).status, 403);
  assert.equal((await rows('SELECT status FROM help_requests'))[0].status, 'cancelled');
  const requests = await ok('admin/list?section=requests', 'demo-admin');
  assert.doesNotMatch(JSON.stringify(requests), /ลับ/);
  assert.doesNotMatch(JSON.stringify(await ok('admin/audit', 'demo-admin')), /ลับ/);
});

test('a team always keeps one active admin, even when two admins act at once', async (t) => {
  const { req, ok, act, rows } = await setup(t);
  assert.equal((await req('admin/action', 'demo-admin', { action: 'member.role', ids: ['demo-admin'], role: 'member', preview: true })).status, 400);
  assert.equal((await act('member.role', ['demo-lead'], { role: 'admin' })).status, 200);
  const demote = async (who, target) => {
    const body = { action: 'member.role', ids: [target], role: 'member', reason: 'พร้อมกัน' };
    const plan = await ok('admin/action', who, { ...body, preview: true });
    return () => req('admin/action', who, { ...body, expected: plan.expected });
  };
  const both = [await demote('demo-admin', 'demo-lead'), await demote('demo-lead', 'demo-admin')];
  const results = await Promise.all(both.map((go) => go()));
  assert.equal(results.filter((result) => result.status === 200).length, 1, JSON.stringify(results));
  assert.equal((await rows("SELECT count(*) AS n FROM memberships WHERE team_id=? AND role='admin' AND active=1", BAAI))[0].n, 1);
});

test('bulk changes show the count and effect before anything moves', async (t) => {
  const { ok, req, rows } = await setup(t);
  const body = { action: 'site.archive', ids: ['atlas', 'sora'], reason: 'จบสัญญา' };
  const plan = await ok('admin/action', 'demo-admin', { ...body, preview: true });
  assert.equal(plan.count, 2);
  assert.equal(plan.lines.length, 2);
  assert.equal((await rows('SELECT count(*) AS n FROM sites WHERE team_id=? AND active=1', BAAI))[0].n, 3);
  assert.equal((await req('admin/action', 'demo-admin', body)).status, 409, 'confirming without a preview is refused');
  assert.equal((await req('admin/action', 'demo-admin', { ...body, reason: '', expected: plan.expected })).status, 400);
  assert.equal((await ok('admin/action', 'demo-admin', { ...body, expected: plan.expected })).changed, 2);
});

test('archived sites, proposals, skills and posts come back with their links and history', async (t) => {
  const { ok, req, list, act } = await setup(t);
  const cases = [
    ['site', 'sites', 'atlas', async () => (await ok('topics/site/atlas', 'demo-member')).history.length],
    ['ndp', 'proposals', 'dbt-demo', async () => (await ok('topics/ndp/dbt-demo', 'demo-member')).history.length],
    ['skill', 'skills', 'powerbi', async () => (await ok('topics/skill/powerbi', 'demo-member')).history.length],
  ];
  for (const [prefix, section, id, history] of cases) {
    assert.equal((await act(prefix + '.archive', [id])).status, 200, prefix);
    assert.ok((await list(section, { status: section === 'skills' ? 'closed' : 'archived' })).rows.some((row) => row.id === id), prefix);
    assert.equal((await act(prefix + '.restore', [id])).status, 200, prefix);
    assert.ok(await history() >= 2, prefix);
  }
  await act('ndp.archive', ['dbt-demo']);
  assert.equal((await req('proposals/dbt-demo', 'demo-member')).status, 200, 'the link still opens');
  assert.equal((await req('topics/ndp/dbt-demo/entries', 'demo-member', { type: 'update', title: 'เพิ่ม', request_key: 'z' })).status >= 400, true);
  assert.equal((await act('knowledge.archive', ['demo-aar-power-bi'])).status, 200);
  assert.equal((await req('knowledge/demo-aar-power-bi', 'demo-member')).status, 404);
  assert.equal((await act('knowledge.restore', ['demo-aar-power-bi'])).status, 200);
  assert.equal((await ok('knowledge/demo-aar-power-bi', 'demo-member')).status, 'published');
  assert.equal((await act('knowledge.classify', ['demo-aar-power-bi'], { tags: 'powerbi, คุณภาพข้อมูล', source: 'ndp' })).status, 200);
  assert.deepEqual((await ok('knowledge/demo-aar-power-bi', 'demo-member')).tags.sort(), ['Power BI', 'คุณภาพข้อมูล'].sort());
  const log = await ok('admin/audit?module=knowledge', 'demo-admin');
  assert.deepEqual([...new Set(log.items.map((item) => item.module))], ['knowledge']);
  assert.ok(log.items.every((item) => item.as_admin));
});

test('hidden community content disappears for everyone but admins', async (t) => {
  const { ok, req, act } = await setup(t);
  assert.equal((await act('reply.hide', ['demo-community-reply'])).status, 200);
  assert.equal((await ok('community/demo-community-sharing', 'demo-member')).replies.length, 0);
  assert.equal((await ok('community/demo-community-sharing', 'demo-admin')).replies.length, 1);
  assert.equal((await act('community.hide', ['demo-community-idea'])).status, 200);
  assert.equal((await req('community/demo-community-idea', 'demo-member')).status, 404);
  assert.equal((await req('community/demo-community-idea/replies', 'demo-member', { body: 'ตอบ', request_key: 'q' })).status, 404);
  assert.ok(!(await ok('community', 'demo-member')).topics.some((topic) => topic.id === 'demo-community-idea'));
  assert.ok(!(await ok('state', 'demo-member')).recent_topics.some((topic) => topic.id === 'demo-community-idea'));
  assert.equal((await act('community.pin', ['demo-community-question'])).status, 200);
  assert.equal((await ok('community', 'demo-member')).topics[0].id, 'demo-community-question');
});

test('private work stays private: portfolios, drafts, assessments and files', async (t) => {
  const { ok, req, list, act, db } = await setup(t);
  await db.prepare(`INSERT INTO portfolios(team_id,user_id,scene,accent,frame,focus,cover_mode,sections,updated_at,audience)
    VALUES (?,'demo-colleague','office','violet','plain','center','scene','[]','2026-01-01T00:00:00.000Z','lead')`).bind(BAAI).run();
  const file = (id, name) => db.prepare(`INSERT INTO files(id,team_id,owner_id,upload_key,name,mime,size,content,created_at)
    VALUES (?,?,'demo-colleague',?,?,'application/pdf',1,?,'2026-01-01T00:00:00.000Z')`).bind(id, BAAI, id, name, Buffer.from('x')).run();
  await file('secret-file', 'ลับเฉพาะ.pdf');
  await file('shared-file', 'ประกอบบทเรียน.pdf');
  await db.prepare(`INSERT INTO attachments(id,team_id,target_kind,target_id,kind,file_id,position,created_by,created_at)
    VALUES ('att',?,'knowledge','demo-aar-power-bi','file','shared-file',0,'demo-colleague','2026-01-01T00:00:00.000Z')`).bind(BAAI).run();
  assert.equal((await req('portfolio?member=demo-colleague', 'demo-admin')).status, 403);
  assert.equal((await list('portfolios')).rows.find((row) => row.id === 'demo-colleague').href, undefined);
  const files = (await list('files')).rows;
  assert.deepEqual(files.map((row) => row.title), ['ประกอบบทเรียน.pdf'], 'an unattached file stays with its owner');
  assert.match(files[0].sub, /ใช้ใน โพสต์ความรู้/);
  assert.deepEqual(files[0].links, [{ href: '#knowledge?id=demo-aar-power-bi', label: 'เปิดโพสต์ความรู้' }]);
  await ok('skills/powerbi/assessment', 'demo-member', { level: 4, evidence: 'หลักฐานส่วนตัว' });
  const log = JSON.stringify(await ok('admin/audit?module=skills', 'demo-admin'));
  assert.doesNotMatch(log, /หลักฐานส่วนตัว|level/);
  assert.match(log, /ข้อมูลจำกัด/);
  assert.equal((await act('portfolio.restrict', ['demo-member'])).status, 200);
  assert.equal((await req('portfolio?member=demo-member', 'demo-admin')).status, 403);
  assert.equal((await ok('portfolio', 'demo-member')).profile.audience, 'lead');
});

test('the log filters by person and date and keeps before and after values', async (t) => {
  const { ok, req, act } = await setup(t);
  await act('member.role', ['demo-colleague'], { role: 'lead' });
  const mine = await ok('admin/audit?person=demo-admin&module=members', 'demo-admin');
  assert.deepEqual([mine.items[0].before, mine.items[0].after, mine.items[0].reason, mine.items[0].target],
    ['บทบาท: สมาชิก', 'บทบาท: หัวหน้าทีม', 'ปรับตามการจัดทีม', 'ภัทร นที']);
  assert.equal((await ok('admin/audit?person=demo-member', 'demo-admin')).items.length, 0);
  assert.equal((await ok('admin/audit?to=2000-01-01', 'demo-admin')).items.length, 0);
  assert.equal((await req('admin/audit?module=nope', 'demo-admin')).status, 400);
});

test('every audit action in the source belongs to a module', () => {
  const worker = readdirSync('worker', { recursive: true }).filter((file) => file.endsWith('.js') && !/(^|\/)admin-/.test(file));
  const used = worker.flatMap((file) => readFileSync('worker/' + file, 'utf8')
    .match(/'(?:(?:ctc|ndp|skills|knowledge|community|portfolio|team|export|member)\.[a-z_.]+|member_[a-z_]+|admin_bootstrapped)'/g) ?? []);
  const registry = [...readFileSync('worker/admin/admin-actions.js', 'utf8').matchAll(/\[\s*'(?:members|edit|archive)'.*'([a-z_.]+)'\],?\n/g)].map((match) => `'${match[1]}'`);
  const mapped = readFileSync('worker/admin/admin-system.js', 'utf8').split('const auditModules')[0];
  assert.ok(registry.length >= 25);
  for (const name of [...used, ...registry, "'export.csv'"]) {
    assert.ok(mapped.includes(name + ': [') || mapped.includes(name.slice(1, -1) + ': ['), name + ' has no module');
  }
});

test('CSV follows the list filter, cannot run formulas and is recorded', async (t) => {
  const { ok, rows } = await setup(t);
  await ok('settings/sites', 'demo-admin', { site_code: 'EVIL', name: '=HYPERLINK("x","y")', customer_name: '@cmd', cadence: 'weekly', active: true });
  const scope = await ok('admin/export', 'demo-admin', { section: 'sites', query: 'q=evil', preview: true });
  assert.equal(scope.count, 1);
  assert.equal((await rows("SELECT count(*) AS n FROM audit_events WHERE action='export.csv'"))[0].n, 0);
  const file = await ok('admin/export', 'demo-admin', { section: 'sites', query: 'q=evil' });
  assert.ok(file.csv.startsWith('﻿'));
  assert.equal(file.csv.trim().split('\r\n').length, 2);
  assert.match(file.csv, /"'=HYPERLINK\(""x"",""y""\)",'@cmd/);
  const members = await ok('admin/export', 'demo-admin', { section: 'members' });
  assert.doesNotMatch(members.csv, /demo-member/, 'account codes are not exported');
  const log = (await ok('admin/audit?module=export', 'demo-admin')).items;
  assert.equal(log.length, 2);
  assert.match(log.map((item) => item.after).join(), /จำนวนรายการ: 1/);
});

test('status says what was checked and never shows a secret', async (t) => {
  const { ok } = await setup(t, { BAAI_SESSION_SECRET: 'sentinel-session', ENTRA_CLIENT_SECRET: 'sentinel-client',
    ZG_HUB_API_KEY: 'sentinel-key', BAAI_BOOTSTRAP_ADMIN_SUBJECT: 'sentinel-subject', BAAI_ENVIRONMENT: 'UAT' });
  const status = await ok('admin/status', 'demo-admin');
  assert.doesNotMatch(JSON.stringify(status), /sentinel/);
  assert.equal(status.environment, 'UAT');
  assert.match(status.version, /^[0-9a-f]{12}$/);
  const by = Object.fromEntries(status.items.map((item) => [item.key, item]));
  assert.equal(by.migrations.state, 'ok');
  assert.equal(by.sap.state, 'unchecked');
  assert.equal(by.sap.checked_at, null);
  assert.equal(by.bootstrap.state, 'attention');
});

test('team help and notification defaults are admin settings and apply to those who have not chosen', async (t) => {
  const { ok, req, act } = await setup(t);
  const setting = { key: 'notification_defaults', value: { muted: ['assigned'] }, version: null };
  assert.equal((await req('team-settings', 'demo-lead', setting)).status, 403);
  await ok('team-settings', 'demo-admin', setting);
  await act('site.owner', ['atlas'], { transfer_to: 'demo-colleague' });
  assert.equal((await ok('notifications', 'demo-colleague')).items.length, 0);
  await ok('notifications/settings', 'demo-colleague', { on_assigned: true });
  await act('site.owner', ['sora'], { transfer_to: 'demo-colleague' });
  assert.equal((await ok('notifications', 'demo-colleague')).items.length, 1);
});

test('an overdue follow-up is still work to hand over', async (t) => {
  const { list, act, rows, db } = await setup(t);
  await db.prepare("UPDATE site_updates SET followup_owner_id='demo-member',followup_on='2020-01-01' WHERE period_id='atlas-before'").bind().run();
  assert.ok((await list('periods', { filter: 'followup_due' })).rows.some((row) => row.id === 'atlas-before'));
  const done = await act('member.deactivate', ['demo-member'], { transfer_to: 'demo-colleague' });
  assert.match(done.plan.lines.join(), /ติดตามลูกค้า 1/);
  assert.equal(done.status, 200);
  assert.equal((await rows("SELECT followup_owner_id AS id FROM site_updates WHERE period_id='atlas-before'"))[0].id, 'demo-colleague');
  assert.match((await list('periods', { filter: 'followup_due' })).rows.find((row) => row.id === 'atlas-before').sub, /ภัทร นที/);
});

test('an archived site still opens with its history, and health notices a missing migration', async (t) => {
  const { ok, req, act, db } = await setup(t);
  await act('site.archive', ['atlas']);
  assert.ok((await ok('topics/site/atlas', 'demo-member')).history.some((row) => row.summary.includes('เก็บไซต์ถาวร')));
  assert.ok((await ok('state', 'demo-member')).sites.some((site) => site.id === 'atlas' && !site.active));
  assert.equal((await req('periods/atlas-before', 'demo-member')).status, 200);
  assert.equal((await req('health', 'demo-member')).status, 200);
  // Without 006 there is no _all table.
  await db.exec('ALTER TABLE sites_all RENAME TO sites_elsewhere');
  assert.equal((await req('health', 'demo-member')).status, 503);
});

test('a hidden reply cannot be chosen as the answer', async (t) => {
  const { req, act, db } = await setup(t);
  await db.prepare(`INSERT INTO community_replies(id,team_id,topic_id,author_id,body,created_at)
    VALUES ('qr',?,'demo-community-question','demo-colleague','คำตอบ','2026-01-01T00:00:00.000Z')`).bind(BAAI).run();
  await act('reply.hide', ['qr']);
  assert.equal((await req('community/demo-community-question/solution', 'demo-member', { reply_id: 'qr', accepted: true })).status, 404);
});

test('the older member endpoint cannot leave the team without an admin', async (t) => {
  const { req, act, rows } = await setup(t);
  const set = (who, id, name, role, active = true) =>
    req('settings/members', who, { member_id: id, identity_subject: id, display_name: name, role, active });
  const admins = async () => (await rows("SELECT count(*) AS n FROM memberships WHERE team_id=? AND role='admin' AND active=1", BAAI))[0].n;
  assert.equal((await set('demo-admin', 'demo-admin', 'ผู้ดูแล', 'member')).status, 400);
  assert.equal((await set('demo-admin', 'demo-admin', 'ผู้ดูแล', 'admin', false)).status, 400);
  assert.equal((await act('member.role', ['demo-lead'], { role: 'admin' })).status, 200);
  const results = await Promise.all([set('demo-admin', 'demo-lead', 'นที', 'member'), set('demo-lead', 'demo-admin', 'ผู้ดูแล', 'member')]);
  assert.equal(results.filter((result) => result.status === 200).length, 1, JSON.stringify(results));
  assert.equal(await admins(), 1);
});
