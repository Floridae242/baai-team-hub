import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../dist/server/index.js';
import { testDB } from './support/db.mjs';
import { seedDemo, seedKnowledge } from '../scripts/seed.mjs';

const origin = 'https://team.example.test';
const original = 'https://example.com/baai/aar-power-bi';
const knowledge = {
  title: 'Power BI ตรวจยอดขายจำลอง',
  type: 'aar',
  source: 'ctc',
  summary: 'บทเรียน dashboard สำหรับไซต์จำลอง',
  body: 'กระทบยอดกับไฟล์ต้นทางก่อนใช้ DAX และตรวจระดับแถว',
  tags: ['PowerBI', 'DAX'],
  links: [original],
  contact_id: 'demo-colleague',
  status: 'published',
};

async function fixture(t) {
  const db = await testDB(t);
  await seedKnowledge(db);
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

test('Thai and English searches find the seeded AAR and can open its source and contact', async (t) => {
  const { req } = await fixture(t);
  for (const q of ['ตรวจยอดขาย', 'Power BI', 'PowerBI', 'DAX', 'บทเรียน dashboard']) {
    const params = new URLSearchParams({ q, type: 'aar' });
    const result = await req('knowledge?' + params, 'demo-member');
    assert.equal(result.status, 200, q);
    assert.ok(result.data.posts.some((post) => post.title === 'ตรวจยอดขายด้วย Power BI และ DAX'), q);
  }
  const seeded = (await req('knowledge?type=aar', 'demo-member')).data.posts
    .find((post) => post.title === 'ตรวจยอดขายด้วย Power BI และ DAX');
  const detail = await req('knowledge/' + seeded.id, 'demo-member');
  assert.equal(detail.status, 200);
  assert.ok(detail.data.body.length > 20);
  assert.ok(detail.data.links.includes(original));
  assert.equal(detail.data.contact_id, 'demo-colleague');
  assert.equal((await req('knowledge?author=demo-colleague&type=aar', 'demo-member')).data.posts
    .some((post) => post.id === seeded.id), true);
});

test('private drafts and archived posts cannot leak through search, tags, or guessed links', async (t) => {
  const { req } = await fixture(t);
  const draft = await req('knowledge', 'demo-member', {
    ...knowledge, title: 'ทบทวนยอดฉบับจำกัด', tags: ['เฉพาะเจ้าของฉบับนี้'], status: 'draft',
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.data));
  const path = 'knowledge/' + draft.data.id;
  const hideFromPeers = async () => {
    assert.equal((await req(path, 'demo-colleague')).status, 404);
    const list = (await req('knowledge?' + new URLSearchParams({ q: 'ฉบับจำกัด' }), 'demo-colleague')).data;
    assert.equal(list.total, 0);
    assert.ok(!list.tags.includes('เฉพาะเจ้าของฉบับนี้'));
    assert.equal((await req(path, 'other-lead', undefined, 'other')).status, 404);
  };
  await hideFromPeers();
  assert.equal((await req(path)).status, 401);
  assert.equal((await req('knowledge?mine=1', 'demo-member')).data.posts.some((post) => post.id === draft.data.id), true);
  const draftPost = (await req(path, 'demo-member')).data;
  const publishedInput = { ...knowledge, title: draftPost.title, tags: draftPost.tags, version: draftPost.updated_at };
  assert.equal((await req(path, 'demo-member', publishedInput)).status, 200);
  const post = (await req(path, 'demo-colleague')).data;
  assert.equal(post.status, 'published');
  assert.ok(post.published_at);
  assert.deepEqual(post.links, [original]);
  assert.equal((await req(path, 'demo-colleague', { ...publishedInput, version: post.updated_at })).status, 403);
  const archive = { version: post.updated_at, reason: 'ข้อมูลสมมติหมดอายุ' };
  assert.equal((await req(path + '/archive', 'demo-colleague', archive)).status, 403);
  assert.equal((await req(path + '/archive', 'demo-admin', archive)).status, 200);
  await hideFromPeers();
  assert.equal((await req(path, 'demo-admin')).data.archive_reason, archive.reason);
});

test('approved team memberships and safe source links are required and changes are audited', async (t) => {
  const { req, db } = await fixture(t);
  assert.equal((await req('knowledge', 'demo-member', { ...knowledge, contact_id: 'other-lead' })).status, 400);
  assert.equal((await req('knowledge', 'demo-member', { ...knowledge, links: ['javascript:void(0)'] })).status, 400);
  const insight = await req('knowledge', 'demo-member', { ...knowledge, type: 'insight' });
  assert.equal(insight.status, 200);
  const research = await req('knowledge', 'demo-colleague', {
    ...knowledge, source: 'ndp', type: 'research', title: 'วิธีตรวจข้อมูลใหม่',
  });
  assert.equal(research.status, 200);
  const originalResearch = (await req('knowledge/' + research.data.id, 'demo-colleague')).data;
  assert.ok(originalResearch.tags.includes('Power BI'));
  const revision = { ...knowledge, source: 'ndp', type: 'research', version: originalResearch.updated_at,
    business_idea: 'ทดลองต่อยอดเป็นบริการตรวจคุณภาพ' };
  assert.equal((await req('knowledge/' + research.data.id, 'demo-colleague', revision)).status, 200);
  assert.equal((await req('knowledge/' + research.data.id, 'demo-colleague', revision)).status, 409);
  assert.equal((await req('knowledge/' + research.data.id, 'demo-member')).data.business_idea, revision.business_idea);
  const membership = { member_id: 'demo-colleague', identity_subject: 'demo-colleague',
    display_name: 'ภัทร นที', role: 'member', active: false };
  // Work still held blocks the plain form; the Admin Center hands it over first.
  assert.equal((await req('settings/members', 'demo-admin', membership)).status, 409);
  const handOver = { action: 'member.deactivate', ids: ['demo-colleague'], transfer_to: 'demo-lead', reason: 'ย้ายทีม' };
  const shown = (await req('admin/action', 'demo-admin', { ...handOver, preview: true })).data;
  assert.equal((await req('admin/action', 'demo-admin', { ...handOver, expected: shown.expected })).status, 200);
  assert.equal((await req('knowledge', 'demo-colleague')).status, 403);
  assert.equal((await db.prepare("SELECT count(*) AS count FROM audit_events WHERE action='member_permissions_changed'").bind().first()).count, 1);
  assert.ok((await db.prepare('SELECT count(*) AS count FROM audit_events WHERE target_id=?').bind(insight.data.id).first()).count > 0);
});

test('health reports service availability without exposing database details', async (t) => {
  const { req } = await fixture(t);
  assert.deepEqual(await req('health'), { status: 200, data: { ok: true } });
  const unavailable = await worker.fetch(new Request(origin + '/api/health'), {});
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { ok: false });
});

test('the fictional source document is served only by the local demo worker', async () => {
  const source = () => new Request(origin + '/demo-sources/aar-power-bi');
  assert.equal((await worker.fetch(source(), {})).status, 404);
  const demo = await worker.fetch(source(), { LOCAL_DEMO: true });
  assert.equal(demo.status, 200);
  assert.match(await demo.text(), /แบบบันทึกการกระทบยอดก่อนส่งแดชบอร์ด/);
});

test('tag merge is audited and retains visible aliases while lead metrics exclude drafts', async (t) => {
  const { req, db } = await fixture(t);
  const newPost = { ...knowledge, type: 'poc', title: 'ทดลองตรวจสต็อก', tags: ['ตรวจสต็อก'], source: 'ndp' };
  assert.equal((await req('knowledge', 'demo-colleague', newPost)).status, 200);
  assert.equal((await req('knowledge', 'demo-colleague', { ...newPost, status: 'draft', tags: ['สิ่งที่ยังไม่แชร์'] })).status, 200);
  const merge = { from: 'ตรวจสต็อก', to: 'Power BI' };
  assert.equal((await req('knowledge/tags/merge', 'demo-member', merge)).status, 403);
  assert.equal((await req('knowledge/tags/merge', 'demo-admin', { ...merge, from: 'สิ่งที่ยังไม่แชร์' })).status, 404);
  assert.equal((await req('knowledge/tags/merge', 'demo-admin', merge)).status, 200);
  const viaAlias = (await req('knowledge?' + new URLSearchParams({ tag: merge.from }), 'demo-member')).data;
  assert.ok(viaAlias.posts.some((post) => post.title === newPost.title && post.tags.includes('Power BI')));
  assert.ok(!viaAlias.tags.includes(merge.from));
  assert.equal((await req('knowledge/metrics', 'demo-member')).status, 403);
  const metrics = await req('knowledge/metrics', 'demo-lead');
  assert.equal(metrics.status, 200);
  assert.equal(metrics.data.by_type.find((row) => row.type === 'poc').total, 1);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action='knowledge.tags.merge'").bind().first()).n, 1);
});
