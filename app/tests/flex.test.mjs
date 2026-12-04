// Files, evidence, portfolio showcase, view settings and bulk deadline moves, through the real API.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const pdf = Buffer.from('%PDF-1.4\n% sample\n');
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function setup(t) {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  const send = (path, who, init = {}) => worker.fetch(new Request(origin + '/api/' + path,
    { ...init, headers: { 'oai-authenticated-user-id': who, Origin: origin, ...init.headers } }), { DB: db, BAAI_AUTH_MODE: 'sites' });
  const req = async (path, who, body) => {
    const response = await send(path, who, body === undefined ? {} :
      { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
    return { status: response.status, data: await response.json() };
  };
  const upload = async (who, name, bytes, key = crypto.randomUUID(), from = origin) => {
    const response = await send('files', who, { method: 'POST', body: bytes,
      headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name), 'X-Upload-Key': key, Origin: from } });
    return { status: response.status, data: await response.json() };
  };
  const download = (who, id) => send('files/' + id, who);
  const count = async (table) => (await db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).bind().first()).total;
  return { db, req, upload, download, count };
}

const card = (extra) => ({ type: 'poc', title: 'ทดลอง OCR เอกสารจัดซื้อ', role_text: 'ออกแบบชุดทดลอง', outcome: 'วิธีตรวจเอกสาร', ...extra });

test('uploads are checked by content and a retry never stores a second copy', async (t) => {
  const { upload, download, count } = await setup(t);
  const key = crypto.randomUUID();
  const first = await upload('demo-member', 'สไลด์สรุป.pdf', pdf, key);
  assert.equal(first.status, 200);
  assert.equal((await upload('demo-member', 'สไลด์สรุป.pdf', pdf, key)).data.id, first.data.id);
  assert.equal(await count('files'), 1);
  assert.equal((await upload('demo-member', 'page.html', Buffer.from('<script></script>'))).status, 415);
  assert.equal((await upload('demo-member', 'image.svg', Buffer.from('<svg/>'))).status, 415);
  assert.equal((await upload('demo-member', 'fake.pdf', Buffer.from('<html>'))).status, 415);
  assert.equal((await upload('demo-member', 'big.pdf', Buffer.concat([pdf, Buffer.alloc(5 * 1024 * 1024)]))).status, 413);
  assert.equal((await upload('nobody', 'a.pdf', pdf)).status, 403);
  assert.equal((await upload('demo-member', 'a.pdf', pdf, 'elsewhere', 'https://evil.example.test')).status, 403);
  const mine = await download('demo-member', first.data.id);
  assert.equal(mine.status, 200);
  assert.deepEqual(Buffer.from(await mine.arrayBuffer()), pdf);
  // A PDF keeps its own policy: the page policy would blank Chrome's viewer.
  assert.equal(mine.headers.get('content-security-policy'), "frame-ancestors 'none'");
  assert.equal(mine.headers.get('x-content-type-options'), 'nosniff');
  assert.match(mine.headers.get('content-disposition'), /^inline; filename\*=UTF-8''%E0/);
  // Not attached to anything yet: only the uploader may read it.
  assert.equal((await download('demo-lead', first.data.id)).status, 404);
});

test('a card with a file, a link and Hub posts follows the portfolio audience', async (t) => {
  const { req, upload, download } = await setup(t);
  const file = (await upload('demo-member', 'summary.pdf', pdf)).data;
  const cover = (await upload('demo-member', 'cover.png', png)).data;
  const draft = await req('knowledge', 'demo-member', { type: 'poc', title: 'ร่างลับ', status: 'draft' });
  const saved = await req('portfolio-cards', 'demo-member', card({ cover_file_id: cover.id, evidence: [
    { kind: 'file', file_id: file.id, label: 'สไลด์สรุป' },
    { kind: 'file', file_id: cover.id },
    { kind: 'link', url: 'https://example.sharepoint.com/doc' },
    { kind: 'hub', post_id: 'demo-aar-power-bi' },
    { kind: 'hub', post_id: draft.data.id },
  ] }));
  assert.equal(saved.status, 200);
  const own = (await req('portfolio', 'demo-member')).data;
  assert.equal(own.cards[0].evidence.length, 5);
  const lead = (await req('portfolio?member=demo-member', 'demo-lead')).data;
  assert.equal(lead.can_edit, false);
  assert.equal(lead.cards[0].evidence.length, 4);
  assert.ok(!JSON.stringify(lead).includes('ร่างลับ'));
  assert.equal((await download('demo-lead', file.id)).status, 200);
  // A published portfolio is open to the team, with only the Hub posts each reader may open.
  const peer = (await req('portfolio?member=demo-member', 'demo-colleague')).data;
  assert.equal(peer.can_edit, false);
  assert.ok(!JSON.stringify(peer).includes('ร่างลับ'));
  assert.equal((await download('demo-colleague', file.id)).status, 200);
  assert.equal((await req('portfolio', 'demo-member', { ...own.profile, audience: 'lead', order: [saved.data.id], hidden: [],
    featured: null, version: own.profile.updated_at })).status, 200);
  assert.equal((await download('demo-lead', file.id)).status, 200);
  // Narrowed by its owner: colleagues and admins see neither the portfolio nor its files.
  for (const who of ['demo-colleague', 'demo-admin']) {
    assert.equal((await req('portfolio?member=demo-member', who)).status, 403);
    assert.equal((await download(who, file.id)).status, 404);
    assert.equal((await req('attachments/card/' + saved.data.id, who)).status, 404);
  }
  assert.equal((await download('other-lead', file.id)).status, 403);
  // Someone else cannot attach a file they did not upload.
  assert.equal((await req('portfolio-cards', 'demo-colleague', card({ evidence: [{ kind: 'file', file_id: file.id }] }))).status, 400);
  assert.equal((await req('portfolio-cards/' + saved.data.id, 'demo-colleague',
    card({ version: own.cards[0].updated_at, evidence: [] }))).status, 404);
});

test('hiding a card and resetting the look keep every card, file and record', async (t) => {
  const { req, upload, download, count } = await setup(t);
  const cover = (await upload('demo-member', 'cover.png', png)).data;
  const { data: { id } } = await req('portfolio-cards', 'demo-member', card({ evidence: [{ kind: 'file', file_id: cover.id }] }));
  const second = await req('portfolio-cards', 'demo-member', card({ title: 'บทเรียนที่สอง', type: 'aar' }));
  const start = (await req('portfolio', 'demo-member')).data;
  const layout = { ...start.profile, version: start.profile.updated_at, scene: 'ndp', accent: 'mint', frame: 'pixel',
    cover_mode: 'image', cover_file_id: cover.id, order: [second.data.id, id], featured: second.data.id, hidden: [id] };
  const saved = await req('portfolio', 'demo-member', layout);
  assert.equal(saved.status, 200);
  const lead = (await req('portfolio?member=demo-member', 'demo-lead')).data;
  assert.deepEqual(lead.cards.map((item) => item.id), [second.data.id]);
  assert.equal((await download('demo-lead', cover.id)).status, 200, 'the cover picture is still shown on the page');
  assert.equal((await req('portfolio', 'demo-member', layout)).status, 409, 'an older version must not overwrite');
  const before = [await count('portfolio_cards'), await count('files'), await count('attachments'), await count('learning_records')];
  assert.equal((await req('portfolio/reset', 'demo-member', { version: saved.data.updated_at })).status, 200);
  assert.deepEqual([await count('portfolio_cards'), await count('files'), await count('attachments'), await count('learning_records')], before);
  const reset = (await req('portfolio', 'demo-member')).data.profile;
  assert.deepEqual([reset.scene, reset.accent, reset.cover_mode, reset.cover_file_id], ['office', 'violet', 'scene', cover.id]);
});

test('evidence on a CTC round follows the report rules and detects a second editor', async (t) => {
  const { req } = await setup(t);
  const link = { kind: 'link', url: 'https://example.test/a' };
  assert.equal((await req('attachments/ctc/atlas-open', 'demo-colleague', { expected: [], items: [link] })).status, 403);
  assert.equal((await req('attachments/ctc/atlas-open', 'demo-member', { expected: [], items: [link] })).status, 200);
  assert.equal((await req('attachments/ctc/atlas-open', 'demo-admin', { expected: [], items: [] })).status, 409);
  const seen = (await req('attachments/ctc/atlas-open', 'demo-colleague')).data;
  assert.equal(seen.items.length, 1);
  assert.equal(seen.can_edit, false);
  assert.equal((await req('attachments/knowledge/demo-aar-power-bi', 'demo-member', { expected: [], items: [link] })).status, 403);
  assert.equal((await req('attachments/ctc/missing', 'demo-member')).status, 404);
});

test('personal settings stay personal; team defaults need a lead or admin and are audited', async (t) => {
  const { req, count } = await setup(t);
  const key = 'views:ctc';
  assert.equal((await req('preferences', 'demo-member', { key, value: { default: 'view=mine&month=2026-01&id=x', saved: [] } })).status, 200);
  const state = async (who) => (await req('state', who)).data.preferences;
  assert.equal((await state('demo-member')).mine[key].default, 'view=mine');
  assert.deepEqual((await state('demo-lead')).mine, {});
  assert.equal((await req('team-settings', 'demo-member', { key, value: { default: 'view=waiting' } })).status, 403);
  assert.equal((await req('team-settings', 'demo-lead', { key, value: { default: 'view=waiting' } })).status, 200);
  assert.equal((await req('team-settings', 'demo-admin', { key, value: { default: '' } })).status, 409);
  assert.equal((await state('demo-member')).team[key].value.default, 'view=waiting');
  assert.equal((await state('demo-member')).mine[key].default, 'view=mine');
  assert.equal(await count('audit_events'), 1);
  await req('preferences', 'demo-member', { key, value: null });
  assert.deepEqual((await state('demo-member')).mine, {});
  assert.equal((await req('preferences', 'demo-member', { key: 'templates', value: {} })).status, 400);
  // The longest templates the form allows, all in Thai, still fit one request.
  const long = 'ก'.repeat(2000);
  assert.equal((await req('team-settings', 'demo-lead', { key: 'templates', value: { insight: long, research: long, poc: long, aar: long } })).status, 200);
});

test('moving deadlines changes only unsent rounds and records who did it', async (t) => {
  const { db, req, count } = await setup(t);
  const add = async (starts, ends) => (await req('settings/periods', 'demo-admin',
    { site_id: 'atlas', starts_on: starts, ends_on: ends, due_local: ends + 'T17:00' })).data.id;
  const one = await add('2031-01-01', '2031-01-07');
  const two = await add('2031-01-08', '2031-01-14');
  const due = async (id) => (await db.prepare('SELECT due_at FROM reporting_periods WHERE id=?').bind(id).first()).due_at;
  const sentBefore = await due('atlas-before');
  const body = { period_id: one, scope: 'following', days: 7, expected: [one, two] };
  assert.equal((await req('period-shift', 'demo-member', body)).status, 403);
  assert.equal((await req('period-shift', 'demo-admin', { ...body, expected: [one] })).status, 409);
  const audits = await count('audit_events');
  assert.deepEqual((await req('period-shift', 'demo-admin', body)).data, { changed: 2 });
  assert.equal(await due(two), '2031-01-21T10:00:00.000Z');
  assert.equal(await due('atlas-before'), sentBefore);
  assert.equal(await count('audit_events'), audits + 1);
  const { details } = await db.prepare("SELECT details FROM audit_events WHERE action='ctc.deadlines.shift'").bind().first();
  const { before, after } = JSON.parse(details);
  assert.deepEqual([before.due_at, after.due_at, after.days],
    [['2031-01-07T10:00:00.000Z', '2031-01-14T10:00:00.000Z'], ['2031-01-14T10:00:00.000Z', '2031-01-21T10:00:00.000Z'], 7]);
  // Editing a round with out-of-date values is refused.
  const stale = { site_id: 'atlas', starts_on: '2031-01-01', ends_on: '2031-01-07', due_local: '2031-01-09T17:00',
    previous: '2031-01-01|2031-01-07|2031-01-07T10:00:00.000Z|0' };
  assert.equal((await req('settings/periods/' + one, 'demo-admin', stale)).status, 409);
  assert.equal((await req('settings/periods/' + one, 'demo-admin', { ...stale, previous: `2031-01-01|2031-01-07|${await due(one)}|0` })).status, 200);
});

test('moving a follow-up date records who moved it and both dates', async (t) => {
  const { db, req } = await setup(t);
  const report = { work_status: 'ontrack', summary: 'สมมติ', next_action: 'โทร', followup_owner_id: 'demo-member' };
  assert.equal((await req('periods/atlas-open/update', 'demo-member', { ...report, followup_on: '2026-03-20' })).status, 200);
  const version = (await req('periods/atlas-open', 'demo-member')).data.updated_at;
  assert.equal((await req('periods/atlas-open/update', 'demo-member', { ...report, followup_on: '2026-03-27', version })).status, 200);
  const rows = (await db.prepare("SELECT actor_id,details FROM audit_events WHERE action='ctc.followup.change'").bind().all()).results;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].actor_id, 'demo-member');
  assert.deepEqual(JSON.parse(rows[0].details), { from: '2026-03-20', to: '2026-03-27', owner: 'demo-member' });
});
