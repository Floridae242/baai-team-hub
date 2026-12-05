// Written in the same batch, and only if the admin's change is now in place.
function adminEditAudit(db, user, action, targetId, when, source, ...bindings) {
  return db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
    SELECT ?,?,?,?,?,NULL,? WHERE EXISTS (SELECT 1 FROM ${source})`)
    .bind(crypto.randomUUID(), user.team_id, user.id, action, targetId, when, ...bindings);
}
