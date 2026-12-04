// Shared work through the real API: who may add, confirm, assign, and who is told.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
async function setup(t) {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  const send = (path, who, init = {}) => worker.fetch(new Request(origin + '/api/' + path, {
    ...init, headers: { 'oai-authenticated-user-id': who, Origin: origin, ...init.headers },
  }), { DB: db, BAAI_AUTH_MODE: 'sites' });
  const req = async (path, who, body) => {
    const response = await send(path, who, body === undefined ? {} :
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: response.status, data: await response.json() };
  };
  const ok = async (path, who, body) => {
    const result = await req(path, who, body);
    assert.equal(result.status, 200, `${path} ${who}: ${JSON.stringify(result.data)}`);
    return result.data;
  };
  const upload = async (who) => (await (await send('files', who, { method: 'POST', body: Buffer.from('hello'),
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': 'note.txt', 'X-Upload-Key': crypto.randomUUID() } })).json()).id;
  let n = 0;
  const key = () => 'k' + (n += 1);
  const comment = (who, path, extra) => ok(path + '/comments', who, { body: 'ข้อความ', request_key: key(), ...extra });
  const entry = (who, path, extra) => ok(path + '/entries', who, { type: 'update', title: 'อัปเดต', request_key: key(), ...extra });
  const notices = async (who) => (await ok('notifications', who)).items;
  return { db, req, ok, send, upload, key, comment, entry, notices };
}
const site = 'topics/site/atlas';

test('site journey: add an update, mention, be told, open the comment and reply', async (t) => {
  const { ok, entry, comment, notices } = await setup(t);
  await entry('demo-colleague', site, { title: 'อ่านค่าไม่ครบ' });
  const { id } = await comment('demo-colleague', site, { body: 'ช่วยดูหน่อย', mentions: ['demo-lead'] });
  const [notice] = await notices('demo-lead');
  assert.deepEqual([notice.type, notice.topic_kind, notice.topic_id, notice.anchor, notice.title],
    ['mention', 'site', 'atlas', 'c-' + id, 'CTC-01 · Atlas Retail Analytics']);
  assert.equal((await ok('state', 'demo-lead')).unread, 1);
  await comment('demo-lead', site, { body: 'ดูให้แล้ว', parent_id: id });
  const mine = await notices('demo-colleague');
  assert.deepEqual(mine.map((item) => item.type), ['reply']);
  assert.equal((await notices('demo-member')).length, 0, 'not following and not mentioned');
  const space = await ok(site, 'demo-member');
  assert.equal(space.comments.length, 2);
  assert.equal(space.comments[1].parent_id, id);
  assert.ok(space.history.some((row) => row.summary.includes('อ่านค่าไม่ครบ') && row.actor_name === 'ภัทร นที'));
  await ok('notifications/read', 'demo-lead', { id: notice.id });
  assert.equal((await ok('state', 'demo-lead')).unread, 0);
});

test('followed topics collapse into one unread notice, and muting and unfollowing stop them', async (t) => {
  const { ok, entry, comment, notices } = await setup(t);
  await ok(site + '/follow', 'demo-member', { following: true });
  await entry('demo-colleague', site);
  await entry('demo-colleague', site);
  await comment('demo-colleague', site);
  let list = await notices('demo-member');
  assert.deepEqual(list.map((item) => [item.type, item.events]), [['topic', 3]]);
  await ok('notifications/read', 'demo-member', {});
  await ok('notifications/clear', 'demo-member', {});
  await ok('notifications/settings', 'demo-member', { on_topic: false });
  await entry('demo-colleague', site);
  assert.equal((await notices('demo-member')).length, 0);
  await ok(site + '/follow', 'demo-colleague', { following: false });
  await comment('demo-colleague', site);
  await comment('demo-lead', site);
  list = await notices('demo-colleague');
  assert.equal(list.length, 0, 'writing again does not undo unfollowing');
});

test('shared entries keep who changed them, refuse stale saves and limit assigning others', async (t) => {
  const { req, ok, entry, notices, key } = await setup(t);
  const { id } = await entry('demo-member', site, { type: 'task', title: 'ตรวจข้อมูล' });
  const read = async () => (await ok(site, 'demo-colleague')).entries.find((item) => item.id === id);
  const first = await read();
  const change = { title: 'ตรวจข้อมูลรายสาขา', version: first.updated_at, status: 'open' };
  await ok('entries/' + id, 'demo-colleague', change);
  assert.equal((await req('entries/' + id, 'demo-member', { ...change, title: 'ทับ' })).status, 409);
  const now = await read();
  assert.deepEqual([now.created_by_name, now.updated_by_name, now.title], ['มินตรา ใจดี', 'ภัทร นที', 'ตรวจข้อมูลรายสาขา']);
  const mine = { ...change, version: now.updated_at };
  assert.equal((await req('entries/' + id, 'demo-member', { ...mine, owner_id: 'demo-colleague' })).status, 403);
  await ok('entries/' + id, 'demo-member', { ...mine, owner_id: 'demo-member', due_on: '2031-01-05' });
  const owned = await read();
  await ok('entries/' + id, 'demo-lead', { ...mine, version: owned.updated_at, owner_id: 'demo-colleague', due_on: '2031-01-05' });
  assert.equal((await notices('demo-colleague'))[0].type, 'assigned');
  const moved = await read();
  await ok('entries/' + id, 'demo-lead', { ...mine, version: moved.updated_at, owner_id: 'demo-colleague', due_on: '2031-01-09' });
  assert.ok((await notices('demo-colleague')).some((item) => item.type === 'due'));
  assert.equal((await ok('state', 'demo-member')).tasks.find((item) => item.id === id).owner_id, 'demo-colleague');
  assert.equal((await req('entries/' + id, 'demo-member', { ...mine, version: (await read()).updated_at, owner_id: 'demo-colleague',
    due_on: '2031-01-09', status: 'archived' })).status, 403);
  const body = { type: 'task', title: 'ซ้ำ', request_key: key() };
  const one = await ok(site + '/entries', 'demo-member', body);
  assert.equal((await ok(site + '/entries', 'demo-member', body)).id, one.id);
  assert.equal((await req(site + '/entries', 'demo-member', { type: 'result', title: 'ผิดชนิด', request_key: key() })).status, 400);
});

test('files on a shared item stay unless their owner, a lead or an admin removes them', async (t) => {
  const { req, ok, send, entry, upload } = await setup(t);
  const file = await upload('demo-member');
  const { id } = await entry('demo-member', site, { items: [{ kind: 'file', file_id: file }] });
  const space = async () => (await ok(site, 'demo-colleague')).entries.find((item) => item.id === id);
  assert.equal((await space()).evidence[0].file_name, 'note.txt');
  assert.equal((await send('files/' + file, 'demo-colleague')).status, 200);
  assert.notEqual((await send('files/' + file, 'other-lead')).status, 200);
  const edit = async (who, items) => (await req('entries/' + id, who, { title: 'อัปเดต', version: (await space()).updated_at, items })).status;
  assert.equal(await edit('demo-colleague', []), 403);
  assert.equal(await edit('demo-colleague', [{ kind: 'file', file_id: file }, { kind: 'link', url: 'https://example.test/a' }]), 200);
  assert.equal(await edit('demo-lead', []), 200);
});

test('everyone proposes a skill, others add context, only the lead confirms the period', async (t) => {
  const { req, ok, comment, entry } = await setup(t);
  const body = { title: 'OCR', description: 'อ่านใบแจ้งหนี้', priority: 'medium', starts_on: '2031-02-01', ends_on: '2031-02-28' };
  const { id } = await ok('skills', 'demo-member', body);
  const read = async () => (await ok('state', 'demo-colleague')).demands.find((item) => item.id === id);
  assert.equal((await read()).confirmed_at, null);
  await entry('demo-colleague', 'topics/skill/' + id, { type: 'example', title: 'งานใบเสร็จ' });
  await comment('demo-colleague', 'topics/skill/' + id);
  assert.equal((await req(`skills/${id}/confirm`, 'demo-member', { ...body, version: (await read()).updated_at })).status, 403);
  await ok(`skills/${id}/confirm`, 'demo-lead', { ...body, priority: 'high', version: (await read()).updated_at });
  const agreed = await read();
  assert.ok(agreed.confirmed_at);
  assert.equal((await req('skills/' + id, 'demo-colleague', { ...body, priority: 'low', version: agreed.updated_at })).status, 403);
  await ok('skills/' + id, 'demo-colleague', { ...body, priority: 'high', description: 'เพิ่มเหตุผล', version: agreed.updated_at });
  assert.equal((await read()).updated_by_name, 'ภัทร นที');
  assert.deepEqual((await ok('skills-similar?title=ocr', 'demo-member')).similar.map((item) => item.id), [id]);
});

test('another team cannot read or write any shared surface by link or API', async (t) => {
  const { req, ok, comment, entry, key } = await setup(t);
  const mine = await comment('demo-member', site, { mentions: [] });
  const added = await entry('demo-member', site);
  for (const path of ['topics/site/other-site', 'topics/ndp/other-proposal', 'topics/skill/other-demand']) {
    assert.equal((await req(path, 'demo-member')).status, 404);
    assert.equal((await req(path + '/comments', 'demo-member', { body: 'x', request_key: key() })).status, 404);
  }
  for (const path of [site, 'notifications', 'state']) assert.equal((await req(path, 'other-lead')).status, 403);
  assert.equal((await req('comments/' + mine.id, 'other-lead', { body: 'x', version: 'x' })).status, 403);
  assert.equal((await req('entries/' + added.id, 'other-admin', { title: 'x', version: 'x' })).status, 403);
  assert.equal((await req(site + '/comments', 'demo-member', { body: 'x', request_key: key(), mentions: ['other-lead'] })).status, 400);
  assert.equal((await req('comments/' + mine.id + '/pin', 'demo-colleague', { pinned: true })).status, 403);
  await ok('comments/' + mine.id + '/pin', 'demo-lead', { pinned: true });
});

test('the same comment or entry sent twice at once is stored once and notifies once', async (t) => {
  const { ok, notices } = await setup(t);
  const body = { body: 'ซ้ำพร้อมกัน', request_key: 'same', mentions: ['demo-lead'] };
  const [one, two] = await Promise.all([ok(site + '/comments', 'demo-member', body), ok(site + '/comments', 'demo-member', body)]);
  assert.equal(one.id, two.id);
  const entry = { type: 'note', title: 'ซ้ำ', request_key: 'same' };
  const [a, b] = await Promise.all([ok(site + '/entries', 'demo-member', entry), ok(site + '/entries', 'demo-member', entry)]);
  assert.equal(a.id, b.id);
  assert.deepEqual((await notices('demo-lead')).map((item) => item.events), [1]);
});

test('being given a site and a moved report deadline reach the person looking after it', async (t) => {
  const { ok, db, notices } = await setup(t);
  await ok('settings/assignments', 'demo-admin', { site_id: 'atlas', user_id: 'demo-colleague', assigned: true });
  assert.deepEqual((await notices('demo-colleague')).map((item) => [item.type, item.topic_id]), [['assigned', 'atlas']]);
  const period = await db.prepare('SELECT id,starts_on,ends_on,due_at FROM reporting_periods WHERE id=?').bind('atlas-open').first();
  await ok('settings/periods/atlas-open', 'demo-admin', { site_id: 'atlas', starts_on: period.starts_on, ends_on: period.ends_on,
    due_local: '2031-05-01T17:00', waived: false });
  assert.ok((await notices('demo-colleague')).some((item) => item.type === 'due' && item.anchor === 'p-atlas-open'));
});

test('a proposal edited by someone else reaches its followers, not the editor', async (t) => {
  const { ok, comment, notices } = await setup(t);
  await comment('demo-colleague', 'topics/ndp/dbt-demo');
  const old = await ok('proposals/dbt-demo', 'demo-member');
  await ok('proposals/dbt-demo', 'demo-member', { ...old, next_action: 'ลองกับข้อมูลชุดใหม่', version: old.updated_at });
  assert.deepEqual((await notices('demo-colleague')).map((item) => [item.type, item.topic_kind, item.topic_id]), [['topic', 'ndp', 'dbt-demo']]);
  assert.deepEqual(await notices('demo-member'), []);
});
