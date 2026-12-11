// The roster file is checked before anything reaches the database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRoster } from '../scripts/load-roster.mjs';

const row = (extra = {}) => ({ employeeId: 'ZG000001', name: 'ทดสอบ ระบบ', role: 'member', ...extra });

test('a valid roster is read as is', () => {
  assert.deepEqual(parseRoster(JSON.stringify([row(), row({ employeeId: 'ZG000002', role: 'lead' })])).map((p) => p.role), ['member', 'lead']);
});

test('a bad roster is refused with the row that is wrong', () => {
  for (const [list, message] of [
    [[], /non-empty/], [[row({ role: 'owner' })], /Row 1: role/], [[row({ employeeId: '' })], /Row 1: employeeId/],
    [[row({ name: ' ' })], /Row 1: name/], [[row(), row()], /Row 2: employeeId ZG000001 appears twice/],
  ]) assert.throws(() => parseRoster(JSON.stringify(list)), message);
});
