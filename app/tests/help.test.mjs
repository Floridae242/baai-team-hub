// Finding people, asking and assigning, and the sharing leaderboard, through the real API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';

async function setup(t) {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  const req = async (path, who, body) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { 'oai-authenticated-user-id': who, Origin: origin, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
    }), { DB: db, BAAI_AUTH_MODE: 'sites' });
    return { status: response.status, data: await response.json() };
  };
  const ok = async (path, who, body) => {
    const result = await req(path, who, body);
    assert.equal(result.status, 200, `${path} ${who}: ${JSON.stringify(result.data)}`);
    return result.data;
  };
  const publish = (who, extra) => ok('knowledge', who, { type: 'poc', title: 'POC อ่านใบแจ้งหนี้ด้วย OCR', summary: 'ทดลอง OCR กับใบแจ้งหนี้',
    body: 'รายละเอียด', tags: ['OCR'], status: 'published', ...extra });
  return { db, req, ok, publish };
}
const find = (query) => 'finder?' + new URLSearchParams(query);
const person = (result, id) => result.people.find((item) => item.id === id);

test('a member is found by published work, and a contact is not described as the one who did it', async (t) => {
  const { req, ok, publish } = await setup(t);
  await publish('demo-colleague', { contact_id: 'demo-lead' });
  const result = await ok(find({ must: 'OCR, SAP' }), 'demo-member');
  const author = person(result, 'demo-colleague');
  assert.deepEqual([author.matched_must, author.missing], [['OCR'], ['SAP']]);
  assert.equal(author.works[0].role, 'เป็นผู้แชร์ POC');
  assert.equal(person(result, 'demo-lead').works[0].role, 'เป็นผู้ติดต่อของ POC');
  assert.equal(author.availability, null);
  assert.ok(!person(result, 'demo-member'), 'the searcher is not listed');
  assert.equal((await req(find({ must: 'OCR' }), 'other-lead')).status, 403);
  assert.ok(result.people.every((item) => item.id.startsWith('demo-')), 'no one from another team');
});

test('team portfolios are searchable by all, restricted ones and self-assessments only by the lead', async (t) => {
  const { ok } = await setup(t);
  await ok('portfolio-cards', 'demo-colleague', { type: 'poc', title: 'ลับ: ทดลอง Tableau', role_text: 'ผู้ลงมือ' });
  await ok('skills/powerbi/assessment', 'demo-colleague', { level: 4, evidence: 'งานภายใน' });
  const shared = await ok(find({ must: 'Tableau, Power BI DAX' }), 'demo-member');
  assert.equal(person(shared, 'demo-colleague').works[0].role, 'บทบาท: ผู้ลงมือ');
  assert.ok(!JSON.stringify(shared).includes('"level"'));
  await ok('portfolio', 'demo-colleague', { ...(await ok('portfolio', 'demo-colleague')).profile, audience: 'lead', hidden: [], featured: null,
    order: (await ok('portfolio', 'demo-colleague')).cards.map((card) => card.id), version: null });
  const asMember = await ok(find({ must: 'Tableau, Power BI DAX' }), 'demo-member');
  assert.ok(!JSON.stringify(asMember).includes('ลับ'));
  assert.ok(!person(asMember, 'demo-colleague'));
  assert.ok(!JSON.stringify(asMember).includes('"level"'));
  const asLead = person(await ok(find({ must: 'Tableau, Power BI DAX' }), 'demo-lead'), 'demo-colleague');
  assert.deepEqual(asLead.missing, []);
  assert.equal(asLead.works[0].role, 'บทบาท: ผู้ลงมือ');
  assert.equal(asLead.assessments[0].level, 4);
  assert.ok(!person(await ok(find({ must: 'Tableau' }), 'demo-admin'), 'demo-colleague'));
});

test('declared topics and availability are team-visible, aliases work and ASCII words stand alone', async (t) => {
  const { ok, publish } = await setup(t);
  await publish('demo-lead', { tags: ['PowerBI'], title: 'ใช้ WhatsApp ส่งรายงาน', summary: 'สรุป' });
  await ok('help-availability', 'demo-colleague', { status: 'available', topics: 'SAP, Power Automate' });
  const result = await ok(find({ must: 'sap' }), 'demo-member');
  assert.deepEqual(result.people.map((item) => item.id), ['demo-colleague']);
  assert.equal(result.people[0].availability.status, 'available');
  assert.ok(person(await ok(find({ must: 'power bi' }), 'demo-member'), 'demo-lead'));
  const later = await ok(find({ must: 'SAP' }), 'demo-member');
  assert.equal(later.people[0].claims[0].role, 'เจ้าตัวระบุว่าช่วยได้');
});

test('a CTC round suggests skills from its own text and the searcher can replace them', async (t) => {
  const { ok, publish } = await setup(t);
  await publish('demo-colleague', {});
  await ok('periods/atlas-open/update', 'demo-member', { work_status: 'blocked', summary: 'อ่านเอกสาร', impact: 'OCR อ่านค่าไม่ครบ', next_action: 'หาคนช่วย' });
  const result = await ok(find({ from: 'ctc:atlas-open' }), 'demo-member');
  assert.deepEqual(result.skills.must, ['OCR']);
  assert.equal(result.source.title, 'CTC-01 · Atlas Retail Analytics');
  assert.deepEqual((await ok(find({ from: 'ctc:atlas-open', must: '' }), 'demo-member')).skills.must, []);
});

test('requests are private to two people, follow their steps and are not doubled by a resend', async (t) => {
  const { req, ok } = await setup(t);
  const body = { request_key: 'k1', kind: 'consult', recipient_id: 'demo-colleague', title: 'OCR อ่านไม่ครบ', problem: 'ค่าหาย',
    source_kind: 'ctc', source_id: 'atlas-open', due_on: '2031-01-10' };
  const [{ id }, twin] = await Promise.all([ok('help-requests', 'demo-member', body), ok('help-requests', 'demo-member', body)]);
  assert.equal(twin.id, id);
  assert.equal((await ok('help-requests', 'demo-member', body)).id, id);
  const mine = async (who) => (await ok('state', who)).requests;
  assert.equal((await mine('demo-colleague')).length, 1);
  assert.equal((await mine('demo-colleague'))[0].source.title, 'CTC-01 · Atlas Retail Analytics');
  assert.equal((await mine('demo-lead')).length, 0);
  assert.equal((await mine('demo-admin')).length, 0);
  const version = async () => (await mine('demo-member'))[0].updated_at;
  const move = async (who, name, note) => (await req(`help-requests/${id}/move`, who, { move: name, note, version: await version() })).status;
  assert.equal(await move('demo-lead', 'accept'), 404);
  assert.equal(await move('demo-member', 'accept'), 403);
  assert.equal(await move('demo-colleague', 'ask'), 400);
  assert.equal(await move('demo-colleague', 'ask', 'ขอตัวอย่างเอกสาร'), 200);
  assert.equal(await move('demo-member', 'reply', 'ส่งแล้ว'), 200);
  const stale = await version();
  assert.equal(await move('demo-colleague', 'accept'), 200);
  assert.equal((await req(`help-requests/${id}/move`, 'demo-colleague', { move: 'decline', version: stale })).status, 409);
  assert.equal(await move('demo-colleague', 'finish'), 200);
  assert.equal(await move('demo-member', 'cancel'), 409);
  assert.deepEqual((await mine('demo-member'))[0].events.map((event) => event.status), ['waiting', 'info', 'waiting', 'active', 'done']);
});

test('only the lead assigns, a due date is required and no edit right comes with it', async (t) => {
  const { req, ok } = await setup(t);
  const body = { request_key: 'a1', kind: 'assign', recipient_id: 'demo-colleague', title: 'ตรวจ OCR', problem: 'สรุปผลหนึ่งหน้า',
    source_kind: 'ctc', source_id: 'atlas-open' };
  assert.equal((await req('help-requests', 'demo-member', { ...body, due_on: '2031-01-10' })).status, 403);
  assert.equal((await req('help-requests', 'demo-admin', { ...body, due_on: '2031-01-10' })).status, 403);
  assert.equal((await req('help-requests', 'demo-lead', body)).status, 400);
  assert.equal((await req('help-requests', 'demo-lead', { ...body, due_on: '2031-01-10', recipient_id: 'other-lead' })).status, 400);
  assert.equal((await req('help-requests', 'demo-lead', { ...body, due_on: '2031-01-10', source_id: 'other-period' })).status, 404);
  await ok('help-requests', 'demo-lead', { ...body, due_on: '2031-01-10' });
  assert.equal((await ok('periods/atlas-open', 'demo-colleague')).can_edit, 0);
});

test('points are counted once per event and follow archiving and unselecting', async (t) => {
  const { db, req, ok, publish } = await setup(t);
  await db.prepare("UPDATE knowledge_posts SET published_at='2020-01-01T00:00:00.000Z' WHERE status='published'").bind().run();
  const post = { type: 'aar', title: 'AAR ส่งมอบ', summary: 'สรุป', body: 'เนื้อหา', tags: ['ส่งมอบ'], status: 'published' };
  const { id } = await ok('knowledge', 'demo-member', post);
  const board = async (who = 'demo-member') => ok('leaderboard?period=week', who);
  const score = async (who) => (await board()).rows.find((row) => row.user_id === who)?.score ?? 0;
  assert.equal(await score('demo-member'), 3);
  for (let n = 0; n < 2; n += 1) {
    const version = (await ok('knowledge/' + id, 'demo-member')).updated_at;
    await ok('knowledge/' + id, 'demo-member', { ...post, title: 'AAR ส่งมอบ แก้ ' + n, version });
  }
  assert.equal(await score('demo-member'), 3);
  const topic = await ok('community', 'demo-member', { category: 'question', title: 'OCR อ่านไม่ครบ', body: 'ช่วยด้วย' });
  await ok(`community/${topic.id}/reply`, 'demo-colleague', { body: 'ลองปรับภาพ' });
  const reply = (await ok('community/' + topic.id, 'demo-member')).replies[0].id;
  const select = (accepted) => ok(`community/${topic.id}/solution`, 'demo-member', { reply_id: reply, accepted });
  await select(true);
  await select(false);
  assert.equal(await score('demo-colleague'), 0);
  await select(true);
  await select(true);
  assert.equal(await score('demo-colleague'), 2);
  const first = await board('demo-colleague');
  assert.deepEqual(first.rows.filter((row) => row.rank).map((row) => [row.user_id, row.rank]), [['demo-member', 1], ['demo-colleague', 2]]);
  assert.deepEqual(first.rows.filter((row) => !row.rank).map((row) => [row.user_id, row.score]).sort(), [['demo-admin', 0], ['demo-lead', 0]]);
  assert.equal(first.me.rank, 2);
  assert.equal((await board('demo-lead')).me.score, 0);
  const version = (await ok('knowledge/' + id, 'demo-member')).updated_at;
  await ok(`knowledge/${id}/archive`, 'demo-admin', { reason: 'ซ้ำ', version });
  assert.equal(await score('demo-member'), 0);
  assert.equal((await req('leaderboard?period=year', 'demo-member')).status, 400);
  // A contact on someone else's post has no points but is still found.
  await publish('demo-member', { contact_id: 'demo-lead' });
  assert.equal(await score('demo-lead'), 0);
  assert.ok(person(await ok(find({ must: 'OCR' }), 'demo-member'), 'demo-lead'));
  assert.equal((await req('leaderboard', 'other-lead')).status, 403);
});

test('equal scores share a rank, and only an admin changes rules, from the next round', async (t) => {
  const { db, req, ok, publish } = await setup(t);
  await db.prepare("UPDATE knowledge_posts SET published_at='2020-01-01T00:00:00.000Z' WHERE status='published'").bind().run();
  for (const who of ['demo-member', 'demo-colleague']) await publish(who, {});
  await publish('demo-lead', { type: 'insight' });
  assert.deepEqual((await ok('leaderboard', 'demo-member')).rows.map((row) => row.rank), [1, 1, 3, null]);
  const weights = { weight_aar: 9, weight_poc: 9, weight_research: 9, weight_insight: 9, weight_solution: 9, enabled: true };
  assert.equal((await req('score-rules', 'demo-lead', weights)).status, 403);
  await ok('score-rules', 'demo-admin', weights);
  const now = await ok('leaderboard', 'demo-member');
  assert.equal(now.rules.weights.poc, 3);
  assert.equal(now.latest.weights.poc, 9);
  assert.equal((await req('score-rules', 'demo-admin', weights)).status, 409);
  await ok('score-rules', 'demo-admin', { ...weights, enabled: false, version: now.version });
  assert.deepEqual((await ok('leaderboard', 'demo-member')).rows, []);
});

test('editing an older post keeps its first publish date, so it never moves into this round', async (t) => {
  const { db, ok, publish } = await setup(t);
  await db.prepare("UPDATE knowledge_posts SET published_at='2020-01-01T00:00:00.000Z' WHERE status='published'").bind().run();
  const { id } = await publish('demo-member', {});
  const old = new Date(Date.now() - 7 * 86400000).toISOString();
  await db.prepare('UPDATE knowledge_posts SET published_at=? WHERE id=?').bind(old, id).run();
  const version = (await ok('knowledge/' + id, 'demo-member')).updated_at;
  await ok('knowledge/' + id, 'demo-member', { type: 'poc', title: 'แก้แล้ว', summary: 'สรุป', body: 'เนื้อหา', tags: ['OCR'], status: 'published', version });
  assert.equal((await ok('knowledge/' + id, 'demo-member')).published_at, old);
  assert.equal((await ok('leaderboard?period=week', 'demo-member')).me.score, 0);
  assert.equal((await ok('leaderboard?period=week&back=1', 'demo-member')).me.score, 3);
});

test('a skill demand brings its upcoming period into the search', async (t) => {
  const { db, ok } = await setup(t);
  await db.prepare("UPDATE skill_demands SET starts_on='2031-02-01',ends_on='2031-02-20' WHERE id='powerbi'").bind().run();
  const result = await ok(find({ from: 'skill:powerbi' }), 'demo-member');
  assert.deepEqual([result.start, result.end], ['2031-02-01', '2031-02-20']);
});
