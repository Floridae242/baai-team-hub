// The number of database statements must not grow with the number of rows shown, and what each person
// may see must stay the same.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const BAAI = '6ca3446a-a02b-48f8-b7c5-f19d77035307';
const at = (minute) => new Date(Date.UTC(2026, 2, 1, 0, minute)).toISOString();

async function setup(t) {
  const db = await testDB(t);
  let statements = 0;
  const watched = { ...db, prepare: (sql) => ({ bind: (...args) => {
    const real = db.prepare(sql).bind(...args);
    const count = (name) => () => { statements += 1; return real[name](); };
    return { ...real, first: count('first'), all: count('all'), run: count('run') };
  } }) };
  const get = async (path, who) => {
    statements = 0;
    const response = await worker.fetch(new Request(origin + '/api/' + path, { headers: { 'oai-authenticated-user-id': who } }),
      { DB: watched, BAAI_AUTH_MODE: 'sites' });
    assert.equal(response.status, 200, path);
    return { data: await response.json(), statements };
  };
  const run = (sql, ...args) => db.prepare(sql).bind(...args).run();
  return { db, get, run };
}

const notice = (run, n, kind, topic, read = null) => run(`INSERT INTO notifications(id,team_id,user_id,type,topic_kind,topic_id,actor_id,group_key,created_at,read_at)
  VALUES (?,?,'demo-member','mention',?,?,'demo-lead',?,?,?)`, 'n' + n, BAAI, kind, topic, 'g' + n, at(n), read);
const request = (run, id, requester, recipient, kind, source, title = 'ขอคำปรึกษา ' + id) => run(`INSERT INTO help_requests(id,team_id,request_key,kind,
  requester_id,recipient_id,source_kind,source_id,title,problem,status,created_at,updated_at) VALUES (?,?,?,'consult',?,?,?,?,?,'ปัญหา','waiting',?,?)`,
  id, BAAI, 'key-' + id, requester, recipient, kind, source, title, at(1), at(1));

test('the notification page costs the same however many notices it shows, and keeps who may see what', async (t) => {
  const { get, run } = await setup(t);
  await request(run, 'mine', 'demo-lead', 'demo-member', null, null, 'ช่วยดู Gateway');
  await request(run, 'theirs', 'demo-lead', 'demo-colleague', null, null, 'เรื่องของคนอื่น');
  await notice(run, 1, 'site', 'atlas');
  await notice(run, 2, 'help', 'mine');
  await notice(run, 3, 'help', 'theirs');
  await notice(run, 4, 'ndp', 'no-such-proposal');
  await notice(run, 5, 'skill', 'powerbi', at(9));
  const few = await get('notifications', 'demo-member');
  for (let n = 6; n < 40; n += 1) await notice(run, n, 'site', 'atlas');
  const many = await get('notifications', 'demo-member');
  assert.equal(many.statements, few.statements);
  // Newest first; a request between two other people and a missing target are left out.
  assert.deepEqual(few.data.items.map((item) => item.id), ['n5', 'n2', 'n1']);
  assert.deepEqual(Object.keys(few.data.items[0]),
    ['id', 'type', 'topic_kind', 'topic_id', 'anchor', 'events', 'created_at', 'read_at', 'actor_name', 'title', 'received']);
  assert.deepEqual(few.data.items.map((item) => item.received), [false, true, false]);
  assert.equal(few.data.items[1].title, 'ช่วยดู Gateway');
  assert.match(few.data.items[2].title, / · /);
});

test('help requests load their sources and history in a fixed number of statements', async (t) => {
  const { get, run } = await setup(t);
  const period = 'p-source';
  await run(`INSERT INTO reporting_periods(id,team_id,site_id,starts_on,ends_on,due_at) VALUES (?,?,'atlas','2020-01-01','2020-01-07','2020-01-07T10:00:00.000Z')`, period, BAAI);
  const sources = [['ctc', period], ['skill', 'powerbi'], ['ndp', 'no-such'], ['community', 'no-such'], [null, null]];
  for (const [index, [kind, id]] of sources.entries()) await request(run, 'r' + index, 'demo-member', 'demo-lead', kind, id);
  await run(`INSERT INTO help_request_events(id,team_id,request_id,actor_id,status,note,created_at) VALUES ('ev1',?,'r0','demo-member','waiting','ฝากดูด้วย',?)`, BAAI, at(2));
  const few = await get('state', 'demo-member');
  for (let n = 5; n < 45; n += 1) await request(run, 'r' + n, 'demo-member', 'demo-lead', ['ctc', 'skill'][n % 2], [period, 'powerbi'][n % 2]);
  const many = await get('state', 'demo-member');
  assert.equal(many.statements, few.statements);
  const found = Object.fromEntries(few.data.requests.map((item) => [item.id, item]));
  assert.deepEqual(Object.keys(found.r0.source), ['kind', 'id', 'title', 'parent']);
  assert.deepEqual([found.r0.source.kind, found.r0.source.id, found.r0.source.parent], ['ctc', period, 'atlas']);
  assert.equal(found.r1.source.parent, null);
  assert.deepEqual([found.r2.source, found.r3.source, found.r4.source], [null, null, null]);
  assert.deepEqual(found.r0.events.map((event) => event.note), ['ฝากดูด้วย']);
  assert.deepEqual(found.r1.events, []);
});

test('log pages keep every event once when many share a time and new ones arrive between pages', async (t) => {
  const { db, get } = await setup(t);
  const add = (n) => db.prepare(`INSERT INTO system_events(at,last_at,team_id,environment,version,module,level,code,outcome,request_id)
    VALUES (?,?,?,'t','v','api','error','API_ERROR','failed',?)`).bind(at(0), at(0), BAAI, 'ref-' + n).run();
  for (let n = 0; n < 130; n += 1) await add(n);
  const seen = [];
  let before = '';
  for (let page = 0; page < 5; page += 1) {
    const { data } = await get('admin/logs' + before, 'demo-admin');
    seen.push(...data.items.map((item) => item.request_id));
    if (!data.has_more) break;
    before = '?before=' + data.items.at(-1).id;
    await add(1000 + page);
  }
  const old = seen.filter((ref) => Number(ref.slice(4)) < 130);
  assert.equal(old.length, 130);
  assert.equal(new Set(seen).size, seen.length);
});

test('a database that is too slow or has no free connection answers 503, not an unexplained 500', async () => {
  const failing = (error) => ({ prepare: () => ({ bind: () => ({ first: async () => { throw error; }, all: async () => { throw error; },
    run: async () => { throw error; } }) }) });
  for (const error of [Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014' }),
    new Error('timeout exceeded when trying to connect')]) {
    const response = await worker.fetch(new Request(origin + '/api/state', { headers: { 'oai-authenticated-user-id': 'demo-member' } }),
      { DB: failing(error), BAAI_AUTH_MODE: 'sites', logOutput: () => {} });
    assert.equal(response.status, 503);
    const body = await response.json();
    assert.match(body.error, /ฐานข้อมูลตอบช้า.*รหัสอ้างอิง/);
    assert.ok(!JSON.stringify(body).includes('statement timeout'));
  }
});
