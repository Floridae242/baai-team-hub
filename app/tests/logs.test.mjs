// The Admin logs: what gets recorded, who may read it, and what must never be in it.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { BAAI, seedDemoCommunity } from '../scripts/seed.mjs';
import { cleanupEvents, runJob } from '../db/jobs.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const SECRET = 'S3cr3t-Token-Value';

async function setup(t) {
  const db = await testDB(t);
  await seedDemoCommunity(db);
  const lines = [];
  const env = (who, extra) => ({ DB: db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: who?.startsWith('other-') ? 'other' : 'baai',
    BAAI_FILE_UPLOADS: 'on', logOutput: (line) => lines.push(line), ...extra });
  const call = async (path, who, body, { extra, headers = {}, raw } = {}) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { ...(who ? { 'oai-authenticated-user-id': who } : {}), Origin: origin, 'Content-Type': 'application/json', ...headers },
      ...(body === undefined && raw === undefined ? {} : { method: 'POST', body: raw ?? JSON.stringify(body) }),
    }), env(who, extra));
    return { status: response.status, reference: response.headers.get('x-request-id'), data: await response.json() };
  };
  const ok = async (path, who = 'demo-admin', body, options) => {
    const result = await call(path, who, body, options);
    assert.equal(result.status, 200, `${path}: ${JSON.stringify(result.data)}`);
    return result.data;
  };
  const rows = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
  const upload = (who, name, text) => call('files', who, undefined, { raw: text,
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(name), 'X-Upload-Key': crypto.randomUUID() } });
  // A database that fails the next community write, to produce a real 500.
  const breakCommunity = () => db.exec(`CREATE FUNCTION boom() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${SECRET} in driver message'; END $$;
    CREATE TRIGGER boom BEFORE INSERT ON community_topics_all FOR EACH ROW EXECUTE FUNCTION boom()`);
  return { db, call, ok, rows, upload, lines, breakCommunity };
}

const topic = { category: 'question', title: 'หัวข้อ', body: 'เนื้อหา' };

test('the reference on an error finds the matching event', async (t) => {
  const { call, ok, breakCommunity, lines } = await setup(t);
  await breakCommunity();
  const failed = await call('community?token=' + SECRET, 'demo-member', topic);
  assert.equal(failed.status, 500);
  assert.equal(failed.data.reference, failed.reference);
  assert.ok(failed.data.error.includes(failed.reference));
  const found = await ok('admin/logs?q=' + failed.reference);
  assert.equal(found.items.length, 1);
  assert.equal(found.items[0].code, 'API_ERROR');
  assert.equal(found.items[0].level_name, 'ข้อผิดพลาด');
  assert.equal(found.items[0].user_name, 'มินตรา ใจดี');
  assert.ok(lines.some((line) => line.includes(failed.reference) && line.includes('API_ERROR')));
  assert.equal((await ok('admin/logs/summary')).errors_hour, 1);
  assert.equal((await ok('admin/logs?recent=1&level=error')).items.length, 1);
});

test('nothing secret, no file content or name, and no driver message is stored or shown', async (t) => {
  const { call, ok, upload, rows, lines, breakCommunity } = await setup(t);
  const good = await upload('demo-member', 'ลูกค้าลับ-' + SECRET + '.txt', 'เนื้อไฟล์ ' + SECRET);
  assert.equal(good.status, 200);
  const bad = await upload('demo-member', SECRET + '.exe', SECRET);
  assert.equal(bad.status, 415);
  assert.ok(bad.data.error.includes(bad.reference));
  assert.equal((await ok('admin/logs?q=' + bad.reference)).items[0].code, 'FILE_UPLOAD_FAILED');
  await breakCommunity();
  await call('community', 'demo-member', { ...topic, body: SECRET }, { headers: { Cookie: 'session=' + SECRET } });
  const everything = JSON.stringify([await rows('SELECT * FROM system_events'), await ok('admin/logs'), lines]);
  for (const secret of [SECRET, 'ลูกค้าลับ', 'เนื้อไฟล์']) assert.ok(!everything.includes(secret), secret);
  const codes = (await ok('admin/logs')).items.map((item) => item.code);
  for (const code of ['FILE_UPLOADED', 'FILE_UPLOAD_FAILED', 'API_ERROR']) assert.ok(codes.includes(code), code);
});

test('only this team admin reads logs; server details need the listed account; other teams never appear', async (t) => {
  const { db, call, ok } = await setup(t);
  await runJob(db, {}, 'MIGRATION', async () => ({ files: ['007_logs.sql'] }), 'v1');
  await call('state', 'stranger');
  await call('community', 'other-lead', { category: 'bad' });
  await db.prepare(`INSERT INTO system_events(at,last_at,team_id,environment,version,module,level,code,outcome,request_id)
    VALUES (?,?,'other-team','x','x','api','error','API_ERROR','failed','other-ref')`).bind(new Date().toISOString(), new Date().toISOString()).run();
  for (const who of ['demo-member', 'demo-lead']) {
    for (const path of ['admin/logs', 'admin/logs/summary', 'admin/logs/event?id=1', 'admin/logs/notes']) {
      assert.equal((await call(path, who)).status, 403, `${who} ${path}`);
    }
    assert.equal((await call('admin/note', who, { body: 'x' })).status, 403, who);
  }
  const mine = await ok('admin/logs');
  assert.ok(!JSON.stringify(mine).includes('other-ref'));
  const done = mine.items.find((item) => item.code === 'MIGRATION_SUCCEEDED');
  assert.equal(done.restricted, true);
  assert.deepEqual(done.details, []);
  const listed = await ok('admin/logs', 'demo-admin', undefined, { extra: { BAAI_LOG_VIEWER_SUBJECTS: 'someone, demo-admin' } });
  assert.deepEqual(listed.items.find((item) => item.code === 'MIGRATION_SUCCEEDED').details, [{ label: 'ไฟล์ migration', value: '007_logs.sql' }]);
  const [started] = (await ok('admin/logs?q=' + done.job_id)).items.filter((item) => item.outcome === 'started');
  assert.ok(started);
  assert.equal((await ok('admin/logs/summary')).jobs[0].outcome_name, 'สำเร็จ');
  assert.equal((await call('admin/logs/event?id=999999', 'demo-admin')).status, 404);
});

test('every reference a person was shown finds its own event', async (t) => {
  const { call, ok } = await setup(t);
  const refusals = [await call('state', 'stranger'), await call('state', 'stranger')];
  for (const refusal of refusals) {
    assert.ok(refusal.data.error.includes(refusal.reference), refusal.data.error);
    assert.equal((await ok('admin/logs?q=' + refusal.reference)).items.length, 1, refusal.reference);
  }
});

test('health fails when a log table is missing', async (t) => {
  const { db, call } = await setup(t);
  for (const table of ['system_events', 'admin_notes', 'admin_note_revisions']) {
    await db.exec(`ALTER TABLE ${table} RENAME TO ${table}_gone`);
    assert.equal((await call('health')).status, 503, table);
    await db.exec(`ALTER TABLE ${table}_gone RENAME TO ${table}`);
  }
});

test('new events arrive after the cursor, repeats collapse and come back, and pages go older', async (t) => {
  const { db, call, ok } = await setup(t);
  const limited = () => call('community', 'demo-member', topic, { extra: { writeLimit: () => 5 } });
  assert.equal((await limited()).status, 429);
  const first = await ok('admin/logs');
  await limited();
  const again = await ok('admin/logs?after=' + first.latest_seq);
  assert.equal(again.items.length, 1);
  assert.equal(again.items[0].code, 'RATE_LIMITED');
  assert.equal(again.items[0].repeats, 2);
  assert.equal((await ok('admin/logs?after=' + again.latest_seq)).items.length, 0);
  for (let n = 0; n < 60; n += 1) {
    await db.prepare(`INSERT INTO system_events(at,last_at,environment,version,module,level,code,outcome)
      VALUES ('2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z','x','x','app','info','APP_STARTED','success')`).bind().run();
  }
  const page = await ok('admin/logs');
  assert.equal(page.items.length, 50);
  assert.equal(page.has_more, true);
  const older = await ok('admin/logs?before=' + page.items.at(-1).id);
  assert.ok(older.items.every((item) => item.id < page.items.at(-1).id));
  assert.equal((await ok('admin/logs?module=api')).items.length, 1);
  assert.equal((await ok('admin/logs?from=2026-01-01&to=2026-01-01')).items.length, 50);
});

test('an admin note keeps its author, time and earlier text, and survives log cleanup', async (t) => {
  const { db, call, ok, rows } = await setup(t);
  await call('state', 'stranger');
  const [event] = (await ok('admin/logs')).items;
  const { id } = await ok('admin/note', 'demo-admin', { body: 'ตรวจแล้ว เป็นบัญชีทดสอบ', event_id: event.id, reference: event.request_id });
  let view = await ok('admin/logs/event?id=' + event.id);
  assert.equal(view.notes[0].author_name, 'ผู้ดูแลทดลอง');
  assert.ok(view.notes[0].created_at);
  assert.equal((await call('admin/note', 'demo-admin', { id, version: 'old', body: 'ทับ' })).status, 409);
  await ok('admin/note', 'demo-admin', { id, version: view.notes[0].updated_at, body: 'แก้แล้ว' });
  view = await ok('admin/logs/event?id=' + event.id);
  assert.equal(view.notes[0].body, 'แก้แล้ว');
  assert.equal(view.notes[0].revisions[0].body, 'ตรวจแล้ว เป็นบัญชีทดสอบ');
  assert.equal((await ok('admin/logs')).items.find((item) => item.id === event.id).notes, 1);
  // Everything is old now; the noted event stays, the rest goes.
  await db.prepare("UPDATE system_events SET last_at='2000-01-01T00:00:00.000Z'").bind().run();
  await call('state', 'demo-member', undefined, {});
  await cleanupEvents(db, {}, 'v1');
  assert.equal((await rows('SELECT count(*) AS total FROM system_events WHERE id=?', event.id))[0].total, 1);
  assert.equal((await rows('SELECT count(*) AS total FROM admin_notes'))[0].total, 1);
});

test('a large backlog of old events is removed in bounded statements', async (t) => {
  const { db, rows } = await setup(t);
  await db.exec(`INSERT INTO system_events(at,last_at,environment,version,module,level,code,outcome)
    SELECT '2000-01-01T00:00:00.000Z','2000-01-01T00:00:00.000Z','test','v1','app','info','OLD','success' FROM generate_series(1,11000)`);
  const removed = [];
  const counting = { prepare: (sql) => {
    const statement = db.prepare(sql);
    if (!sql.startsWith('DELETE FROM system_events')) return statement;
    return { bind: (...values) => ({ run: async () => {
      const result = await statement.bind(...values).run();
      removed.push(result.meta.changes);
      return result;
    } }) };
  } };
  assert.equal((await cleanupEvents(counting, {}, 'v1')).removed, 11000);
  assert.deepEqual(removed, [5000, 5000, 1000]);
  assert.equal((await rows("SELECT count(*) AS total FROM system_events WHERE code='OLD'"))[0].total, 0);
});

test('a log that cannot be written does not change the answer, and the status page says so', async (t) => {
  const { db, call, ok } = await setup(t);
  await db.exec('ALTER TABLE system_events RENAME COLUMN code TO code_gone');
  const refused = await call('state', 'stranger');
  assert.equal(refused.status, 403);
  await db.exec('ALTER TABLE system_events RENAME COLUMN code_gone TO code');
  const [source] = (await ok('admin/logs/summary')).sources;
  assert.equal(source.state, 'attention');
});

test('notices are counted once per request, and role, owner and deadline changes keep before and after', async (t) => {
  const { ok } = await setup(t);
  await ok('settings/assignments', 'demo-admin', { site_id: 'atlas', user_id: 'demo-colleague', assigned: true });
  const created = (await ok('admin/logs?module=notification')).items;
  assert.equal(created.length, 1);
  assert.equal(created[0].code, 'NOTIFICATION_CREATED');
  await ok('settings/members', 'demo-admin', { member_id: 'demo-colleague', display_name: 'ภัทร นที', role: 'lead', active: true, identity_subject: 'demo-colleague' });
  await ok('settings/periods/atlas-before', 'demo-admin', { site_id: 'atlas', starts_on: '2020-01-01', ends_on: '2020-01-07', due_local: '2020-01-07T17:00' });
  const history = (await ok('admin/audit')).items;
  const find = (action) => history.find((item) => item.action === action);
  assert.match(find('เปลี่ยนสิทธิ์สมาชิก').before, /บทบาท: สมาชิก/);
  assert.match(find('เปลี่ยนสิทธิ์สมาชิก').after, /บทบาท: หัวหน้าทีม/);
  assert.match(find('เปลี่ยนสิทธิ์สมาชิก').href, /^#profile\?member=demo-colleague$/);
  assert.ok(find('เปลี่ยนผู้รับผิดชอบไซต์').before);
  assert.equal(find('เปลี่ยนผู้รับผิดชอบไซต์').href, '#ctc?site=atlas');
  assert.match(find('แก้รอบรายงาน').before, /กำหนดส่ง: /);
  assert.match(find('แก้รอบรายงาน').after, /2020-01-07 17:00/);
});

test('through the real server: its settings and request id reach the application', async (t) => {
  const { createServer } = await import('../server.mjs');
  let seen;
  const application = { fetch: async (request, env) => { seen = env; return Response.json({ ok: true }); } };
  const server = createServer({ BAAI_PUBLIC_ORIGIN: 'https://team.example.test', DATABASE_URL: 'postgres://u@localhost/x',
    BAAI_LOG_VIEWER_SUBJECTS: 'a', BAAI_LOG_DESTINATION: 'b', BAAI_LOG_RETENTION_DAYS: '14' }, { database: {}, application });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  assert.equal(response.headers.get('x-request-id'), seen.requestId);
  assert.deepEqual([seen.BAAI_LOG_VIEWER_SUBJECTS, seen.BAAI_LOG_DESTINATION, seen.BAAI_LOG_RETENTION_DAYS], ['a', 'b', '14']);
  assert.equal(typeof seen.logOutput, 'function');
});

test('an event names and links the record it touched, only while the admin may open it', async (t) => {
  const { db, ok } = await setup(t);
  await ok('settings/assignments', 'demo-admin', { site_id: 'atlas', user_id: 'demo-colleague', assigned: true });
  const [event] = (await ok('admin/logs?module=notification')).items;
  const view = await ok('admin/logs/event?id=' + event.id);
  assert.equal(view.event.target.href, '#ctc?site=atlas');
  assert.match(view.event.target.title, /ATLAS/i);
  await db.exec("UPDATE sites_all SET deleted_at='2026-01-01T00:00:00.000Z', deleted_by='demo-admin', deleted_role='admin' WHERE id='atlas'");
  assert.equal((await ok('admin/logs/event?id=' + event.id)).event.target, null);
});

test('a server job tagged with one team is not shown to another team', async (t) => {
  const { db, ok } = await setup(t);
  const add = (team, jobId) => db.prepare(`INSERT INTO system_events(at,last_at,team_id,environment,version,module,level,code,outcome,job_id)
    SELECT ?,?,id,'x','x','job','info','FILE_CLEANUP_SUCCEEDED','success',? FROM teams WHERE slug=?`)
    .bind(new Date().toISOString(), new Date().toISOString(), jobId, team).run();
  await add('baai', 'job-baai');
  await add('other', 'job-other');
  for (const [who, mine, theirs] of [['demo-admin', 'job-baai', 'job-other'], ['other-admin', 'job-other', 'job-baai']]) {
    const seen = JSON.stringify([await ok('admin/logs', who), await ok('admin/logs/summary', who)]);
    assert.ok(seen.includes(mine), `${who} ${mine}`);
    assert.ok(!seen.includes(theirs), `${who} ${theirs}`);
  }
});
