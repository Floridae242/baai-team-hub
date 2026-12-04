// Delete and restore through the real API: who may, what disappears with it, and what the history says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { BAAI, seedDemoCommunity, seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const managers = ['demo-lead', 'demo-admin'];
const post = { title: 'บทเรียนที่จะลบ', type: 'insight', summary: 'สรุป', body: 'เนื้อหา', tags: ['ตรวจสต็อก'], status: 'published' };

async function setup(t) {
  const db = await testDB(t);
  await seedDemoCommunity(db);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  const req = async (path, who, body) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { 'oai-authenticated-user-id': who, Origin: origin, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    }), { DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: who.startsWith('other-') ? 'other' : 'baai' });
    return { status: response.status, data: await response.json() };
  };
  const ok = async (path, who, body) => {
    const result = await req(path, who, body);
    assert.equal(result.status, 200, `${path} ${who}: ${JSON.stringify(result.data)}`);
    return result.data;
  };
  const rows = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const preview = (who, type, id) => req('trash/delete', who, { type, id, preview: true });
  const remove = async (who, type, id, reason = 'ทดสอบลบ') => {
    const plan = await preview(who, type, id);
    if (plan.status !== 200) return plan;
    return req('trash/delete', who, { type, id, reason, expected: plan.data.expected });
  };
  const restore = (who, type, id) => req('trash/restore', who, { type, id });
  const audits = async (action, id) => rows('SELECT actor_id,details FROM audit_events WHERE action=? AND target_id=? ORDER BY created_at', action, id);
  const addPost = async (who = 'demo-colleague') => (await ok('knowledge', who, post)).id;
  const addTopic = async (who = 'demo-colleague') => (await ok('community', who, { category: 'question', title: 'ถามเรื่องที่จะลบ', body: 'รายละเอียด' })).id;
  return { db, req, ok, rows, preview, remove, restore, audits, addPost, addTopic };
}

const listed = async (ok, who, id) => JSON.stringify(await ok('knowledge?' + new URLSearchParams({ q: 'บทเรียนที่จะลบ' }), who)).includes(id);

test('an owner deletes and restores their own post and topic; other members cannot', async (t) => {
  const { req, ok, preview, remove, restore, audits, addPost, addTopic } = await setup(t);
  const items = [['knowledge', await addPost(), 'knowledge/'], ['topic', await addTopic(), 'community/']];
  for (const [type, id, path] of items) {
    assert.equal((await preview('demo-member', type, id)).status, 403, type);
    // An owner needs no reason for their own item.
    const plan = (await preview('demo-colleague', type, id)).data;
    assert.equal(plan.needs_reason, false);
    assert.equal((await req('trash/delete', 'demo-colleague', { type, id, expected: plan.expected })).status, 200);
    assert.equal((await req(path + id, 'demo-member')).status, 404);
    assert.equal((await req(`trash/item?type=${type}&id=${id}`, 'demo-member')).status, 404);
    assert.equal((await ok(`trash/item?type=${type}&id=${id}`, 'demo-colleague')).can_restore, true);
    assert.ok((await ok('trash?scope=mine', 'demo-colleague')).items.some((item) => item.id === id));
    assert.equal((await ok('trash?scope=mine', 'demo-member')).items.length, 0);
    assert.equal((await req('trash?scope=team', 'demo-member')).status, 403);
    assert.equal((await restore('demo-member', type, id)).status, 403);
    assert.equal((await restore('demo-colleague', type, id)).status, 200);
    assert.equal((await ok(path + id, 'demo-member')).topic?.author_id ?? (await ok(path + id, 'demo-member')).author_id, 'demo-colleague');
    assert.equal((await audits('trash.delete', id)).length, 1);
    assert.equal((await audits('trash.restore', id)).length, 1);
  }
});

test('admin and lead delete and restore the same items with the same result, naming who did it', async (t) => {
  const { req, ok, preview, remove, restore, audits, addPost } = await setup(t);
  const results = [];
  for (const who of managers) {
    const id = await addPost();
    assert.equal((await preview(who, 'knowledge', id)).data.needs_reason, true);
    const plan = (await preview(who, 'knowledge', id)).data;
    assert.equal((await req('trash/delete', who, { type: 'knowledge', id, expected: plan.expected })).status, 400);
    assert.equal((await remove(who, 'knowledge', id)).status, 200);
    assert.equal(await listed(ok, 'demo-member', id), false);
    // The owner sees who removed it and cannot undo a manager's removal.
    const seen = await ok(`trash/item?type=knowledge&id=${id}`, 'demo-colleague');
    assert.equal(seen.can_restore, false);
    assert.equal((await restore('demo-colleague', 'knowledge', id)).status, 403);
    assert.equal((await restore(who, 'knowledge', id)).status, 200);
    assert.equal((await ok('knowledge/' + id, 'demo-member')).author_id, 'demo-colleague');
    const [entry] = await audits('trash.delete', id);
    assert.equal(entry.actor_id, who);
    assert.match(entry.details, /ทดสอบลบ/);
    results.push(plan.lines);
  }
  assert.deepEqual(results[0], results[1]);
});

test('deleting again, or twice at once, changes nothing and records one history row', async (t) => {
  const { req, ok, preview, restore, audits, addPost } = await setup(t);
  const id = await addPost();
  const { expected } = (await preview('demo-admin', 'knowledge', id)).data;
  const body = { type: 'knowledge', id, reason: 'ซ้ำ', expected };
  const both = await Promise.all(['demo-admin', 'demo-lead'].map((who) => req('trash/delete', who, body)));
  assert.ok(both.some((result) => result.status === 200), JSON.stringify(both));
  assert.equal((await ok('trash/delete', 'demo-admin', body)).already, true);
  assert.equal((await audits('trash.delete', id)).length, 1);
  await Promise.all(managers.map((who) => restore(who, 'knowledge', id)));
  assert.equal((await ok('trash/restore', 'demo-admin', { type: 'knowledge', id })).already, true);
  assert.equal((await audits('trash.restore', id)).length, 1);
});

test('editing together does not move ownership of a post', async (t) => {
  const { req, ok, remove, restore, addPost } = await setup(t);
  const id = await addPost('demo-member');
  const current = await ok('knowledge/' + id, 'demo-lead');
  await ok('knowledge/' + id, 'demo-lead', { ...post, title: 'หัวหน้าทีมแก้', version: current.updated_at });
  assert.equal((await remove('demo-colleague', 'knowledge', id)).status, 403);
  assert.equal((await remove('demo-member', 'knowledge', id, '')).status, 200);
  assert.equal((await restore('demo-member', 'knowledge', id)).status, 200);
  assert.equal((await ok('knowledge/' + id, 'demo-member')).author_id, 'demo-member');
});

test('private drafts and other teams stay out of reach', async (t) => {
  const { ok, preview, remove, restore, addPost } = await setup(t);
  const draft = (await ok('knowledge', 'demo-member', { title: 'ร่างส่วนตัว', type: 'insight', status: 'draft' })).id;
  for (const who of managers) assert.equal((await preview(who, 'knowledge', draft)).status, 404, who);
  assert.equal((await remove('demo-member', 'knowledge', draft, '')).status, 200);
  for (const who of managers) {
    assert.ok(!JSON.stringify(await ok('trash?scope=team', who)).includes(draft), who);
    assert.equal((await restore(who, 'knowledge', draft)).status, 404, who);
  }
  const id = await addPost();
  assert.equal((await preview('other-admin', 'knowledge', id)).status, 404);
  assert.equal((await preview('other-admin', 'site', 'atlas')).status, 404);
});

test('deleting a site hides what the confirmation listed, and restoring brings it back', async (t) => {
  const { req, ok, rows, preview, remove, restore } = await setup(t);
  const live = async (table, where = 'site_id') => Number((await rows(`SELECT count(*) AS total FROM ${table} WHERE ${where}='atlas'`))[0].total);
  const periods = await live('reporting_periods');
  await ok('topics/site/atlas/entries', 'demo-member', { type: 'task', title: 'ติดตามลูกค้า', request_key: 'k1' });
  const plan = (await preview('demo-lead', 'site', 'atlas')).data;
  assert.ok(plan.lines.includes(`รอบรายงาน ${periods} รอบ`), plan.lines.join());
  assert.ok(plan.lines.includes('หัวข้อย่อยและงาน 1 รายการ'), plan.lines.join());
  const skills = Number((await rows("SELECT count(*) AS total FROM skill_demands WHERE site_id='atlas'"))[0].total);
  if (skills) assert.ok(plan.lines.some((line) => line.startsWith(`หัวข้อทักษะที่ผูกกับไซต์นี้ ${skills} รายการ จะยังอยู่`)), plan.lines.join());
  assert.equal((await preview('demo-member', 'site', 'atlas')).status, 403);
  assert.equal((await remove('demo-lead', 'site', 'atlas')).status, 200);

  const state = await ok('state', 'demo-member');
  assert.ok(!state.sites.some((site) => site.id === 'atlas'));
  assert.ok(!state.periods.some((period) => period.site_id === 'atlas'));
  assert.ok(!JSON.stringify(state.tasks ?? []).includes('ติดตามลูกค้า'));
  assert.equal(await live('reporting_periods'), 0);
  assert.equal((await req('periods/atlas-before', 'demo-member')).status, 404);
  assert.equal((await req('topics/site/atlas', 'demo-member')).status, 404);
  assert.equal((await req('topics/site/atlas/entries', 'demo-member', { type: 'task', title: 'x', request_key: 'k2' })).status, 404);
  assert.equal((await req('periods/atlas-before/update', 'demo-admin', { work_status: 'ontrack', summary: 'a', next_action: 'b' })).status, 404);
  assert.equal((await req('settings/assignments', 'demo-admin', { site_id: 'atlas', user_id: 'demo-member', assigned: true })).status, 404);
  assert.equal((await req('settings/periods', 'demo-admin', { site_id: 'atlas', starts_on: '2040-01-01', ends_on: '2040-01-07', due_local: '2040-01-07T17:00' })).status, 404);
  assert.doesNotMatch(JSON.stringify(await ok('admin/list?section=schedule', 'demo-admin')), /ติดตามลูกค้า"|CTC-01/);

  // A child restore waits for its parent, and the code stays taken while the site is in the trash.
  assert.equal((await remove('demo-lead', 'period', 'atlas-before')).status, 404);
  const site = { site_code: (await rows("SELECT site_code FROM sites_all WHERE id='atlas'"))[0].site_code, name: 'ซ้ำ', customer_name: 'ก', cadence: 'weekly', active: true };
  const clash = await req('settings/sites', 'demo-admin', site);
  assert.equal(clash.status, 409);
  assert.match(clash.data.error, /ถังขยะ/);

  assert.equal((await restore('demo-admin', 'site', 'atlas')).status, 200);
  assert.equal(await live('reporting_periods'), periods);
  assert.equal((await ok('topics/site/atlas', 'demo-member')).entries.length, 1);
});

test('a round in the trash frees its dates; restoring over a replacement explains the fix', async (t) => {
  const { req, ok, remove, restore } = await setup(t);
  const add = (starts, ends) => req('settings/periods', 'demo-admin', { site_id: 'atlas', starts_on: starts, ends_on: ends, due_local: ends + 'T17:00' });
  const first = (await add('2031-01-01', '2031-01-07')).data.id;
  assert.equal((await remove('demo-admin', 'period', first)).status, 200);
  const second = (await add('2031-01-03', '2031-01-09')).data.id;
  const blocked = await restore('demo-admin', 'period', first);
  assert.equal(blocked.status, 409);
  assert.match(blocked.data.error, /ช่วงวันทับ/);
  await remove('demo-admin', 'period', second);
  assert.equal((await restore('demo-admin', 'period', first)).status, 200);
  assert.equal((await ok('periods/' + first, 'demo-member')).id, first);
});

test('a child cannot come back before its parent, and a parent in the trash takes no new children', async (t) => {
  const { req, ok, remove, restore, addPost, addTopic } = await setup(t);
  const id = await addPost();
  const comment = (await ok(`knowledge/${id}/comments`, 'demo-member', { body: 'ความคิดเห็น' })).id;
  assert.equal((await remove('demo-member', 'knowledge_comment', comment, '')).status, 200);
  assert.equal((await remove('demo-admin', 'knowledge', id)).status, 200);
  const early = await restore('demo-member', 'knowledge_comment', comment);
  assert.equal(early.status, 409);
  assert.match(early.data.error, /กู้คืน.*ก่อน/);
  for (const [path, body] of [['comments', { body: 'x' }], ['like', { enabled: true }], ['bookmark', { enabled: true }]]) {
    assert.equal((await req(`knowledge/${id}/${path}`, 'demo-member', body)).status, 404, path);
  }
  const topic = await addTopic();
  await remove('demo-admin', 'topic', topic);
  assert.equal((await req(`community/${topic}/reply`, 'demo-member', { body: 'x' })).status, 404);
  assert.equal((await req(`community/${topic}/helpful`, 'demo-member', { enabled: true })).status, 404);

  const proposal = 'dbt-demo';
  const talk = (await ok(`topics/ndp/${proposal}/comments`, 'demo-member', { body: 'คุยกัน', request_key: 'c1' })).id;
  await ok(`topics/ndp/${proposal}/comments`, 'demo-colleague', { body: 'ตอบ', parent_id: talk, request_key: 'c2' });
  await remove('demo-lead', 'comment', talk);
  assert.equal((await ok('topics/ndp/' + proposal, 'demo-member')).comments.length, 0);
  assert.equal((await req(`topics/ndp/${proposal}/comments`, 'demo-member', { body: 'x', parent_id: talk, request_key: 'c3' })).status, 404);
  await remove('demo-lead', 'proposal', proposal);
  assert.equal((await req(`topics/ndp/${proposal}/entries`, 'demo-member', { type: 'result', title: 'x', request_key: 'c4' })).status, 404);
  assert.equal((await req('proposals/' + proposal, 'demo-member')).status, 404);
});

test('removing an attachment leaves the same file open elsewhere and can be undone', async (t) => {
  const { db, req, ok, restore, rows, addPost } = await setup(t);
  await db.prepare(`INSERT INTO files(id,team_id,owner_id,upload_key,name,mime,size,content,created_at)
    VALUES ('f1',?,'demo-member','k','a.txt','text/plain',1,?,'2020-01-01T00:00:00.000Z')`).bind(BAAI, new Uint8Array([97])).run();
  const first = await addPost('demo-member');
  const second = await addPost('demo-member');
  const attach = { items: [{ kind: 'file', file_id: 'f1' }], expected: [] };
  await ok('attachments/knowledge/' + first, 'demo-member', attach);
  await ok('attachments/knowledge/' + second, 'demo-member', attach);
  const shown = (await ok('attachments/knowledge/' + first, 'demo-member')).items;
  assert.equal(Number(shown[0].other_refs), 1);
  const [row] = await rows("SELECT id FROM attachments WHERE target_id=?", first);
  const expected = shown.map((item) => item.id);
  const saved = await req('attachments/knowledge/' + first, 'demo-member', { items: [], expected });
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  assert.equal((await ok('attachments/knowledge/' + first, 'demo-member')).items.length, 0);
  assert.equal((await ok('attachments/knowledge/' + second, 'demo-colleague')).items.length, 1);
  const download = await worker.fetch(new Request(origin + '/api/files/f1', { headers: { 'oai-authenticated-user-id': 'demo-colleague' } }),
    { DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: 'baai' });
  assert.equal(download.status, 200);
  assert.equal(await download.text(), 'a');
  assert.equal((await restore('demo-member', 'attachment', row.id)).status, 403);
  assert.equal((await restore('demo-admin', 'attachment', row.id)).status, 200);
  assert.equal((await ok('attachments/knowledge/' + first, 'demo-member')).items.length, 1);
});

test('a deleted report keeps the round from being silently rewritten, and deleted replies stop being the answer', async (t) => {
  const { req, ok, rows, remove, restore, addTopic } = await setup(t);
  const report = { work_status: 'ontrack', summary: 'เรียบร้อย', next_action: 'ต่อ' };
  const update = (await ok('periods/sora-late/update', 'demo-member', report)).id;
  await remove('demo-lead', 'update', update);
  const again = await req('periods/sora-late/update', 'demo-member', report);
  assert.equal(again.status, 409);
  assert.match(again.data.error, /ถังขยะ/);
  assert.equal((await restore('demo-lead', 'update', update)).status, 200);

  const topic = await addTopic('demo-member');
  await ok(`community/${topic}/reply`, 'demo-colleague', { body: 'คำตอบ' });
  const [{ id: replyId }] = await rows('SELECT id FROM community_replies WHERE topic_id=?', topic);
  await ok(`community/${topic}/solution`, 'demo-member', { reply_id: replyId, accepted: true });
  await remove('demo-admin', 'reply', replyId);
  const thread = await ok('community/' + topic, 'demo-member');
  assert.equal(thread.solution, null);
  assert.equal(thread.topic.solution_reply_id, null);
});

test('every view shows all columns of its table', async (t) => {
  const { rows } = await setup(t);
  const tables = await rows(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE '%\\_all'`);
  assert.equal(tables.length, 13);
  for (const { table_name: table } of tables) {
    const columns = async (name) => (await rows('SELECT column_name FROM information_schema.columns WHERE table_schema=\'public\' AND table_name=? ORDER BY ordinal_position', name))
      .map((row) => row.column_name);
    assert.deepEqual(await columns(table.slice(0, -4)), await columns(table), table);
  }
});

test('the history never shows the name of a draft or a portfolio card', async (t) => {
  const { req, ok, remove, restore, rows } = await setup(t);
  const draft = (await ok('knowledge', 'demo-member', { title: 'ชื่อร่างลับ', type: 'insight', status: 'draft' })).id;
  await ok('attachments/knowledge/' + draft, 'demo-member', { items: [{ kind: 'link', url: 'https://example.com/a', label: 'ลิงก์ร่างลับ' }], expected: [] });
  const shown = (await ok('attachments/knowledge/' + draft, 'demo-member')).items;
  await ok('attachments/knowledge/' + draft, 'demo-member', { items: [], expected: shown.map((item) => item.id) });
  assert.equal((await remove('demo-member', 'knowledge', draft, '')).status, 200);
  assert.equal((await restore('demo-member', 'knowledge', draft)).status, 200);
  const card = (await ok('portfolio-cards', 'demo-member', { type: 'project', title: 'การ์ดลับ', evidence: [{ kind: 'link', url: 'https://example.com/b', label: 'ลิงก์การ์ดลับ' }] })).id;
  assert.equal((await req(`portfolio-cards/${card}/delete`, 'demo-member', {})).status, 200);
  assert.equal((await restore('demo-member', 'card', card)).status, 200);
  const stored = JSON.stringify(await rows('SELECT details FROM audit_events'));
  const screen = JSON.stringify(await ok('admin/audit', 'demo-admin'));
  for (const secret of ['ชื่อร่างลับ', 'ลิงก์ร่างลับ', 'การ์ดลับ', 'ลิงก์การ์ดลับ', 'example.com']) {
    assert.ok(!stored.includes(secret), 'stored ' + secret);
    assert.ok(!screen.includes(secret), 'shown ' + secret);
  }
});
