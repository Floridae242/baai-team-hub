const securityHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

const respond = (data, status = 200) => Response.json(data, { status, headers: securityHeaders });

// Only the address that names this build may be kept; any other address must ask again.
const forThisBuild = (url) => url.searchParams.get('v') === BUILD_ID;
const keepForever = 'public, max-age=31536000, immutable';

function asset(body, type, url) {
  return new Response(body, { headers: { ...securityHeaders, 'Content-Type': type + '; charset=utf-8',
    ...(url && forThisBuild(url) ? { 'Cache-Control': keepForever } : {}) } });
}

const mediaBytes = new Map();
function media(url) {
  const path = url.pathname;
  if (!mediaBytes.has(path)) mediaBytes.set(path, Uint8Array.from(atob(MEDIA[path]), (character) => character.charCodeAt(0)));
  return new Response(mediaBytes.get(path), { headers: { ...securityHeaders,
    'Cache-Control': forThisBuild(url) ? keepForever : 'public, max-age=86400', 'Content-Type': 'image/' + path.split('.').at(-1) } });
}

const supportContact = (env) => String(env.BAAI_SUPPORT_CONTACT || '').slice(0, 200) || undefined;
const uploadsOn = (env) => env.BAAI_FILE_UPLOADS !== 'off';

async function readRoute(url, db, user, now, demo, auth, employee, env) {
  if (url.pathname === '/api/state') {
    const [state, community] = await Promise.all([readState(db, user, now), listCommunity(db, user, new URLSearchParams(), 3)]);
    // Independent reads run together: against a database across the network each one is a round trip.
    const [preferences, requests, tasks, unread, availability] = await Promise.all([
      readPreferences(db, user), listRequests(db, user), listTasks(db, user), unreadCount(db, user),
      first(db, 'SELECT status,until_on,topics,note FROM help_availability WHERE team_id=? AND user_id=?', user.team_id, user.id),
    ]);
    return { ...state, preferences, requests, tasks, unread, availability, demo, auth, employee, support: supportContact(env), uploads: uploadsOn(env), cm_enabled: Boolean(employee) && env.ZG_HUB_CM_ENABLED === 'true', recent_topics: community.topics.map(({ id, title, category, author_name, reply_count, last_activity_at, solution_reply_id }) =>
      ({ id, title, category, author_name, reply_count, last_activity_at, solution_reply_id })) };
  }
  if (url.pathname === '/api/me/cm-stats') return myCoachStats(env, employee);
  if (url.pathname === '/api/knowledge') return listKnowledge(db, user, url.searchParams);
  if (url.pathname === '/api/trash') return listTrash(db, user, now, url.searchParams);
  if (url.pathname === '/api/trash/item') return trashState(db, user, now, url.searchParams);
  if (url.pathname === '/api/knowledge/metrics') return knowledgeMetrics(db, user);
  if (url.pathname === '/api/knowledge/contributions') return knowledgeContributions(db, user, url.searchParams);
  if (url.pathname === '/api/knowledge/topics') return knowledgeTopics(db, user);
  if (url.pathname === '/api/knowledge/monthly') return knowledgeMonthly(db, user, url.searchParams);
  const post = url.pathname.match(/^\/api\/knowledge\/([^/]+)$/);
  if (post) return readKnowledgePost(db, user, post[1]);
  if (url.pathname === '/api/community') return listCommunity(db, user, url.searchParams);
  const topic = url.pathname.match(/^\/api\/community\/([^/]+)$/);
  if (topic) return readCommunityTopic(db, user, topic[1], url.searchParams);
  if (url.pathname === '/api/learning') return readLearning(db, user);
  if (url.pathname === '/api/portfolio') return readPortfolio(db, user, url.searchParams);
  if (url.pathname === '/api/directory') return readDirectory(db, user);
  if (url.pathname === '/api/profile') return readProfile(db, user, url.searchParams);
  if (url.pathname === '/api/skills-similar') return similarDemands(db, user, url.searchParams);
  if (url.pathname === '/api/notifications') return listNotifications(db, user);
  const space = url.pathname.match(/^\/api\/topics\/([^/]+)\/([^/]+)$/);
  if (space) return readTopic(db, user, space[1], space[2]);
  if (url.pathname === '/api/finder') return findPeople(db, user, url.searchParams);
  if (url.pathname === '/api/leaderboard') return readLeaderboard(db, user, now, url.searchParams);
  const evidence = url.pathname.match(/^\/api\/attachments\/([^/]+)\/([^/]+)$/);
  if (evidence) return readEvidence(db, user, evidence[1], evidence[2]);
  if (url.pathname === '/api/learning/timeline') return learningTimeline(db, user, url.searchParams);
  if (url.pathname === '/api/settings') return readSetting(db, user);
  if (url.pathname.startsWith('/api/admin/')) return adminRead(url.pathname, db, user, now, url.searchParams, env);
  const detail = url.pathname.match(/^\/api\/(periods|proposals|skills)\/([^/]+)$/);
  if (!detail) notFound();
  return readItem(db, user, now, detail[1], detail[2]);
}

async function writeRoute(path, db, user, now, body) {
  if (path.startsWith('/api/admin/')) return adminWrite(path, db, user, now, body);
  const space = path.match(/^\/api\/topics\/([^/]+)\/([^/]+)\/(entries|comments|follow|profile)$/);
  if (space) {
    const [, topicKind, topicId, part] = space;
    if (part === 'entries') return createEntry(db, user, now, topicKind, topicId, body);
    if (part === 'comments') return createComment(db, user, now, topicKind, topicId, body);
    if (part === 'follow') return followTopic(db, user, topicKind, topicId, body);
    if (topicKind !== 'site') notFound();
    return saveSiteProfile(db, user, now, topicId, body);
  }
  const [, , kind, id, operation, trailing] = path.split('/');
  if (trailing !== undefined || id === '' || operation === '') notFound();
  if (kind === 'trash' && operation === undefined) {
    if (id === 'delete') return deleteItem(db, user, now, body);
    if (id === 'restore') return restoreItem(db, user, now, body);
    notFound();
  }
  if (kind === 'knowledge-comments' && id) {
    if (operation === undefined) return editKnowledgeComment(db, user, now, id, body);
    if (operation === 'delete') return deleteKnowledgeComment(db, user, now, id, body);
    notFound();
  }
  if (kind === 'knowledge') {
    if (id === 'tags' && operation === 'merge') return mergeKnowledgeTags(db, user, now, body);
    if (id && operation === 'archive') return archiveKnowledgePost(db, user, now, id, body);
    if (id && operation === 'comments') return addKnowledgeComment(db, user, now, id, body);
    if (id && (operation === 'like' || operation === 'bookmark')) {
      return setKnowledgeReaction(db, user, now, id, operation, body);
    }
    if (operation === undefined) return saveKnowledgePost(db, user, now, id, body);
    notFound();
  }
  if (kind === 'learning' && operation === undefined) return saveLearning(db, user, now, id, body);
  if (kind === 'entries' && id && operation === undefined) return saveEntry(db, user, now, id, body);
  if (kind === 'comments' && id) return writeComment(db, user, now, id, operation, body);
  if (kind === 'notifications' && id && operation === undefined) return writeNotifications(db, user, now, id, body);
  if (kind === 'help-requests') {
    if (id === undefined) return createRequest(db, user, now, body);
    if (operation === 'move') return moveRequest(db, user, now, id, body);
    notFound();
  }
  if (kind === 'help-availability' && id === undefined) return saveAvailability(db, user, now, body);
  if (kind === 'score-rules' && id === undefined) return saveScoreRules(db, user, now, body);
  if (kind === 'preferences' && id === undefined) return savePreference(db, user, now, body);
  if (kind === 'team-settings' && id === undefined) return saveTeamSetting(db, user, now, body);
  if (kind === 'period-shift' && id === undefined) return shiftDeadlines(db, user, now, body);
  if (kind === 'attachments' && id && operation) return saveEvidence(db, user, now, id, operation, body);
  if (kind === 'profile' && id === undefined) return saveProfile(db, user, now, body);
  if (kind === 'portfolio') {
    if (id === undefined) return savePortfolio(db, user, now, body);
    if (id === 'reset' && operation === undefined) return resetDecoration(db, user, now, body);
    notFound();
  }
  if (kind === 'portfolio-cards') {
    if (operation === undefined) return saveCard(db, user, now, id, body);
    if (id && operation === 'delete') return deleteCard(db, user, now, id);
    notFound();
  }
  if (kind === 'community') {
    if (!id) return saveCommunityTopic(db, user, now, body);
    return writeCommunityTopic(db, user, now, id, operation, body);
  }
  if (kind === 'periods' && id && operation === 'update') return saveUpdate(db, user, now, id, body);
  if (kind === 'proposals' && operation === undefined) return saveProposal(db, user, now, id, body);
  if (kind === 'skills' && id && operation === 'assessment') return saveAssessment(db, user, now, id, body);
  if (kind === 'skills' && id && operation === 'confirm') return confirmDemand(db, user, now, id, body);
  if (kind === 'skills' && operation === undefined) return saveDemand(db, user, now, id, body);
  if (kind !== 'settings') notFound();
  if (id === 'sites') return saveSite(db, user, operation, body);
  if (!isManager(user)) forbidden();
  if (id === 'members' && operation === undefined) {
    if (user.role !== 'admin') forbidden();
    return saveMember(db, user, now, body);
  }
  if (id === 'assignments' && operation === undefined) return assignSite(db, user, body);
  if (id === 'periods') return savePeriod(db, user, operation, body);
  notFound();
}

// PostgreSQL reports a code and a constraint name; anything else stays a 500.
function databaseFailure({ code, constraint }) {
  if (constraint === 'reporting_period_overlap' || constraint === 'reporting_periods_start_unique') {
    return [409, constraint === 'reporting_periods_start_unique' ?
      'ไซต์นี้มีรอบที่เริ่มวันเดียวกันแล้ว (รวมที่อยู่ในถังขยะ) กู้คืนรอบนั้นหรือเลือกวันอื่น' : 'รอบรายงานทับกับรอบที่มีอยู่ของไซต์นี้'];
  }
  if (constraint === 'sites_code_unique') return [409, 'รหัสไซต์นี้มีอยู่ในทีมแล้ว (รวมที่อยู่ในถังขยะ) กู้คืนหรือใช้รหัสอื่น'];
  if (code === '40001' || code === '40P01') return [409, conflictMessage];
  if (code === '22021') return [400, unsupportedText];
  return null;
}

export default {
  version: BUILD_ID,
  // Every response carries the reference that its log lines carry.
  async fetch(request, env) {
    const requestId = env.requestId || crypto.randomUUID();
    const response = await handle(request, { ...env, requestId });
    const headers = new Headers(response.headers);
    headers.set('x-request-id', requestId);
    return new Response(response.body, { status: response.status, headers });
  },
};

// A failure the user sees names the reference to look it up by.
const withReference = (message, requestId) => `${message} (รหัสอ้างอิง ${requestId})`;

async function handle(request, env) {
    const url = new URL(request.url);
    const { requestId } = env;
    const context = {};
    if (request.method === 'GET') {
      if (url.pathname === '/api/health') {
        try {
          await all(env.DB, 'SELECT id FROM knowledge_posts LIMIT 1');
          await all(env.DB, 'SELECT id FROM learning_records LIMIT 1');
          await all(env.DB, 'SELECT id FROM knowledge_comments LIMIT 1');
          await all(env.DB, 'SELECT id FROM portfolio_cards LIMIT 1');
          await all(env.DB, 'SELECT id FROM help_requests LIMIT 1');
          await all(env.DB, 'SELECT user_id FROM help_availability LIMIT 1');
          await all(env.DB, 'SELECT id FROM topic_entries LIMIT 1');
          await all(env.DB, 'SELECT id FROM topic_comments LIMIT 1');
          await all(env.DB, 'SELECT id FROM notifications LIMIT 1');
          await all(env.DB, 'SELECT reply_id FROM community_solution_events LIMIT 1');
          await all(env.DB, 'SELECT hidden_at FROM community_topics LIMIT 1');
          await all(env.DB, 'SELECT deleted_at FROM sites_all LIMIT 1');
          await all(env.DB, 'SELECT seq FROM system_events LIMIT 1');
          await all(env.DB, 'SELECT id FROM admin_notes LIMIT 1');
          await all(env.DB, 'SELECT id FROM admin_note_revisions LIMIT 1');
          return respond({ ok: true });
        } catch (error) {
          await logEvent(env, 'DB_CHECK_FAILED', { requestId: env.requestId, details: { error: error.code || error.name } });
          return respond({ ok: false }, 503);
        }
      }
      const page = developerPage(url, env);
      if (page) return page;
      if (url.pathname === '/' || url.pathname === '/login') return asset(HTML, 'text/html');
      if (url.pathname === '/assets/team-hub.css') return asset(CSS, 'text/css', url);
      if (url.pathname === '/assets/team-hub.js') return asset(JS, 'text/javascript', url);
      if (Object.hasOwn(MEDIA, url.pathname)) return media(url);
    }
    // Ids the request named; the log keeps only one that is a record of this team.
    const targetIds = (result) => [url.pathname.split('/')[3], ...['topic_id', 'post_id', 'target_id', 'id', 'site_id'].map((key) => context.body?.[key]), result?.id];
    const failed = async (status, message, details) => {
      const upload = url.pathname === '/api/files' && request.method === 'POST';
      const owner = { requestId, teamId: context.user?.team_id, userId: context.user?.id, targets: targetIds() };
      const base = { ...owner, details: { status, method: request.method, route: routeName(url.pathname), ...details } };
      if (context.user?.noticeFailed) await logEvent(env, 'NOTIFICATION_FAILED', base);
      if (upload) await logEvent(env, 'FILE_UPLOAD_FAILED', { ...base, level: status >= 500 ? 'error' : 'warning' });
      if (status >= 500) await logEvent(env, context.identified ? 'API_ERROR' : 'SIGNIN_UNAVAILABLE', base);
      return upload || status >= 500 ? { error: withReference(message, requestId), reference: requestId } : { error: message };
    };
    try {
      if (url.pathname.startsWith('/auth/')) return await signInRoute(request, url, env);
      if (!url.pathname.startsWith('/api/')) notFound();
      const { mode, subject, signInPath, employee = null, employmentDenied } = await requestIdentity(request, url, env);
      context.identified = true;
      const support = supportContact(env);
      if (employmentDenied) {
        await logEvent(env, 'SIGNIN_DENIED', { requestId, details: { reason: 'employee' } });
        return respond({ error: withReference(employmentError, requestId), access: 'employee', support, auth: mode }, 403);
      }
      if (!subject) return respond({ error: 'กรุณาลงชื่อเข้าใช้เพื่อเปิดพื้นที่ทีม', sign_in: signInPath, support, auth: mode }, 401);
      if (!env.DB) fail(503, 'ยังไม่เชื่อมต่อฐานข้อมูล');
      const slug = env.TEAM_SLUG || 'baai';
      const configured = env.BAAI_BOOTSTRAP_ADMIN_SUBJECT;
      const adminSubject = bootstrapSubject(configured);
      const bootstrapAllowed = () => mayBootstrap(env.DB, slug, subject, adminSubject);
      if (url.pathname === '/api/bootstrap' && request.method === 'POST') {
        if (request.headers.get('origin') !== url.origin || !await bootstrapAllowed()) forbidden();
        return respond(await bootstrapAdmin(env.DB, slug, subject, await jsonBody(request)));
      }
      const user = await currentUser(env.DB, slug, subject) ?? await developerEnrol(env, slug, subject);
      if (!user) {
        const revoked = Boolean(await first(env.DB, `SELECT 1 FROM users u JOIN memberships m ON m.user_id=u.id
          JOIN teams t ON t.id=m.team_id WHERE u.identity_subject=? AND t.slug=?`, subject, slug));
        await logEvent(env, 'SIGNIN_DENIED', { requestId, details: { reason: revoked ? 'revoked' : 'not_member' } });
        return respond({
          error: withReference(revoked ? 'สิทธิ์เข้าใช้ทีม BAAI ของคุณถูกปิดแล้ว' : 'ยังไม่ได้เพิ่มคุณเข้าในทีม BAAI', requestId),
          access: revoked ? 'revoked' : 'not_member', support,
          ...(request.method === 'GET' && url.pathname === '/api/state' ? { identity_subject: subject, can_bootstrap: await bootstrapAllowed(), demo: isDemoMode(mode), auth: mode } : {}),
        }, 403);
      }
      context.user = user;
      user.subject = subject;
      const now = new Date().toISOString();
      const file = url.pathname.match(/^\/api\/files\/([^/]+)$/);
      if (request.method === 'GET' && file) return await serveFile(env.DB, user, file[1]);
      if (request.method === 'GET') return respond(await readRoute(url, env.DB, user, now, isDemoMode(mode), mode, employee, env));
      if (request.method !== 'POST') fail(405, 'วิธีส่งคำขอไม่รองรับ');
      if (request.headers.get('origin') !== url.origin) fail(403, 'คำขอต้องมาจากเว็บไซต์นี้');
      // Only the Azure server supplies a limiter; demo mode and tests run without one.
      const wait = env.writeLimit?.(user.id);
      if (wait) {
        await logEvent(env, 'RATE_LIMITED', { requestId, teamId: user.team_id, userId: user.id, details: { route: routeName(url.pathname) } });
        return Response.json({ error: `ส่งคำขอบ่อยเกินไป กรุณารอ ${wait} วินาทีแล้วลองอีกครั้ง` },
          { status: 429, headers: { ...securityHeaders, 'Retry-After': String(wait) } });
      }
      // Files are the one request that is not JSON; each upload carries a single file.
      if (url.pathname === '/api/files') {
        if (!uploadsOn(env)) fail(403, 'ยังไม่ได้เปิดใช้การอัปโหลดไฟล์ ใช้ลิงก์ SharePoint แทนได้');
        const saved = await uploadFile(env.DB, user, now, request);
        const owner = { requestId, teamId: user.team_id, userId: user.id };
        await logEvent(env, 'FILE_UPLOADED', { ...owner, details: { size: saved.size, mime: saved.mime } });
        if (user.swept) await logEvent(env, 'FILE_CLEANUP_SUCCEEDED', { ...owner, jobId: requestId, details: { removed: user.swept } });
        return respond(saved);
      }
      context.body = await jsonBody(request);
      const result = await writeRoute(url.pathname, env.DB, user, now, context.body);
      // One line per request, after everything committed.
      if (user.notices?.size) {
        await logEvent(env, 'NOTIFICATION_CREATED', { requestId, teamId: user.team_id, userId: user.id, targets: targetIds(result),
          details: { count: user.notices.size } });
      }
      return respond(result);
    } catch (error) {
      if (error instanceof HttpError) {
        return respond({ ...await failed(error.status, error.message, { reason: error.message }),
          ...(error.access ? { access: error.access, support: supportContact(env) } : {}) }, error.status);
      }
      const failure = databaseFailure(error);
      if (failure) return respond(await failed(failure[0], failure[1], { error: error.code }), failure[0]);
      console.error('Team Hub request failed', requestId, error.name);
      return respond(await failed(500, 'ระบบขัดข้อง กรุณาลองอีกครั้ง', { error: error.code || error.name }), 500);
    }
}
