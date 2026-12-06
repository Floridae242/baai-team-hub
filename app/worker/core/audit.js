// Written in the same batch, and only if the admin's change is now in place.
function adminEditAudit(db, user, action, targetId, when, source, ...bindings) {
  return db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
    SELECT ?,?,?,?,?,NULL,? WHERE EXISTS (SELECT 1 FROM ${source})`)
    .bind(crypto.randomUUID(), user.team_id, user.id, action, targetId, when, ...bindings);
}

// What `db.batch` does, for a transaction that has more to do after these statements: the notices and
// audit rows of a change are written with it or not at all.
async function runAll(tx, statements) {
  const results = [];
  for (const { sql, args } of statements) results.push(await tx.prepare(sql).bind(...args).run());
  return results;
}
