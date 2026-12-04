import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createPglite } from '../db/adapter.mjs';
import { migrate } from '../db/migrate.mjs';
import { testDB } from './support/db.mjs';
import { BAAI, OTHER, seedDemo, seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';
const standardDemand = {
  site_id: 'atlas', title: 'Data Quality', description: 'Review data quality rules',
  priority: 'high', starts_on: '2030-01-02', ends_on: '2030-02-10', status: 'open',
};
const standardUpdate = {
  work_status: 'risk', summary: 'อัปเดตข้อมูลสมมติ', impact: 'รอตรวจข้อมูล',
  next_action: 'นัดตรวจร่วมกับลูกค้า', followup_owner_id: 'demo-member', followup_on: '2030-01-03',
};

async function req(db, path, who, body, options = {}) {
  const headers = new Headers(who ? { 'oai-authenticated-user-id': who } : {});
  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    if (options.origin !== null) headers.set('Origin', options.origin || origin);
  }
  const response = await worker.fetch(new Request(origin + '/api' + path, {
    headers,
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  }), { DB: options.database || db, BAAI_AUTH_MODE: 'sites', TEAM_SLUG: options.team, BAAI_BOOTSTRAP_ADMIN_SUBJECT: options.bootstrap });
  return { status: response.status, data: await response.json() };
}

test('active membership is required for reads and writes, with no automatic role', async (t) => {
  const db = await testDB(t);
  assert.equal((await req(db, '/state')).status, 401);
  const before = (await db.prepare('SELECT count(*) AS total FROM users').bind().first()).total;
  assert.equal((await req(db, '/state', 'not-provisioned')).status, 403);
  assert.equal((await db.prepare('SELECT count(*) AS total FROM users').bind().first()).total, before);
  assert.equal((await req(db, '/state', 'demo-member')).data.user.role, 'member');
  assert.equal((await req(db, '/settings', 'demo-member')).status, 403);
  // A lead manages sites and periods from the same screen, without seeing account codes.
  const asLead = await req(db, '/settings', 'demo-lead');
  assert.equal(asLead.status, 200);
  assert.ok(asLead.data.members.every((row) => row.identity_subject === undefined));
  const member = { member_id: 'demo-member', identity_subject: 'demo-member',
    display_name: 'มินตรา ใจดี', role: 'member', active: false };
  // Work still held blocks the plain form; the Admin Center hands it over first.
  assert.equal((await req(db, '/settings/members', 'demo-admin', member)).status, 409);
  const handOver = { action: 'member.deactivate', ids: ['demo-member'], transfer_to: 'demo-lead', reason: 'ย้ายทีม' };
  const shown = (await req(db, '/admin/action', 'demo-admin', { ...handOver, preview: true })).data;
  assert.equal((await req(db, '/admin/action', 'demo-admin', { ...handOver, expected: shown.expected })).status, 200);
  assert.equal((await req(db, '/state', 'demo-member')).status, 403);
  assert.equal((await req(db, '/skills/powerbi/assessment', 'demo-member', { level: 0 })).status, 403);
});

test('CTC derives status from independent periods, supports late submission and protects assignments', async (t) => {
  const db = await testDB(t);
  const { data } = await req(db, '/state', 'demo-member');
  const byId = Object.fromEntries(data.periods.map((period) => [period.id, period]));
  assert.equal(byId['sora-late'].report_status, 'overdue');
  assert.equal(byId['sora-late'].customer_name, 'โซระ ซัพพลาย');
  assert.equal(byId['atlas-open'].report_status, 'pending');
  assert.equal(byId['lumen-waived'].report_status, 'waived');
  assert.equal(byId['atlas-before'].report_status, 'submitted');
  assert.equal((await req(db, '/periods/atlas-open/update', 'demo-colleague', standardUpdate)).status, 403);
  assert.equal((await req(db, '/periods/lumen-waived/update', 'demo-colleague', standardUpdate)).status, 409);
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-member', {
    ...standardUpdate, followup_owner_id: '', needs_followup: true,
  })).status, 400);
  const attempts = await Promise.all([
    req(db, '/periods/sora-late/update', 'demo-member', standardUpdate),
    req(db, '/periods/sora-late/update', 'demo-member', standardUpdate),
  ]);
  assert.deepEqual(attempts.map((item) => item.status), [200, 200]);
  assert.equal(attempts[0].data.id, attempts[1].data.id);
  const before = (await req(db, '/periods/sora-late', 'demo-member')).data;
  assert.equal(before.report_status, 'submitted');
  assert.ok(before.submitted_at > before.due_at);
  const edit = { ...standardUpdate, version: before.updated_at, summary: 'แก้ไขรายงานเดิม' };
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-member', edit)).status, 200);
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-member', { ...edit, summary: 'stale' })).status, 409);
  const after = (await req(db, '/periods/sora-late', 'demo-member')).data;
  assert.equal(after.submitted_at, before.submitted_at);
  assert.equal(after.summary, edit.summary);
  assert.equal((await db.prepare("SELECT count(*) AS total FROM site_updates WHERE period_id='sora-late'").bind().first()).total, 1);
});

test('NDP permits later sales enrichment and prevents a different author or origin from editing', async (t) => {
  const db = await testDB(t);
  const body = { type: 'skill', title: 'Control totals', problem: 'Faster QA', team_use: 'Check releases' };
  assert.equal((await req(db, '/proposals', 'demo-member', body, { origin: 'https://other.example' })).status, 403);
  assert.equal((await req(db, '/proposals', 'demo-member', body, { origin: null })).status, 403);
  assert.equal((await req(db, '/proposals', 'demo-member', { ...body, reference_url: 'javascript:void(0)' })).status, 400);
  const created = await req(db, '/proposals', 'demo-member', body);
  assert.equal(created.status, 200);
  const path = '/proposals/' + created.data.id;
  const existing = (await req(db, path, 'demo-lead')).data;
  assert.equal(existing.target_customers, null);
  const update = { ...body, version: existing.updated_at, target_customers: 'ลูกค้าค้าปลีกสมมติ', sales_note: 'ทดลองขายบริการตรวจข้อมูล' };
  assert.equal((await req(db, path, 'demo-lead', update)).status, 200);
  assert.equal((await req(db, path, 'demo-member', update)).status, 409);
  const shared = (await req(db, path, 'demo-colleague')).data;
  assert.equal(shared.sales_note, update.sales_note);
  assert.equal(shared.author_id, 'demo-member');
  assert.equal(shared.updated_by_name, 'นที วัฒน์');
});

test('all active BAAI roles can add sites and NDP proposals with team and ownership boundaries', async (t) => {
  const db = await testDB(t);
  const site = { name: 'Fictional site', site_code: 'ROLE', customer_name: 'Fictional customer', cadence: 'monthly', active: true };
  const proposal = { type: 'technology', title: 'Stock checks', problem: 'Delayed files', team_use: 'Pilot at Atlas' };
  await db.prepare('UPDATE memberships SET can_propose=0 WHERE team_id=?').bind(BAAI).run();
  for (const actor of ['demo-member', 'demo-lead', 'demo-admin']) {
    const createdSite = await req(db, '/settings/sites', actor, { ...site, site_code: actor });
    assert.equal(createdSite.status, 200);
    const createdProposal = await req(db, '/proposals', actor, proposal);
    assert.equal(createdProposal.status, 200);
    const path = '/proposals/' + createdProposal.data.id;
    const saved = await req(db, path, actor);
    const edit = { ...proposal, title: 'Updated stock checks', version: saved.data.updated_at };
    assert.equal((await req(db, path, 'other-lead', edit)).status, 403);
    assert.equal((await req(db, path, actor, edit)).status, 200);
    assert.equal((await req(db, '/settings/sites/' + createdSite.data.id, actor, { ...site, site_code: actor })).status,
      actor === 'demo-member' ? 403 : 200);
  }
  await db.prepare("UPDATE memberships SET active=0 WHERE team_id=? AND user_id='demo-member'").bind(BAAI).run();
  for (const [path, body] of [['/settings/sites', site], ['/proposals', proposal]]) {
    assert.equal((await req(db, path, undefined, body)).status, 401);
    assert.equal((await req(db, path, 'other-lead', body)).status, 403);
    assert.equal((await req(db, path, 'demo-member', body)).status, 403);
  }
  assert.equal((await req(db, '/settings/sites', 'other-lead', site, { team: 'other' })).status, 200);
  assert.equal((await req(db, '/proposals', 'other-admin', proposal, { team: 'other' })).status, 403);
  assert.equal((await req(db, '/proposals', 'other-lead', proposal, { team: 'other' })).status, 200);
});

test('lead opens and closes demand, members change only their own assessment, zero stays distinct', async (t) => {
  const db = await testDB(t);
  const proposed = await req(db, '/skills', 'demo-member', standardDemand);
  assert.equal(proposed.status, 200);
  assert.equal((await req(db, '/skills/' + proposed.data.id, 'demo-member')).data.confirmed_at, null);
  assert.equal((await req(db, `/skills/${proposed.data.id}/confirm`, 'demo-member', standardDemand)).status, 403);
  const byAdmin = await req(db, '/skills', 'demo-admin', standardDemand);
  assert.ok((await req(db, '/skills/' + byAdmin.data.id, 'demo-admin')).data.confirmed_at);
  assert.equal((await req(db, '/skills', 'demo-lead', { ...standardDemand, ends_on: '2029-10-10' })).status, 400);
  assert.equal((await req(db, '/skills', 'demo-lead', { ...standardDemand, ends_on: '2030-02-30' })).status, 400);
  const created = await req(db, '/skills', 'demo-lead', standardDemand);
  assert.equal(created.status, 200);
  const path = '/skills/' + created.data.id;
  assert.equal((await req(db, path + '/assessment', 'demo-member', { level: '0' })).status, 400);
  assert.equal((await req(db, path + '/assessment', 'demo-member', { level: 1.5 })).status, 400);
  assert.equal((await req(db, path + '/assessment', 'demo-member', { user_id: 'demo-colleague', level: 0 })).status, 403);
  assert.equal((await req(db, path + '/assessment', 'demo-member', { level: 0 })).status, 200);
  const summary = (await req(db, path, 'demo-lead')).data;
  assert.equal(summary.answered, 1);
  assert.equal(summary.priority, 'high');
  const levels = Object.fromEntries(summary.results.map(({ id, level }) => [id, level]));
  assert.equal(levels['demo-member'], 0);
  assert.equal(levels['demo-colleague'], null);
  assert.equal((await req(db, path, 'demo-colleague')).data.results, undefined);
  assert.equal((await req(db, path, 'demo-admin')).data.results, undefined);
  assert.equal((await req(db, path + '/assessment', 'demo-member', { level: 4 })).status, 200);
  assert.equal((await db.prepare('SELECT count(*) AS total FROM skill_assessments WHERE demand_id=?').bind(created.data.id).first()).total, 1);
  const close = { ...standardDemand, status: 'closed', version: summary.updated_at };
  assert.equal((await req(db, path, 'demo-lead', close)).status, 200);
  assert.equal((await req(db, path + '/assessment', 'demo-colleague', { level: 2 })).status, 409);
  assert.equal((await req(db, path + '/assessment', 'demo-member', { level: 1 })).status, 409);
  assert.equal((await req(db, path, 'demo-member')).data.my_level, 4);
});

test('cross-team reads and writes fail even with known record, site, and membership IDs', async (t) => {
  const db = await testDB(t);
  const allowed = await req(db, '/skills/other-demand', 'other-lead', undefined, { team: 'other' });
  assert.equal(allowed.status, 200);
  assert.equal((await req(db, '/state', 'demo-member', undefined, { team: 'other' })).status, 403);
  assert.equal((await req(db, '/state', 'other-lead')).status, 403);
  const { data } = await req(db, '/state', 'demo-admin');
  assert.doesNotMatch(JSON.stringify(data), /Other tenant|other-demand|other-proposal|other-period/);
  for (const path of ['/skills/other-demand', '/proposals/other-proposal', '/periods/other-period']) {
    assert.equal((await req(db, path, 'demo-lead')).status, 404);
  }
  const attempts = [
    ['/periods/other-period/update', 'demo-member', standardUpdate],
    ['/proposals/other-proposal', 'demo-member', {}],
    ['/skills/other-demand', 'demo-lead', standardDemand],
    ['/skills/other-demand/assessment', 'demo-member', { level: 0 }],
    ['/skills', 'demo-lead', { ...standardDemand, site_id: 'other-site' }],
    ['/settings/sites/other-site', 'demo-admin', { name: 'changed', site_code: 'NEW', customer_name: 'changed', cadence: 'weekly', active: true }],
    ['/settings/assignments', 'demo-admin', { site_id: 'atlas', user_id: 'other-lead', assigned: true }],
    ['/settings/members', 'demo-admin', { member_id: 'other-lead', identity_subject: 'other-lead', display_name: 'changed', role: 'admin', active: false }],
  ];
  for (const [path, actor, fields] of attempts) assert.equal((await req(db, path, actor, fields)).status, 404, path);
  await assert.rejects(db.prepare('INSERT INTO site_assignments VALUES (?,?,?)').bind(BAAI, 'other-site', 'demo-member').run(), { code: '23503' });
  await assert.rejects(db.prepare('INSERT INTO skill_assessments VALUES (?,?,?,?,?,?)').bind(OTHER, 'powerbi', 'other-lead', 2, null, new Date().toISOString()).run(), { code: '23503' });
});

test('admin configures sites and assignments, rejects overlapping periods and converts Bangkok time', async (t) => {
  const db = await testDB(t);
  const siteBody = { site_code: 'TEST-22', name: 'Mobile site', customer_name: 'Fictional', cadence: 'monthly', active: true };
  const site = await req(db, '/settings/sites', 'demo-admin', siteBody);
  assert.equal(site.status, 200);
  const id = site.data.id;
  assert.equal((await req(db, '/settings/sites', 'demo-admin', siteBody)).status, 409);
  const setup = { site_id: id, starts_on: '2024-02-01', ends_on: '2024-02-29', due_local: '2024-03-01T00:30' };
  const period = await req(db, '/settings/periods', 'demo-admin', setup);
  assert.equal(period.status, 200);
  const found = (await req(db, '/periods/' + period.data.id, 'demo-member')).data;
  assert.equal(found.due_at, '2024-02-29T17:30:00.000Z');
  assert.equal((await req(db, '/settings/periods', 'demo-admin', { ...setup, starts_on: '2024-02-29' })).status, 409);
  const next = await req(db, '/settings/periods', 'demo-admin', {
    ...setup, starts_on: '2024-03-01', ends_on: '2024-03-31', due_local: '2024-04-01T00:30',
  });
  assert.equal(next.status, 200);
  assert.equal((await req(db, '/settings/periods/' + next.data.id, 'demo-admin', { ...setup, starts_on: '2024-02-28' })).status, 409);
  const assignment = { site_id: id, user_id: 'demo-member' };
  assert.equal((await req(db, '/settings/assignments', 'demo-member', { ...assignment, assigned: true })).status, 403);
  assert.equal((await req(db, '/settings/assignments', 'demo-admin', { ...assignment, assigned: true })).status, 200);
  assert.equal((await req(db, '/periods/' + period.data.id, 'demo-member')).data.can_edit, 1);
  assert.equal((await req(db, '/settings/assignments', 'demo-admin', { ...assignment, assigned: false })).status, 200);
  assert.equal((await req(db, '/periods/' + period.data.id, 'demo-member')).data.can_edit, 0);
});

test('writes persist after reopening the same database', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'baai-persist-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const open = async () => {
    const db = await createPglite({ dataDir: folder });
    await migrate(db);
    await seedDemo(db);
    return db;
  };
  const initial = await open();
  assert.equal((await req(initial, '/skills/powerbi/assessment', 'demo-member', { level: 0 })).status, 200);
  await initial.close();
  const reopened = await open();
  try {
    assert.equal((await req(reopened, '/skills/powerbi', 'demo-member')).data.my_level, 0);
  } finally {
    await reopened.close();
  }
});

test('first admin is explicitly provisioned by the configured authenticated subject only', async (t) => {
  const db = await testDB(t, { seed: false });
  const config = { bootstrap: 'approved' };
  const name = { display_name: 'ผู้ดูแลทดสอบ' };
  assert.equal((await req(db, '/state', 'approved', undefined, config)).data.can_bootstrap, true);
  assert.equal((await req(db, '/state', 'other', undefined, config)).data.can_bootstrap, false);
  assert.equal((await req(db, '/bootstrap', 'other', name, config)).status, 403);
  assert.equal((await req(db, '/bootstrap', 'approved', name, { ...config, origin: null })).status, 403);
  assert.equal((await req(db, '/bootstrap', 'approved', name, config)).status, 200);
  assert.equal((await req(db, '/state', 'approved')).data.user.role, 'admin');
  assert.equal((await req(db, '/bootstrap', 'approved', name, config)).status, 403);
  const events = (await db.prepare("SELECT actor_id,target_id FROM audit_events WHERE action='admin_bootstrapped'").bind().all()).results;
  assert.equal(events.length, 1);
  assert.equal(events[0].actor_id, events[0].target_id);
});

// Runs `change` just before the first matching statement, or before the batch that holds it.
function changeBeforeStatement(db, match, change) {
  let checked = false;
  const before = async (statements) => {
    if (checked || !statements.some(({ sql }) => match.test(sql))) return;
    checked = true;
    await change();
  };
  const wrap = (statement) => ({
    ...statement,
    first: async () => { await before([statement]); return statement.first(); },
    all: async () => { await before([statement]); return statement.all(); },
    run: async () => { await before([statement]); return statement.run(); },
  });
  const database = {
    prepare: (sql) => ({ bind: (...args) => wrap(db.prepare(sql).bind(...args)) }),
    batch: async (statements) => { await before(statements); return db.batch(statements); },
  };
  return { database, triggered: () => checked };
}

test('mutations use current membership and role even if permission changes after the request starts', async (t) => {
  const standardProposal = { type: 'skill', title: 'Control totals', problem: 'Faster QA', team_use: 'Check releases' };
  const site = { site_code: 'NEW-99', name: 'Test site', customer_name: 'Fictional', cadence: 'monthly', active: true };
  const newMember = { identity_subject: 'test-actor', display_name: 'Test Actor', role: 'lead', active: true };
  const actions = [
    ['/periods/sora-late/update', 'demo-member', standardUpdate, /INSERT INTO site_updates/, 'site_updates'],
    ['/proposals', 'demo-member', standardProposal, /INSERT INTO ndp_proposals/, 'ndp_proposals'],
    ['/skills', 'demo-lead', standardDemand, /INSERT INTO skill_demands/, 'skill_demands'],
    ['/skills/powerbi/assessment', 'demo-member', { level: 0 }, /INSERT INTO skill_assessments/, 'skill_assessments'],
    ['/learning', 'demo-member', { title: 'Test course', issuer: 'Test', completed_on: '2026-01-01' }, /INSERT INTO learning_records/, 'learning_records'],
    ['/settings/members', 'demo-admin', newMember, /INSERT INTO users/, 'users'],
    ['/settings/sites', 'demo-member', site, /INSERT INTO sites/, 'sites'],
    ['/settings/assignments', 'demo-admin', { user_id: 'demo-lead', site_id: 'atlas', assigned: true },
      /INSERT INTO site_assignments/, 'site_assignments'],
    ['/settings/periods', 'demo-admin', { site_id: 'atlas', starts_on: '2030-01-01', ends_on: '2030-01-07', due_local: '2030-01-08T15:00' },
      /INSERT INTO reporting_periods/, 'reporting_periods'],
  ];
  for (const [path, actor, body, match, table] of actions) {
    await t.test(path, async (sub) => {
      const db = await testDB(sub);
      const before = (await db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).bind().first()).total;
      const { database, triggered } = changeBeforeStatement(db, match, async () => {
        const change = actor === 'demo-member' ? 'active=0' : "role='member'";
        await db.prepare(`UPDATE memberships SET ${change} WHERE team_id=? AND user_id=?`).bind(BAAI, actor).run();
      });
      assert.equal((await req(db, path, actor, body, { database })).status, 403);
      assert.equal(triggered(), true);
      assert.equal((await db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).bind().first()).total, before);
    });
  }
});

test('privileged reads recheck role before retrieving sensitive fields', async (t) => {
  for (const [path, actor, match] of [
    ['/skills/powerbi', 'demo-lead', /SELECT u.id,u.display_name,m.active,a.level/],
    ['/settings', 'demo-admin', /SELECT u.id,u.display_name,u.identity_subject/],
  ]) {
    const db = await testDB(t);
    const { database, triggered } = changeBeforeStatement(db, match, async () => {
      await db.prepare("UPDATE memberships SET role='member' WHERE team_id=? AND user_id=?").bind(BAAI, actor).run();
    });
    const result = await req(db, path, actor, undefined, { database });
    assert.equal(triggered(), true);
    assert.equal(result.status, 403);
    assert.deepEqual(Object.keys(result.data), ['error']);
  }
});

test('simultaneous enrollment creates one membership without replacing the winning role', async (t) => {
  const db = await testDB(t);
  const member = { identity_subject: 'test-duplicate', display_name: 'Test User', role: 'member', active: true };
  const candidates = [member, { ...member, role: 'lead', display_name: 'Test Lead' }];
  const results = await Promise.all(candidates.map((body) => req(db, '/settings/members', 'demo-admin', body)));
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
  const winner = candidates[results.findIndex(({ status }) => status === 200)];
  const saved = (await req(db, '/settings', 'demo-admin')).data.members.filter((m) => m.identity_subject === member.identity_subject);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].role, winner.role);
  assert.equal(saved[0].display_name, winner.display_name);
});

test('malformed database-bound input returns a client error without writing data', async (t) => {
  const db = await testDB(t);
  const period = { site_id: 'atlas', starts_on: '2030-01-01', ends_on: '2030-01-07', due_local: '2030-01-08T15:00' };
  const invalid = [
    ['/periods/sora-late/update', 'demo-member', { ...standardUpdate, version: {} }],
    ['/periods/sora-late/update', 'demo-member', { ...standardUpdate, followup_on: false }],
    ['/periods/sora-late/update', 'demo-member', { ...standardUpdate, needs_followup: 'false' }],
    ['/skills', 'demo-lead', { ...standardDemand, site_id: {} }],
    ['/settings/periods', 'demo-admin', { ...period, site_id: [] }],
    ['/settings/periods', 'demo-admin', { ...period, waived: 'false' }],
    ['/settings/members', 'demo-admin', { member_id: true, identity_subject: 'unexpected', display_name: 'Invalid', role: 'lead', active: true }],
  ];
  for (const [path, actor, body] of invalid) assert.equal((await req(db, path, actor, body)).status, 400, path);
  const empty = await worker.fetch(new Request(origin + '/api/proposals', {
    method: 'POST', headers: { 'oai-authenticated-user-id': 'demo-member', Origin: origin, 'Content-Type': 'application/json' },
  }), { DB: db, BAAI_AUTH_MODE: 'sites' });
  assert.equal(empty.status, 400);
  const caseInsensitive = await worker.fetch(new Request(origin + '/api/proposals', {
    method: 'POST',
    headers: { 'oai-authenticated-user-id': 'demo-member', Origin: origin, 'Content-Type': 'Application/JSON; charset=UTF-8' },
    body: JSON.stringify({ type: 'skill', title: 'Test', problem: 'Test', team_use: 'Test' }),
  }), { DB: db, BAAI_AUTH_MODE: 'sites' });
  assert.equal(caseInsensitive.status, 200);
  assert.equal((await db.prepare('SELECT COUNT(*) AS total FROM users WHERE identity_subject=?').bind('unexpected').first()).total, 0);
  assert.equal((await db.prepare("SELECT COUNT(*) AS total FROM site_updates WHERE period_id='sora-late'").bind().first()).total, 0);
});

test('community topics, replies, and helpful votes persist with team and moderator boundaries', async (t) => {
  const db = await testDB(t);
  const body = { category: 'question', title: 'แนวทางตรวจรายงานก่อนแชร์', body: 'ตรวจความถูกต้องของตัวเลข' };
  const created = await req(db, '/community', 'demo-member', body);
  assert.equal(created.status, 200);
  const path = '/community/' + created.data.id;
  assert.equal((await req(db, '/community?q=' + encodeURIComponent('ตรวจความ') + '&category=question', 'demo-colleague')).data.topics.length, 1);
  assert.equal((await req(db, '/community?category=idea', 'demo-colleague')).data.topics.length, 0);
  assert.equal((await req(db, '/community?page=-1', 'demo-colleague')).status, 400);
  assert.equal((await req(db, path, 'other-lead', undefined, { team: 'other' })).status, 404);
  assert.equal((await req(db, path + '/reply', 'other-lead', { body: 'ข้อมูลต่างทีม' }, { team: 'other' })).status, 404);
  const reply = await req(db, path + '/reply', 'demo-colleague', { body: 'ลองเทียบกับชุดข้อมูลต้นทาง' });
  assert.equal(reply.status, 200);
  await Promise.all([0, 1].map(() => req(db, path + '/helpful', 'demo-colleague', { enabled: true })));
  const found = (await req(db, path, 'demo-colleague')).data;
  assert.equal(found.replies.length, 1);
  assert.equal(found.replies[0].body, 'ลองเทียบกับชุดข้อมูลต้นทาง');
  assert.equal(found.topic.helpful_count, 1);
  assert.equal(found.topic.helpful_by_me, 1);
  assert.equal((await req(db, path, 'demo-member')).data.topic.helpful_by_me, 0);
  assert.equal((await req(db, path + '/helpful', 'demo-colleague', { enabled: false })).status, 200);
  assert.equal((await req(db, path + '/status', 'demo-member', { status: 'closed' })).status, 403);
  assert.equal((await req(db, path + '/status', 'demo-lead', { status: 'closed' })).status, 200);
  assert.equal((await req(db, path + '/reply', 'demo-colleague', { body: 'กระทู้ปิดแล้ว' })).status, 409);
  assert.equal((await req(db, '/state', 'demo-admin')).data.recent_topics[0].id, created.data.id);
  await assert.rejects(db.prepare('INSERT INTO community_helpful_votes VALUES(?,?,?)').bind(OTHER, created.data.id, 'other-lead').run(), { code: '23503' });
});

test('question owners can choose, replace, and clear a single answer with team and topic isolation', async (t) => {
  const db = await testDB(t);
  const makeTopic = async (category, title, actor = 'demo-member', options) => {
    const result = await req(db, '/community', actor, { category, title, body: 'รายละเอียด' }, options);
    assert.equal(result.status, 200);
    return '/community/' + result.data.id;
  };
  const reply = async (path, body, actor = 'demo-colleague', options) => {
    assert.equal((await req(db, path + '/reply', actor, { body }, options)).status, 200);
    return (await req(db, path, actor, undefined, options)).data.replies.find((entry) => entry.body === body);
  };
  const question = await makeTopic('question', 'จะตรวจข้อมูลอย่างไร');
  const otherQuestion = await makeTopic('question', 'คำถามอื่น');
  const knowledge = await makeTopic('knowledge', 'เอกสารทีม');
  const otherTeam = await makeTopic('question', 'คำถามอีกทีม', 'other-lead', { team: 'other' });
  const first = await reply(question, 'ตรวจจำนวนแถวก่อน');
  const second = await reply(question, 'เทียบยอดรวมกับรายงานต้นทาง');
  const unrelated = await reply(otherQuestion, 'คำตอบคนละกระทู้');
  const crossTeam = await reply(otherTeam, 'คำตอบอีกทีม', 'other-lead', { team: 'other' });
  const choose = (id, actor = 'demo-member', accepted = true, path = question) =>
    req(db, path + '/solution', actor, { reply_id: id, accepted });

  assert.equal((await choose(first.id, 'demo-colleague')).status, 403);
  assert.equal((await choose(first.id, 'demo-lead')).status, 403);
  assert.equal((await choose(unrelated.id)).status, 404);
  assert.equal((await choose(crossTeam.id)).status, 404);
  assert.equal((await choose(first.id, 'demo-member', true, knowledge)).status, 409);
  assert.equal((await choose(first.id)).status, 200);
  const entry = (await req(db, question, 'demo-colleague')).data;
  assert.equal(entry.solution.id, first.id);
  assert.equal(entry.topic.reply_count, 2);
  assert.equal((await req(db, '/community?resolution=resolved', 'demo-colleague')).data.topics[0].id, entry.topic.id);
  assert.equal((await req(db, '/community?resolution=unresolved', 'demo-colleague')).data.topics.length, 1);
  assert.equal((await choose(second.id)).status, 200);
  assert.equal((await choose(first.id, 'demo-member', false)).status, 200);
  assert.equal((await req(db, question, 'demo-member')).data.solution.id, second.id);
  assert.equal((await choose(second.id, 'demo-member', false)).status, 200);
  assert.equal((await req(db, question, 'demo-colleague')).data.solution, null);
  assert.equal((await req(db, '/community?resolution=unresolved', 'demo-colleague')).data.topics.length, 2);
  assert.equal((await req(db, otherQuestion + '/status', 'demo-lead', { status: 'closed' })).status, 200);
  assert.equal((await req(db, '/community?resolution=unresolved', 'demo-colleague')).data.topics.length, 1);
  assert.equal((await req(db, '/community?resolution=invalid', 'demo-colleague')).status, 400);
});

test('admins can write any CTC report and edit any NDP proposal without taking authorship', async (t) => {
  const db = await testDB(t);
  const audits = async () => (await db.prepare("SELECT action,actor_id FROM audit_events WHERE action LIKE '%admin_edit' ORDER BY action").bind().all()).results
    .map((row) => `${row.action}:${row.actor_id}`);

  const open = (await req(db, '/periods/sora-late', 'demo-admin')).data;
  assert.equal(open.can_edit, 1);
  assert.equal(open.assigned, 0);
  assert.equal((await req(db, '/periods/sora-late', 'demo-lead')).data.can_edit, 1);
  assert.equal((await req(db, '/periods/sora-late', 'demo-colleague')).data.can_edit, 0);
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-colleague', standardUpdate)).status, 403);
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-member', standardUpdate)).status, 200);
  assert.deepEqual(await audits(), []);

  const report = (await req(db, '/periods/sora-late', 'demo-admin')).data;
  const edit = { ...standardUpdate, version: report.updated_at, summary: 'ผู้ดูแลแก้ให้ถูกต้อง' };
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-admin', edit)).status, 200);
  assert.equal((await req(db, '/periods/sora-late/update', 'demo-admin', { ...edit, summary: 'stale' })).status, 409);
  const corrected = (await req(db, '/periods/sora-late', 'demo-member')).data;
  assert.equal(corrected.summary, edit.summary);
  assert.equal(corrected.author_name, report.author_name);
  assert.equal((await req(db, '/periods/atlas-open/update', 'demo-admin', standardUpdate)).status, 200);

  const body = { type: 'skill', title: 'Control totals', problem: 'Faster QA', team_use: 'Check releases' };
  const created = await req(db, '/proposals', 'demo-member', body);
  const path = '/proposals/' + created.data.id;
  const saved = (await req(db, path, 'demo-admin')).data;
  const change = { ...body, title: 'Control totals v2', version: saved.updated_at };
  assert.equal((await req(db, path, 'demo-admin', change)).status, 200);
  assert.equal((await req(db, path, 'demo-admin', change)).status, 409);
  const proposal = (await req(db, path, 'demo-member')).data;
  assert.equal(proposal.title, change.title);
  assert.equal(proposal.author_id, 'demo-member');
  assert.deepEqual(await audits(), ['ctc.report.admin_edit:demo-admin', 'ctc.report.admin_edit:demo-admin',
    'ndp.proposal.admin_edit:demo-admin']);
  assert.equal((await req(db, path, 'other-admin', change, { team: 'other' })).status, 404);
});

test('text PostgreSQL cannot store is a client error, not a server fault', async (t) => {
  const db = await testDB(t);
  const total = async () => (await db.prepare('SELECT COUNT(*) AS total FROM community_topics').bind().first()).total;
  const result = await req(db, '/community', 'demo-member', { category: 'idea', title: 'a\u0000b', body: 'text' });
  assert.equal(result.status, 400);
  assert.equal(await total(), 0);
  assert.ok([400, 404].includes((await req(db, '/community/%00', 'demo-member')).status));
  assert.equal((await req(db, '/knowledge?q=a%00b', 'demo-member')).status, 400);
});

test('a write conflict that outlasts the retries asks the user to try again', async (t) => {
  const db = await testDB(t);
  await seedKnowledge(db);
  const database = {
    prepare: db.prepare,
    batch: async () => { throw Object.assign(new Error('could not serialize access'), { code: '40001' }); },
  };
  const result = await req(db, '/knowledge/demo-insight-report-handover/comments', 'demo-member', { body: 'x' }, { database });
  assert.equal(result.status, 409);
  assert.match(result.data.error, /ลองอีกครั้ง/);
});

test('community search matches accented text exactly as it was typed', async (t) => {
  const db = await testDB(t);
  const created = await req(db, '/community', 'demo-member', { category: 'idea', title: 'CAFÉ ΔΕΛΤΑ report', body: 'text' });
  for (const query of ['CAFÉ', 'ΔΕΛΤΑ', 'cafÉ', 'REPORT']) {
    const found = (await req(db, '/community?q=' + encodeURIComponent(query), 'demo-member')).data.topics;
    assert.deepEqual(found.map((topic) => topic.id), [created.data.id], query);
  }
});
