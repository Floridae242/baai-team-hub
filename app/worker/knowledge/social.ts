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
  const [summary, comments, owner, reasons, notes] = await Promise.all([
    first(db, `SELECT
      (SELECT COUNT(*) FROM knowledge_likes WHERE team_id=? AND post_id=?) AS like_count,
      EXISTS (SELECT 1 FROM knowledge_likes WHERE team_id=? AND post_id=? AND user_id=?) AS liked,
      EXISTS (SELECT 1 FROM knowledge_bookmarks WHERE team_id=? AND post_id=? AND user_id=?) AS bookmarked,
      (SELECT COUNT(*) FROM knowledge_applied WHERE team_id=? AND post_id=?) AS applied_count,
      EXISTS (SELECT 1 FROM knowledge_applied WHERE team_id=? AND post_id=? AND user_id=?) AS applied,
      (SELECT reason FROM knowledge_flags WHERE team_id=? AND post_id=? AND user_id=?) AS my_flag,
      (SELECT note FROM knowledge_applied WHERE team_id=? AND post_id=? AND user_id=?) AS my_note`,
    ...post, ...post, user.id, ...post, user.id, ...post, ...post, user.id, ...post, user.id, ...post, user.id),
    all(db, `SELECT * FROM (
        SELECT c.id,c.author_id,u.display_name AS author_name,c.body,c.created_at,c.updated_at
        FROM knowledge_comments c JOIN users u ON u.id=c.author_id
        WHERE c.team_id=? AND c.post_id=? ORDER BY c.created_at DESC,c.id DESC LIMIT ?
      ) ORDER BY created_at,id`, ...post, commentLimit),
    first(db, 'SELECT author_id FROM knowledge_posts WHERE team_id=? AND id=?', ...post),
    // The reasons carry no name. Only the author and managers read them.
    all(db, 'SELECT reason,created_at FROM knowledge_flags WHERE team_id=? AND post_id=? ORDER BY created_at,user_id', ...post),
    // How readers used the lesson. The author and managers read these, with the reader's name: the reader chose to share it.
    all(db, `SELECT u.display_name AS author_name,a.note,a.created_at FROM knowledge_applied a JOIN users u ON u.id=a.user_id
      WHERE a.team_id=? AND a.post_id=? AND a.note IS NOT NULL ORDER BY a.created_at,a.user_id`, ...post),
  ]);
  const mayReadReasons = owner?.author_id === user.id || isManager(user);
  return {
    like_count: summary!.like_count, liked: Boolean(summary!.liked),
    bookmarked: Boolean(summary!.bookmarked), applied_count: summary!.applied_count, applied: Boolean(summary!.applied),
    flagged: summary!.my_flag !== null, my_flag_reason: summary!.my_flag ?? null,
    flag_count: mayReadReasons ? reasons.length : null, flag_reasons: mayReadReasons ? reasons : [],
    my_applied_note: summary!.my_note ?? null, applied_notes: mayReadReasons ? notes : [], comments,
  };
}

async function setKnowledgeReaction(db: Transaction, user: Actor, now: string, postId: string, kind: string, body: JsonBody & Partial<import('../../shared/types/api.js').ReactionBody>): Promise<{ enabled: boolean }> {
  const enabled = choice(body.enabled, [true, false], 'สถานะ');
  await requirePublishedPost(db, user, postId);
  // Marking your own lesson as applied says nothing, so it is refused rather than counted.
  if (kind === 'applied' && await first(db, 'SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND author_id=?', user.team_id, postId, user.id)) forbidden();
  const table = reactionTables[kind];
  const had = kind === 'applied' && enabled
    ? await first(db, 'SELECT 1 FROM knowledge_applied WHERE team_id=? AND post_id=? AND user_id=?', user.team_id, postId, user.id) : null;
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
  if (kind === 'applied' && enabled && !had) await notifyPostAuthor(db, user, now, postId, 'applied');
  return { enabled };
}

// A fact for the author, in the app only. The reader's name is not shown in the notice.
async function notifyPostAuthor(db: Transaction, user: Actor, now: string, postId: string, type: 'applied' | 'flag'): Promise<void> {
  const post = await first(db, 'SELECT author_id FROM knowledge_posts WHERE team_id=? AND id=?', user.team_id, postId);
  if (post) await notify(db, user, now, [[post.author_id, type]], { kind: 'knowledge', id: postId });
}

// "I used it, like this": marks the post applied and keeps the reader's note. A note of enough substance
// (not a bare click) is what earns the author an award; an empty note takes it back, and so does un-applying.
async function setKnowledgeAppliedNote(db: Database, user: Actor & { noticeFailed?: boolean }, now: string, postId: string, body: JsonBody): Promise<{ note: string | null }> {
  const raw = textField(body.note, 'บริบทที่นำไปใช้', 500, false);
  if (raw && raw.length < appliedNoteMin) fail(400, `เล่าอย่างน้อย ${appliedNoteMin} ตัวอักษร ว่านำไปใช้กับงานอะไรและได้ผลอย่างไร`);
  return db.transaction(async (tx) => {
    await requireActor(tx, user);
    await requirePublishedPost(tx, user, postId);
    const post = await first(tx, 'SELECT author_id,title FROM knowledge_posts WHERE team_id=? AND id=?', user.team_id, postId);
    if (post!.author_id === user.id) forbidden();
    await tx.prepare(`INSERT INTO knowledge_applied(team_id,post_id,user_id,created_at,note) VALUES (?,?,?,?,?)
      ON CONFLICT(team_id,post_id,user_id) DO UPDATE SET note=excluded.note`).bind(user.team_id, postId, user.id, now, raw).run();
    if (!raw) return { note: null };
    // The award belongs to the author; the reader is not told who got what.
    await grantAchievement(tx, user, now, { recipient: post!.author_id, rule: 'applied_context', key: `${postId}:${user.id}`,
      kind: 'knowledge_post', id: postId, by: user.id, reason: `มีเพื่อนนำบทเรียน “${post!.title}” ไปใช้ พร้อมเล่าบริบท` });
    return { note: raw };
  });
}

const flagReasonLimit = 300;

// "Should be corrected": one reason per reader, withdrawn by the same reader. The author's own post is refused.
async function setKnowledgeFlag(db: Transaction, user: Actor, now: string, postId: string, body: JsonBody): Promise<{ enabled: boolean }> {
  const enabled = choice(body.enabled, [true, false], 'สถานะ');
  const reason = enabled ? textField(body.reason, 'เหตุผลที่ควรแก้', flagReasonLimit) : null;
  await requirePublishedPost(db, user, postId);
  if (await first(db, 'SELECT 1 FROM knowledge_posts WHERE team_id=? AND id=? AND author_id=?', user.team_id, postId, user.id)) forbidden();
  const before = enabled ? await first(db, 'SELECT reason FROM knowledge_flags WHERE team_id=? AND post_id=? AND user_id=?', user.team_id, postId, user.id) : null;
  if (enabled) {
    await db.prepare(`INSERT INTO knowledge_flags(team_id,post_id,user_id,reason,created_at)
      SELECT ?,?,?,?,? WHERE ${publishedPost} AND ${actorAllowed()}
      ON CONFLICT(team_id,post_id,user_id) DO UPDATE SET reason=excluded.reason`)
      .bind(user.team_id, postId, user.id, reason, now, user.team_id, postId, ...actorBindings(user)).run();
  } else {
    await db.prepare(`DELETE FROM knowledge_flags WHERE team_id=? AND post_id=? AND user_id=? AND ${actorAllowed()}`)
      .bind(user.team_id, postId, user.id, ...actorBindings(user)).run();
  }
  await requireActor(db, user);
  if (enabled && before?.reason !== reason) await notifyPostAuthor(db, user, now, postId, 'flag');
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
