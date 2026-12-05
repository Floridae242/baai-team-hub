// The TypeScript types of the migrated calendar describe what the API really sends, and the moved server code
// answers as before. The rollback setting only appears when an operator sets it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testDB } from './support/db.mjs';
import { seedKnowledge } from '../scripts/seed.mjs';
import worker from '../dist/server/index.js';

const origin = 'https://team.example.test';

async function setup(t, env = {}) {
  const db = await testDB(t);
  await seedKnowledge(db, new Date('2026-03-15T05:00:00Z'));
  return async (path, who, body) => {
    const response = await worker.fetch(new Request(origin + '/api/' + path, {
      headers: { 'oai-authenticated-user-id': who, Origin: origin, ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    }), { DB: db, BAAI_AUTH_MODE: 'sites', ...env });
    return { status: response.status, data: await response.json() };
  };
}

const text = (value) => typeof value === 'string';
const textOrNull = (value) => value === null || text(value);
const flag = (value) => value === 0 || value === 1;
const oneOf = (...options) => (value) => options.includes(value);
const day = (value) => text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const shapes = {
  members: { id: text, display_name: text },
  sites: { id: text, site_code: text, name: text, can_edit: flag, assignees: Array.isArray },
  periods: { id: text, site_id: text, site_code: text, site_name: text, starts_on: day, ends_on: day, due_at: text,
    report_status: oneOf('submitted', 'pending', 'overdue', 'waived'), assigned: flag, followup_on: textOrNull,
    followup_owner_id: textOrNull, followup_owner_name: textOrNull, next_action: textOrNull },
  demands: { id: text, site_id: textOrNull, site_name: textOrNull, title: text, status: text, priority: oneOf('high', 'medium', 'low'),
    starts_on: textOrNull, ends_on: textOrNull, confirmed_at: textOrNull, my_level: (value) => value === null || Number.isInteger(value) },
  requests: { id: text, kind: oneOf('consult', 'assign'), title: text, due_on: textOrNull, recipient_id: text, recipient_name: text,
    requester_name: text, status: oneOf('waiting', 'info', 'active', 'done', 'declined', 'cancelled'),
    source: (value) => value === null || (text(value.kind) && text(value.id)) },
  tasks: { id: text, topic_kind: oneOf('site', 'ndp', 'skill'), topic_id: text, topic_title: textOrNull, title: text, type: text,
    owner_id: textOrNull, owner_name: textOrNull, due_on: textOrNull, status: oneOf('open', 'done', 'archived') },
};

test('the state the calendar reads matches its types', async (t) => {
  const api = await setup(t);
  assert.equal((await api('topics/ndp/dbt-demo/entries', 'demo-member', { type: 'task', title: 'งานทดสอบ', due_on: '2026-03-20',
    owner_id: 'demo-member', request_key: 'a' })).status, 200);
  assert.equal((await api('help-requests', 'demo-member', { kind: 'consult', recipient_id: 'demo-colleague', title: 'ขอปรึกษา',
    problem: 'สมมติ', due_on: '2026-03-21', request_key: 'b' })).status, 200);
  const { data } = await api('state', 'demo-member');
  assert.ok(['member', 'lead', 'admin'].includes(data.user.role));
  for (const [list, fields] of Object.entries(shapes)) {
    assert.ok(data[list].length > 0, list + ' has nothing to check');
    for (const row of data[list]) {
      for (const [field, matches] of Object.entries(fields)) {
        assert.ok(field in row, `${list}.${field} is missing`);
        assert.ok(matches(row[field]), `${list}.${field} = ${JSON.stringify(row[field])}`);
      }
    }
  }
});

test('refused deadline moves keep their status and message', async (t) => {
  const api = await setup(t);
  const body = { period_id: 'atlas-before', scope: 'one', days: 7, expected: [] };
  const refused = async (who, changes) => {
    const { status, data } = await api('period-shift', who, { ...body, ...changes });
    return [status, data.error];
  };
  assert.deepEqual(await refused('demo-member', {}), [403, 'คุณไม่มีสิทธิ์ทำรายการนี้']);
  for (const days of [0, 61, -61, 1.5, '7', null]) {
    assert.deepEqual(await refused('demo-admin', { days }), [400, 'ระบุจำนวนวันที่เลื่อน -60 ถึง 60 และไม่เป็น 0'], String(days));
  }
  assert.deepEqual(await refused('demo-admin', { scope: 'week' }), [400, 'กรุณาเลือกขอบเขตการเลื่อน']);
  assert.equal((await refused('demo-admin', { period_id: '' }))[0], 400);
  assert.equal((await refused('demo-admin', { period_id: 'no-such' }))[0], 404);
});

test('the old calendar can be switched back on without a new release', async (t) => {
  const usual = await setup(t);
  assert.equal('legacy_pages' in (await usual('state', 'demo-member')).data, false);
  const back = await setup(t, { BAAI_LEGACY_PAGES: ' calendar , ' });
  assert.deepEqual((await back('state', 'demo-member')).data.legacy_pages, ['calendar']);
});
