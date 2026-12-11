const securityHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
};

type ErrorBody = import('../shared/types/api.js').ApiErrorBody;

const respond = (data: unknown, status = 200): Response => Response.json(data, { status, headers: securityHeaders });

// Only the address that names this build may be kept; any other address must ask again.
const forThisBuild = (url: URL): boolean => url.searchParams.get('v') === BUILD_ID;
const keepForever = 'public, max-age=31536000, immutable';

function asset(body: string, type: string, url?: URL): Response {
  return new Response(body, { headers: { ...securityHeaders, 'Content-Type': type + '; charset=utf-8',
    ...(url && forThisBuild(url) ? { 'Cache-Control': keepForever } : {}) } });
}

const mediaBytes = new Map<string, Uint8Array>();
function media(url: URL): Response {
  const path = url.pathname;
  if (!mediaBytes.has(path)) mediaBytes.set(path, Uint8Array.from(atob(MEDIA[path]!), (character) => character.charCodeAt(0)));
  return new Response(mediaBytes.get(path) as BodyInit, { headers: { ...securityHeaders,
    'Cache-Control': forThisBuild(url) ? keepForever : 'public, max-age=86400', 'Content-Type': 'image/' + path.split('.').at(-1) } });
}

const supportContact = (env: Env): string | undefined => String(env.BAAI_SUPPORT_CONTACT || '').slice(0, 200) || undefined;
const uploadsOn = (env: Env): boolean => env.BAAI_FILE_UPLOADS !== 'off';

// PostgreSQL reports a code and a constraint name; anything else stays a 500.
function databaseFailure({ code, constraint, message }: { code?: string; constraint?: string; message?: string }): [number, string] | null {
  if (constraint === 'reporting_period_overlap' || constraint === 'reporting_periods_start_unique') {
    return [409, constraint === 'reporting_periods_start_unique' ?
      'ไซต์นี้มีรอบที่เริ่มวันเดียวกันแล้ว (รวมที่อยู่ในถังขยะ) กู้คืนรอบนั้นหรือเลือกวันอื่น' : 'รอบรายงานทับกับรอบที่มีอยู่ของไซต์นี้'];
  }
  if (constraint === 'sites_code_unique') return [409, 'รหัสไซต์นี้มีอยู่ในทีมแล้ว (รวมที่อยู่ในถังขยะ) กู้คืนหรือใช้รหัสอื่น'];
  if (code === '40001' || code === '40P01') return [409, conflictMessage];
  if (code === '22021') return [400, unsupportedText];
  // A statement past the server's time limit, or no connection free in time. Nothing was committed by it.
  if (code === '57014' || message === 'timeout exceeded when trying to connect') return [503, 'ฐานข้อมูลตอบช้า กรุณารอสักครู่แล้วลองอีกครั้ง'];
  return null;
}

export default {
  version: BUILD_ID,
  // Every response carries the reference that its log lines carry.
  async fetch(request: Request, env: Env): Promise<Response> {
    const requestId = env.requestId || crypto.randomUUID();
    const response = await handle(request, { ...env, requestId });
    const headers = new Headers(response.headers);
    headers.set('x-request-id', requestId);
    return new Response(response.body, { status: response.status, headers });
  },
};

// A failure the user sees names the reference to look it up by.
const withReference = (message: string, requestId: string): string => `${message} (รหัสอ้างอิง ${requestId})`;

interface RequestContext { identified?: boolean; user?: Actor & { noticeFailed?: boolean; notices?: Set<string>; swept?: number; subject?: string }; body?: JsonBody }

async function handle(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { requestId } = env;
    const context: RequestContext = {};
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
          // Ready only when the database holds every migration this build was made with: a query may need a new column.
          const applied = await all(env.DB, 'SELECT version FROM schema_migrations');
          if (!MIGRATIONS.every((file: string) => applied.some((row: Row) => row.version === file))) {
            await logEvent(env, 'DB_CHECK_FAILED', { requestId: env.requestId, details: { error: 'migration_missing' } });
            return respond({ ok: false }, 503);
          }
          return respond({ ok: true });
        } catch (error) {
          await logEvent(env, 'DB_CHECK_FAILED', { requestId: env.requestId, details: { error: (error as { code?: string }).code || (error as Error).name } });
          return respond({ ok: false }, 503);
        }
      }
      const page = developerPage(url, env);
      if (page) return page;
      if (url.pathname === '/' || url.pathname === '/login') return asset(HTML, 'text/html');
      if (url.pathname === '/assets/team-hub.css') return asset(CSS as unknown as string, 'text/css', url);
      if (url.pathname === '/assets/team-hub.js') return asset(JS, 'text/javascript', url);
      if (url.pathname === '/assets/team-hub-react.js') return asset(REACT_JS, 'text/javascript', url);
      if (Object.hasOwn(MEDIA, url.pathname)) return media(url);
    }
    // Ids the request named; the log keeps only one that is a record of this team.
    const targetIds = (result?: Row | null): unknown[] => [url.pathname.split('/')[3], ...['topic_id', 'post_id', 'target_id', 'id', 'site_id'].map((key) => context.body?.[key]), result?.id];
    const failed = async (status: number, message: string, details: Record<string, unknown>): Promise<ErrorBody> => {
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
      const slug = (env.TEAM_SLUG as string | undefined) || 'baai';
      const configured = env.BAAI_BOOTSTRAP_ADMIN_SUBJECT as string | undefined;
      const adminSubject = bootstrapSubject(configured);
      const bootstrapAllowed = () => mayBootstrap(env.DB, slug, subject, adminSubject);
      if (url.pathname === '/api/bootstrap' && request.method === 'POST') {
        if (request.headers.get('origin') !== url.origin || !await bootstrapAllowed()) forbidden();
        return respond(await bootstrapAdmin(env.DB, slug, subject, await jsonBody(request)));
      }
      const user = await currentUser(env.DB, slug, subject) ?? await developerEnrol(env, slug, subject) ?? await enrolFromRoster(env.DB, slug, subject, employee);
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
      if (request.method === 'GET' && file) return await serveFile(env.DB, user, file[1]!);
      if (request.method === 'GET') return respond(await readRoute(url, env.DB, user, now, isDemoMode(mode), mode, employee, env));
      if (request.method !== 'POST') fail(405, 'วิธีส่งคำขอไม่รองรับ');
      if (request.headers.get('origin') !== url.origin) fail(403, 'คำขอต้องมาจากเว็บไซต์นี้');
      // Only the Azure server supplies a limiter; demo mode and tests run without one.
      const wait = (env.writeLimit as ((id: string) => number) | undefined)?.(user.id);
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
        await logEvent(env, 'NOTIFICATION_CREATED', { requestId, teamId: user.team_id, userId: user.id, targets: targetIds(result as Row | null),
          details: { count: user.notices.size } });
      }
      return respond(result);
    } catch (caught) {
      const error = caught as HttpError & { code?: string; name: string };
      if (caught instanceof HttpError) {
        return respond({ ...await failed(error.status, error.message, { reason: error.message }),
          ...(error.access ? { access: error.access, support: supportContact(env) } : {}) }, error.status);
      }
      const failure = databaseFailure(caught as { code?: string; constraint?: string; message?: string });
      if (failure) return respond(await failed(failure[0], failure[1], { error: error.code }), failure[0]);
      console.error('Team Hub request failed', requestId, error.name);
      return respond(await failed(500, 'ระบบขัดข้อง กรุณาลองอีกครั้ง', { error: error.code || error.name }), 500);
    }
}
