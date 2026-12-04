import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';
import { seedDemo, seedKnowledge } from '../scripts/seed.mjs';

const origin = 'https://team.example.test';
const post = 'demo-insight-report-handover';

async function fixture(t) {
  const db = await testDB(t);
  await seedKnowledge(db);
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

const detail = async (req, user, id = post) => (await req('knowledge/' + id, user)).data;

test('every role can like a published post once and take the like back', async (t) => {
  const { req } = await fixture(t);
  for (const user of ['demo-member', 'demo-lead', 'demo-admin', 'demo-colleague']) {
    for (let repeat = 0; repeat < 2; repeat++) {
      assert.equal((await req(`knowledge/${post}/like`, user, { enabled: true })).status, 200, user);
    }
  }
  let view = await detail(req, 'demo-member');
  assert.equal(view.like_count, 4);
  assert.equal(view.liked, true);
  await req(`knowledge/${post}/like`, 'demo-member', { enabled: false });
  view = await detail(req, 'demo-member');
  assert.equal(view.like_count, 3);
  assert.equal(view.liked, false);
  assert.equal((await req(`knowledge/${post}/like`, 'demo-member', { enabled: 'yes' })).status, 400);
});

test('a saved post appears only in the saved list of the member who saved it', async (t) => {
  const { req } = await fixture(t);
  assert.equal((await req(`knowledge/${post}/bookmark`, 'demo-member', { enabled: true })).status, 200);
  assert.deepEqual((await req('knowledge?saved=1', 'demo-member')).data.posts.map((item) => item.id), [post]);
  assert.deepEqual((await req('knowledge?saved=1', 'demo-lead')).data.posts, []);
  assert.equal((await detail(req, 'demo-member')).bookmarked, true);
  assert.equal((await detail(req, 'demo-lead')).bookmarked, false);
  await req(`knowledge/${post}/bookmark`, 'demo-member', { enabled: false });
  assert.deepEqual((await req('knowledge?saved=1', 'demo-member')).data.posts, []);
});

test('members comment, edit their own comment, and only the author or an admin deletes it', async (t) => {
  const { req, db } = await fixture(t);
  assert.equal((await req(`knowledge/${post}/comments`, 'demo-colleague', { body: '  ' })).status, 400);
  assert.equal((await req(`knowledge/${post}/comments`, 'demo-colleague', { body: 'ก'.repeat(2001) })).status, 400);
  const created = await req(`knowledge/${post}/comments`, 'demo-colleague', { body: 'นำไปใช้กับไซต์สมมติได้เลย' });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const [comment] = (await detail(req, 'demo-member')).comments;
  assert.equal(comment.body, 'นำไปใช้กับไซต์สมมติได้เลย');
  assert.equal(comment.author_id, 'demo-colleague');

  const path = 'knowledge-comments/' + comment.id;
  const edit = { body: 'แก้ข้อความแล้ว', version: comment.updated_at };
  assert.equal((await req(path, 'demo-member', edit)).status, 403);
  assert.equal((await req(path, 'demo-admin', edit)).status, 403);
  assert.equal((await req(path, 'demo-colleague', edit)).status, 200);
  assert.equal((await req(path, 'demo-colleague', edit)).status, 409);
  assert.equal((await detail(req, 'demo-member')).comments[0].body, 'แก้ข้อความแล้ว');

  assert.equal((await req(path + '/delete', 'demo-member', {})).status, 403);
  assert.equal((await req(path + '/delete', 'demo-lead', {})).status, 400);
  assert.equal((await req(path + '/delete', 'demo-lead', { reason: 'นอกเรื่อง' })).status, 200);
  assert.deepEqual((await detail(req, 'demo-member')).comments, []);
  const actions = (await db.prepare("SELECT action,details FROM audit_events WHERE action LIKE 'knowledge.comment%' ORDER BY created_at,action").bind().all()).results.map((row) => row.action).sort();
  assert.deepEqual(actions, ['knowledge.comment.add', 'knowledge.comment.edit']);
  const removal = await db.prepare("SELECT actor_id,details FROM audit_events WHERE action='trash.delete' AND target_id=?").bind(comment.id).first();
  assert.equal(removal.actor_id, 'demo-lead');
  assert.match(removal.details, /นอกเรื่อง/);
});

test('reactions are refused on drafts, archived posts, other teams and inactive members', async (t) => {
  const { req, db } = await fixture(t);
  const draft = await req('knowledge', 'demo-member', { title: 'ฉบับร่าง', type: 'insight', status: 'draft' });
  const comment = (await req(`knowledge/${post}/comments`, 'demo-colleague', { body: 'ก่อนจัดเก็บ' })).data;
  for (const [operation, body] of [['like', { enabled: true }], ['bookmark', { enabled: true }], ['comments', { body: 'x' }]]) {
    assert.equal((await req(`knowledge/${draft.data.id}/${operation}`, 'demo-member', body)).status, 404, operation);
    assert.equal((await req(`knowledge/${post}/${operation}`, 'other-lead', body, 'other')).status, 404, operation);
    assert.equal((await req(`knowledge/${post}/${operation}`, undefined, body)).status, 401, operation);
  }
  assert.equal((await req(`knowledge-comments/${comment.id}/delete`, 'other-lead', {}, 'other')).status, 404);

  const current = await detail(req, 'demo-admin');
  await req(`knowledge/${post}/archive`, 'demo-admin', { version: current.updated_at, reason: 'ทดสอบ' });
  assert.equal((await req(`knowledge/${post}/comments`, 'demo-colleague', { body: 'หลังจัดเก็บ' })).status, 404);
  assert.equal((await req(`knowledge-comments/${comment.id}`, 'demo-colleague',
    { body: 'แก้', version: comment.updated_at })).status, 404);

  await db.prepare("UPDATE memberships SET active=0 WHERE user_id='demo-colleague'").bind().run();
  assert.equal((await req('knowledge/demo-research-data-quality/like', 'demo-colleague', { enabled: true })).status, 403);
});
