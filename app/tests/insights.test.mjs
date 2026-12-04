// Server aggregates for the topic map, monthly sharing, learning timeline, readiness and answer filters.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedDemoCommunity, seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
async function setup(t) {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  await seedDemoCommunity(db);
  return async (path, who) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, { headers: { 'oai-authenticated-user-id': who } }),
      { DB: db, BAAI_AUTH_MODE: 'sites' });
    return { status: response.status, data: await response.json() };
  };
}

test('topics count published posts per tag and type, for members of the same team only', async (t) => {
  const req = await setup(t);
  const { data } = await req('knowledge/topics', 'demo-member');
  const dashboard = data.topics.find((topic) => topic.tag === 'Dashboard');
  assert.equal(dashboard.total, 2);
  assert.deepEqual([dashboard.by_type.aar, dashboard.by_type.research, dashboard.by_type.poc], [1, 1, 0]);
  assert.equal((await req('knowledge/topics', 'other-lead')).status, 403);
  assert.equal((await req('knowledge/topics', 'nobody')).status, 403);
});

test('monthly sharing is for leads and admins, and a month opens the same posts', async (t) => {
  const req = await setup(t);
  assert.equal((await req('knowledge/monthly', 'demo-member')).status, 403);
  const { data } = await req('knowledge/monthly?to=2026-03', 'demo-lead');
  assert.equal(data.months.length, 6);
  const march = data.months.at(-1);
  assert.equal(march.month, '2026-03');
  assert.equal(march.total, 3);
  assert.equal(march.by_type.aar, 1);
  assert.equal(data.tags.find((item) => item.tag === 'Dashboard').total, 2);
  assert.equal(data.months[0].total, 0);
  assert.equal((await req('knowledge?month=2026-03&type=aar', 'demo-lead')).data.total, 1);
  assert.equal((await req('knowledge?month=2026-02', 'demo-lead')).data.total, 0);
  assert.equal((await req('knowledge?month=bad', 'demo-lead')).status, 400);
  assert.equal((await req('knowledge/monthly?to=bad', 'demo-admin')).status, 400);
});

test('a timeline is visible to its owner and the team lead', async (t) => {
  const req = await setup(t);
  const own = await req('learning/timeline', 'demo-colleague');
  assert.deepEqual(own.data.posts.map((post) => post.id), ['demo-aar-power-bi']);
  assert.deepEqual(own.data.records, []);
  assert.equal((await req('learning/timeline?member=demo-colleague', 'demo-lead')).status, 200);
  assert.equal((await req('learning/timeline?member=demo-colleague', 'demo-member')).status, 403);
  assert.equal((await req('learning/timeline?member=demo-colleague', 'demo-admin')).status, 403);
  assert.equal((await req('learning/timeline?member=other-lead', 'demo-lead')).status, 404);
});

test('only the lead sees how assessment levels are spread', async (t) => {
  const req = await setup(t);
  const demand = (data) => data.demands.find((item) => item.id === 'powerbi');
  const lead = demand((await req('state', 'demo-lead')).data);
  assert.deepEqual(lead.levels, [1, 0, 0, 0, 0, 0]);
  assert.ok(lead.last_assessed_at);
  for (const who of ['demo-member', 'demo-admin']) {
    const seen = demand((await req('state', who)).data);
    assert.equal(seen.levels, undefined);
    assert.equal(seen.last_assessed_at, undefined);
  }
});

test('community answer filters match their counts', async (t) => {
  const req = await setup(t);
  const { data } = await req('community', 'demo-member');
  assert.deepEqual(data.answer_counts, { all: 3, none: 2, replied: 1, solved: 0 });
  for (const key of ['none', 'replied', 'solved']) {
    assert.equal((await req('community?answers=' + key, 'demo-member')).data.topics.length, data.answer_counts[key]);
  }
  assert.equal((await req('community?answers=x', 'demo-member')).status, 400);
});
