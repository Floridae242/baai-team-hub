// Loads the team roster as invites: who may join BAAI Team Hub and with which role (migration 017).
// Usage: node scripts/load-roster.mjs path/to/roster.json   (same database variables as scripts/migrate.mjs)
// The file is a JSON list of { "employeeId": "ZG…", "name": "…", "role": "member" | "lead" | "admin" }.
// Safe to run again: a person who has not signed in yet is updated, one who already joined is left alone.
import { readFileSync } from 'node:fs';
import { createPostgres } from '../db/adapter.mjs';
import { databaseOptions } from '../db/config.mjs';

const roles = new Set(['member', 'lead', 'admin']);

export function parseRoster(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list) || !list.length) throw new Error('The roster must be a non-empty JSON list.');
  const seen = new Set();
  return list.map((row, index) => {
    const employeeId = String(row?.employeeId ?? '').trim();
    const name = String(row?.name ?? '').trim();
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(employeeId)) throw new Error(`Row ${index + 1}: employeeId is missing or malformed.`);
    if (!name || name.length > 100) throw new Error(`Row ${index + 1}: name is missing or longer than 100 characters.`);
    if (!roles.has(row.role)) throw new Error(`Row ${index + 1}: role must be member, lead or admin.`);
    if (seen.has(employeeId)) throw new Error(`Row ${index + 1}: employeeId ${employeeId} appears twice.`);
    seen.add(employeeId);
    return { employeeId, name, role: row.role };
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: node scripts/load-roster.mjs path/to/roster.json');
  const people = parseRoster(readFileSync(file, 'utf8'));
  const db = createPostgres(databaseOptions(process.env));
  try {
    const slug = process.env.TEAM_SLUG || 'baai';
    const team = await db.prepare('SELECT id FROM teams WHERE slug=?').bind(slug).first();
    if (!team) throw new Error(`No team "${slug}". Run scripts/migrate.mjs first.`);
    let invited = 0;
    for (const person of people) {
      const joined = await db.prepare('SELECT 1 FROM member_invites WHERE team_id=? AND employee_id=? AND claimed_at IS NOT NULL')
        .bind(team.id, person.employeeId).first();
      if (joined) continue;
      await db.prepare(`INSERT INTO member_invites(team_id,employee_id,display_name,role) VALUES (?,?,?,?)
        ON CONFLICT(team_id,employee_id) DO UPDATE SET display_name=excluded.display_name, role=excluded.role`)
        .bind(team.id, person.employeeId, person.name, person.role).run();
      invited++;
    }
    console.log(`Roster loaded: ${invited} invited, ${people.length - invited} already joined.`);
  } catch (error) {
    console.error('Roster load failed:', error.code || error.message);
    process.exitCode = 1;
  } finally {
    await db.close();
  }
}
