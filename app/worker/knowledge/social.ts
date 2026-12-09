const publishedPost = `EXISTS (
  SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND status='published'
)`;
const reactionTables: Record<string, string> = { like: 'knowledge_likes', bookmark: 'knowledge_bookmarks', applied: 'knowledge_applied' };
const commentLimit = 200;

async function requirePublishedPost(db: Transaction, user: Actor, id: string): Promise<void> {
  if (!await first(db, `SELECT 1 WHERE ${publishedPost}`, user.team_id, id)) notFound();
}

async function readKnowledgeSocial(db: Transaction, user: Actor, postId: string): Promise<Row> {
  const post = [user.team_id, postId];
  const [summary, comments] = await Promise.all([
    first(db, `SELECT
      (SELECT COUNT(*) FROM knowledge_likes WHERE team_id=? AND post_id=?) AS like_count,
      EXISTS (SELECT 1 FROM knowledge_likes WHERE team_id=? AND post_id=? AND user_id=?) AS liked,
      EXISTS (SELECT 1 FROM knowledge_bookmarks WHERE team_id=? AND post_id=? AND user_id=?) AS bookmarked,
      (SELECT COUNT(*) FROM knowledge_applied WHERE team_id=? AND post_id=?) AS applied_count,
      EXISTS (SELECT 1 FROM knowledge_applied WHERE team_id=? AND post_id=? AND user_id=?) AS applied`,
    ...post, ...post, user.id, ...post, user.id, ...post, ...post, user.id),
    all(db, `SELECT * FROM (
        SELECT c.id,c.author_id,u.display_name AS author_name,c.body,c.created_at,c.updated_at
        FROM knowledge_comments c JOIN users u ON u.id=c.author_id
        WHERE c.team_id=? AND c.post_id=? ORDER BY c.created_at DESC,c.id DESC LIMIT ?
      ) ORDER BY created_at,id`, ...post, commentLimit),
  ]);
  return {
    like_count: summary!.like_count, liked: Boolean(summary!.liked),
    bookmarked: Boolean(summary!.bookmarked), applied_count: summary!.applied_count, applied: Boolean(summary!.applied), comments,
  };
}

async function setKnowledgeReaction(db: Transaction, user: Actor, now: string, postId: string, kind: string, body: JsonBody & Partial<import('../../shared/types/api.js').ReactionBody>): Promise<{ enabled: boolean }> {
  const enabled = choice(body.enabled, [true, false], 'สถานะ');
  await requirePublishedPost(db, user, postId);
  // Marking your own lesson as applied says nothing, so it is refused rather than counted.
  if (kind === 'applied' && await first(db, 'SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND author_id=?', user.team_id, postId, user.id)) forbidden();
  const table = reactionTables[kind];
  if (enabled) {
    await db.prepare(`INSERT INTO ${table}(team_id,post_id,user_id,created_at)
      SELECT ?,?,?,? WHERE ${publishedPost} AND ${actorAllowed()}
      ON CONFLICT(team_id,post_id,user_id) DO NOTHING`)
      .bind(user.team_id, postId, user.id, now, user.team_id, postId, ...actorBindings(user)).run();
  } else {
    await db.prepare(`DELETE FROM ${table} WHERE team_id=? AND post_id=? AND user_id=? AND ${actorAllowed()}`)
      .bind(user.team_id, postId, user.id, ...actorBindings(user)).run();
  }
  await requireActor(db, user);
  return { enabled };
}

const commentText = (body: JsonBody): string => textField(body.body, 'ความคิดเห็น', 2000);

// Written only when the comment matches `condition` at this point in the batch.
function commentAudit(db: Transaction, user: Actor, action: string, commentId: string, now: string, condition: string, ...bindings: unknown[]): BoundStatement {
  return db.prepare(`INSERT INTO audit_events(id,team_id,actor_id,action,target_id,details,created_at)
    SELECT ?,?,?,?,?,NULL,?
    WHERE EXISTS (SELECT 1 FROM knowledge_comments WHERE team_id=? AND id=?${condition})`)
    .bind(crypto.randomUUID(), user.team_id, user.id, action, commentId, now, user.team_id, commentId, ...bindings);
}

async function addKnowledgeComment(db: Database, user: Actor, now: string, postId: string, body: JsonBody): Promise<{ id: string }> {
  const text = commentText(body);
  await requirePublishedPost(db, user, postId);
  const id = crypto.randomUUID();
  const [saved] = await db.batch([
    db.prepare(`INSERT INTO knowledge_comments(id,team_id,post_id,author_id,body,created_at,updated_at)
      SELECT ?,?,?,?,?,?,? WHERE ${publishedPost} AND ${actorAllowed()}`)
      .bind(id, user.team_id, postId, user.id, text, now, now, user.team_id, postId, ...actorBindings(user)),
    commentAudit(db, user, 'knowledge.comment.add', id, now, ''),
  ]);
  if (!saved.meta.changes) {
    await requireActor(db, user);
    conflict();
  }
  return { id };
}

async function findKnowledgeComment(db: Transaction, user: Actor, id: string): Promise<Row> {
  const comment = await first(db, `SELECT c.author_id,c.updated_at FROM knowledge_comments c
    JOIN knowledge_posts p ON p.team_id=c.team_id AND p.id=c.post_id AND p.status='published'
    WHERE c.team_id=? AND c.id=?`, user.team_id, id);
  if (!comment) notFound();
  return comment;
}

async function editKnowledgeComment(db: Database, user: Actor, now: string, id: string, body: JsonBody): Promise<{ id: string }> {
  const comment = await findKnowledgeComment(db, user, id);
  if (comment.author_id !== user.id) forbidden();
  if (textField(body.version, 'เวอร์ชันข้อมูล', 64) !== comment.updated_at) conflict();
  const when = afterVersion(now, comment.updated_at);
  const [saved] = await db.batch([
    db.prepare(`UPDATE knowledge_comments SET body=?,updated_at=?
      WHERE team_id=? AND id=? AND author_id=? AND updated_at=? AND ${actorAllowed()}`)
      .bind(commentText(body), when, user.team_id, id, user.id, comment.updated_at, ...actorBindings(user)),
    commentAudit(db, user, 'knowledge.comment.edit', id, when, ' AND updated_at=?', when),
  ]);
  if (!saved.meta.changes) {
    await requireActor(db, user);
    conflict();
  }
  return { id };
}

async function deleteKnowledgeComment(db: Database, user: Actor, now: string, id: string, body: JsonBody): Promise<Row> {
  const comment = await findKnowledgeComment(db, user, id);
  // Removing someone else's comment goes the same way as every other delete: with a reason, into the history.
  if (comment.author_id !== user.id) {
    if (!isManager(user)) forbidden();
    const target = { type: 'knowledge_comment', id };
    const plan = await deleteItem(db, user, now, { ...target, preview: true });
    return deleteItem(db, user, now, { ...target, reason: body.reason, expected: plan.expected });
  }
  const role: string | undefined = undefined;
  // The audit row goes first, while the comment still exists.
  const [, deleted] = await db.batch([
    commentAudit(db, user, 'knowledge.comment.delete', id, now, ` AND ${actorAllowed(role)}`,
      ...actorBindings(user, role)),
    db.prepare(`UPDATE knowledge_comments SET deleted_at=?,deleted_by=?,deleted_role=? WHERE team_id=? AND id=? AND ${actorAllowed(role)}`)
      .bind(now, user.id, user.role, user.team_id, id, ...actorBindings(user, role)),
  ]);
  if (!deleted!.meta.changes) {
    await requireActor(db, user, role);
    notFound();
  }
  return { id };
}
