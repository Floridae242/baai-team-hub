import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';
import { seedDemo, seedKnowledge } from '../scripts/seed.mjs';

const origin = 'https://team.example.test';

async function fixture(t) {
  const db = await testDB(t);
  return { db, req: async (path, user, body, team = 'baai') => {
    const headers = new Headers();
    if (user) headers.set('oai-authenticated-user-id', user);
    if (body) {
      headers.set('Origin', origin);
      headers.set('Content-Type', 'application/json');
    }
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers, method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    }), { DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: team });
    return { status: response.status, data: await response.json() };
  } };
}

const member = (data, id) => data.members.find((row) => row.user_id === id);

test('contributions count published posts per active member by Bangkok month', async (t) => {
  const { req, db } = await fixture(t);
  // 31 Jan 17:30 UTC is already 1 Feb in Bangkok.
  await seedKnowledge(db, new Date('2026-02-01T17:30:00.000Z'));
  const draft = { title: 'ฉบับร่างไม่นับ', type: 'insight', status: 'draft' };
  assert.equal((await req('knowledge', 'demo-member', draft)).status, 200);

  const february = await req('knowledge/contributions?month=2026-02', 'demo-lead');
  assert.equal(february.status, 200, JSON.stringify(february.data));
  assert.equal(february.data.month, '2026-02');
  assert.deepEqual(member(february.data, 'demo-colleague').by_type, { insight: 0, research: 0, poc: 0, aar: 1 });
  assert.equal(member(february.data, 'demo-lead').total, 0);
  const january = await req('knowledge/contributions?month=2026-01', 'demo-admin');
  assert.equal(member(january.data, 'demo-colleague').total, 0);
  assert.equal(member(january.data, 'demo-member').total, 1);
  assert.equal(member(january.data, 'demo-lead').total, 1);

  await db.prepare("UPDATE knowledge_posts SET published_at='2026-01-31T17:00:00.000Z' WHERE id='demo-insight-report-handover'").bind().run();
  assert.equal(member((await req('knowledge/contributions?month=2026-02', 'demo-lead')).data, 'demo-member').total, 1);
});

test('contributions are limited to leads and admins of the same team', async (t) => {
  const { req, db } = await fixture(t);
  await seedKnowledge(db);
  assert.equal((await req('knowledge/contributions?month=2026-12', 'demo-member')).status, 403);
  assert.equal((await req('knowledge/contributions?month=2026-12')).status, 401);
  const other = await req('knowledge/contributions?month=2026-12', 'other-lead', undefined, 'other');
  assert.equal(other.status, 200);
  assert.equal(member(other.data, 'demo-colleague'), undefined);
  for (const month of ['2026-13', '2026-1', 'abc']) {
    assert.equal((await req('knowledge/contributions?month=' + month, 'demo-lead')).status, 400, month);
  }
  assert.equal((await req('knowledge/contributions', 'demo-lead')).status, 200);
});

const course = {
  title: 'หลักสูตรสมมติ Power BI', issuer: 'Microsoft Learn',
  evidence_url: 'https://example.com/demo/certificate', completed_on: '2026-01-15',
};

test('members record their own learning and only the lead sees the team view', async (t) => {
  const { req } = await fixture(t);
  const created = await req('learning', 'demo-member', course);
  assert.equal(created.status, 200, JSON.stringify(created.data));

  const mine = (await req('learning', 'demo-member')).data;
  assert.equal(mine.team, null);
  assert.equal(mine.mine.length, 1);
  assert.equal(mine.mine[0].title, course.title);
  assert.equal(mine.mine[0].issuer, course.issuer);
  assert.deepEqual((await req('learning', 'demo-colleague')).data, { mine: [], team: null });
  assert.equal((await req('learning', 'demo-admin')).data.team, null);

  const team = (await req('learning', 'demo-lead')).data.team;
  assert.equal(team.find((row) => row.user_id === 'demo-member').records[0].title, course.title);
  assert.deepEqual(team.find((row) => row.user_id === 'demo-colleague').records, []);
  const other = (await req('learning', 'other-lead', undefined, 'other')).data;
  assert.ok(!JSON.stringify(other).includes(course.title));
  assert.equal((await req('learning')).status, 401);
});

test('only the owner can edit a learning record and stale versions are rejected', async (t) => {
  const { req, db } = await fixture(t);
  const { id } = (await req('learning', 'demo-member', course)).data;
  const [{ updated_at: version }] = (await req('learning', 'demo-member')).data.mine;
  const change = { ...course, title: 'ชื่อใหม่', evidence_url: '', version };
  for (const user of ['demo-colleague', 'demo-lead', 'demo-admin']) {
    assert.equal((await req('learning/' + id, user, change)).status, 404, user);
  }
  assert.equal((await req('learning/' + id, 'other-lead', change, 'other')).status, 404);
  assert.equal((await req('learning/' + id, 'demo-member', change)).status, 200);
  assert.equal((await req('learning/' + id, 'demo-member', change)).status, 409);
  const [saved] = (await req('learning', 'demo-member')).data.mine;
  assert.equal(saved.title, 'ชื่อใหม่');
  assert.equal(saved.evidence_url, null);
  await db.prepare("UPDATE memberships SET active=0 WHERE user_id='demo-member'").bind().run();
  assert.equal((await req('learning', 'demo-member', course)).status, 403);
});

test('learning records reject unsafe links, missing fields and future dates', async (t) => {
  const { req, db } = await fixture(t);
  for (const bad of [
    { title: '' }, { issuer: '' }, { evidence_url: 'javascript:alert(1)' },
    { completed_on: '2026-02-30' }, { completed_on: '2999-01-01' },
  ]) {
    assert.equal((await req('learning', 'demo-member', { ...course, ...bad })).status, 400, JSON.stringify(bad));
  }
  assert.equal((await db.prepare('SELECT count(*) AS n FROM learning_records').bind().first()).n, 0);
});
