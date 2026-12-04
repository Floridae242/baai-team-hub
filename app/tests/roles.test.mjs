// Admin and team lead hold the same content powers; people, exports and system records stay with the admin.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedDemoCommunity, seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const managers = ['demo-lead', 'demo-admin'];

async function setup(t) {
  const db = await testDB(t);
  await seedDemoCommunity(db);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  const req = async (path, who, body) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { 'oai-authenticated-user-id': who, Origin: origin, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    }), { DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: 'baai' });
    return { status: response.status, data: await response.json() };
  };
  return { db, req };
}

test('both managers see the same content lists, cards and tools', async (t) => {
  const { req } = await setup(t);
  for (const section of ['sites', 'periods', 'proposals', 'skills', 'requests', 'knowledge', 'community', 'files', 'portfolios', 'schedule']) {
    const [lead, admin] = await Promise.all(managers.map((who) => req('admin/list?section=' + section, who)));
    assert.equal(lead.status, 200, section);
    // Portfolio links differ on purpose: a lead may open a "lead only" portfolio, an admin may not.
    if (section !== 'portfolios') assert.deepEqual(lead.data.rows, admin.data.rows, section);
  }
  const [lead, admin] = await Promise.all(managers.map((who) => req('admin/overview', who)));
  const content = admin.data.cards.filter((card) => card.section !== 'members');
  assert.deepEqual(lead.data.cards, content);
  assert.equal(lead.data.status, null);
  assert.doesNotMatch(JSON.stringify((await req('admin/search?q=a', 'demo-lead')).data), /"section":"members"/);
});

test('a team lead cannot change people, team settings or export', async (t) => {
  const { req } = await setup(t);
  const member = { member_id: 'demo-member', identity_subject: 'demo-member', display_name: 'ก', role: 'lead', active: true };
  assert.equal((await req('settings/members', 'demo-lead', member)).status, 403);
  for (const action of ['member.role', 'member.deactivate', 'member.transfer', 'member.activate']) {
    assert.equal((await req('admin/action', 'demo-lead', { action, ids: ['demo-member'], role: 'admin', preview: true })).status, 403, action);
  }
  assert.equal((await req('admin/export', 'demo-lead', { section: 'sites', preview: true })).status, 403);
  assert.equal((await req('team-settings', 'demo-lead', { key: 'help', value: {}, version: null })).status, 403);
});

test('either manager archives and restores the same content, and a member cannot', async (t) => {
  const { req } = await setup(t);
  const run = async (who, action, id) => {
    const body = { action, ids: [id], reason: 'ตรวจสิทธิ์' };
    const plan = await req('admin/action', who, { ...body, preview: true });
    if (plan.status !== 200) return plan.status;
    return (await req('admin/action', who, { ...body, expected: plan.data.expected })).status;
  };
  const pairs = [['site.archive', 'site.restore', 'atlas'], ['ndp.archive', 'ndp.restore', 'dbt-demo'], ['skill.archive', 'skill.restore', 'powerbi'],
    ['knowledge.archive', 'knowledge.restore', 'demo-aar-power-bi'], ['community.hide', 'community.unhide', 'demo-community-idea']];
  for (const [off, on, id] of pairs) {
    assert.equal(await run('demo-member', off, id), 403, off);
    for (const who of managers) {
      assert.equal(await run(who, off, id), 200, `${off} ${who}`);
      assert.equal(await run(who, on, id), 200, `${on} ${who}`);
    }
  }
});

test('either manager edits a published post written by someone else; the author stays and drafts stay private', async (t) => {
  const { db, req } = await setup(t);
  const post = { title: 'บทเรียนของสมาชิก', type: 'insight', summary: 'สรุป', body: 'เนื้อหา', tags: ['ตรวจสต็อก'], status: 'published' };
  const id = (await req('knowledge', 'demo-colleague', post)).data.id;
  const read = async (who) => (await req('knowledge/' + id, who)).data;
  for (const who of managers) {
    const edit = { ...post, title: 'แก้โดย ' + who, version: (await read(who)).updated_at };
    assert.equal((await req('knowledge/' + id, 'demo-member', edit)).status, 403);
    // Nobody can pull a published post back into a private draft.
    assert.equal((await req('knowledge/' + id, who, { ...edit, status: 'draft' })).status, 409, who);
    assert.equal((await req('knowledge/' + id, who, edit)).status, 200, who);
    assert.equal((await read('demo-colleague')).author_id, 'demo-colleague');
    const audit = await db.prepare("SELECT count(*) AS total FROM audit_events WHERE action='knowledge.edit' AND target_id=? AND actor_id=?").bind(id, who).first();
    assert.equal(Number(audit.total), 1, who);
  }
  const draft = (await req('knowledge', 'demo-colleague', { title: 'ร่างส่วนตัว', type: 'insight', status: 'draft' })).data.id;
  for (const who of managers) {
    assert.equal((await req('knowledge/' + draft, who)).status, 404, who);
    assert.equal((await req('knowledge/' + draft, who, { ...post, version: 'x' })).status, 404, who);
  }
});
