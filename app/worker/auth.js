import { EncryptJWT, base64url, createRemoteJWKSet, jwtDecrypt, jwtVerify } from 'jose';

const entraHost = 'https://login.microsoftonline.com';
const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const flowCookie = '__Host-baai-oidc';
const sessionCookie = '__Host-baai-session';
const flowSeconds = 600;
const sessionSeconds = 4 * 60 * 60;
const remoteKeys = new Map();

function authMode(env) {
  if (env.LOCAL_DEMO === true) return 'demo';
  const mode = env.BAAI_AUTH_MODE || 'entra';
  if (mode !== 'entra' && mode !== 'sites' && mode !== 'google') fail(503, 'การตั้งค่าระบบลงชื่อเข้าใช้ไม่ถูกต้อง');
  return mode;
}

function entraConfig(env, origin) {
  const { ENTRA_TENANT_ID: tenant, ENTRA_CLIENT_ID: clientId, ENTRA_CLIENT_SECRET: clientSecret,
    BAAI_PUBLIC_ORIGIN: publicOrigin, BAAI_SESSION_SECRET: secret } = env;
  const unavailable = () => fail(503, 'ยังไม่ได้ตั้งค่าการลงชื่อเข้าใช้ Microsoft กรุณาติดต่อผู้ดูแลระบบ');
  if (!uuidPattern.test(tenant) || !uuidPattern.test(clientId) || !clientSecret ||
      typeof secret !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(secret)) unavailable();
  let canonical;
  try {
    canonical = new URL(publicOrigin);
  } catch {
    unavailable();
  }
  if (canonical.protocol !== 'https:' || canonical.href !== canonical.origin + '/' || canonical.origin !== origin) unavailable();
  const key = base64url.decode(secret);
  if (key.byteLength !== 32) unavailable();
  const tenantId = tenant.toLowerCase();
  const authority = entraHost + '/' + tenantId;
  return {
    tenantId, clientId: clientId.toLowerCase(), clientSecret, key, origin, authority,
    issuer: authority + '/v2.0', redirectUri: origin + '/auth/callback',
  };
}

function randomToken() {
  return base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
}

function cookie(request, name) {
  const prefix = name + '=';
  return request.headers.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(prefix))?.slice(prefix.length);
}

const setAuthCookie = (name, value, duration) =>
  `${name}=${value}; Max-Age=${duration}; Path=/; Secure; HttpOnly; SameSite=Lax`;

function authRedirect(location, ...cookies) {
  const headers = new Headers({ ...securityHeaders, Location: location });
  for (const value of cookies) headers.append('Set-Cookie', value);
  return new Response(null, { status: 303, headers });
}

async function sealAuth(config, audience, payload, seconds) {
  return new EncryptJWT(payload).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuer(config.origin).setAudience(audience + ':' + config.clientId)
    .setIssuedAt().setExpirationTime(`${seconds}s`).encrypt(config.key);
}

async function openAuth(request, config, name, audience, age) {
  const token = cookie(request, name);
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, config.key, {
      issuer: config.origin, audience: audience + ':' + config.clientId,
      keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
      requiredClaims: ['exp', 'iat'], maxTokenAge: age,
    });
    return payload;
  } catch {
    return null;
  }
}

async function newTransaction(next) {
  const transaction = { state: randomToken(), nonce: randomToken(), verifier: randomToken(), next: workspaceReturn(next) };
  const challenge = base64url.encode(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(transaction.verifier))));
  return { transaction, challenge };
}

async function beginEntra(config, next) {
  const { transaction, challenge } = await newTransaction(next);
  const authorize = new URL(config.authority + '/oauth2/v2.0/authorize');
  authorize.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code',
    response_mode: 'query', scope: 'openid profile email', state: transaction.state, nonce: transaction.nonce,
    code_challenge: challenge, code_challenge_method: 'S256',
  });
  const encrypted = await sealAuth(config, 'oidc', transaction, flowSeconds);
  return authRedirect(authorize.href, setAuthCookie(flowCookie, encrypted, flowSeconds));
}

async function finishEntra(request, url, config, env) {
  const clearFlow = setAuthCookie(flowCookie, '', 0);
  const transaction = await openAuth(request, config, flowCookie, 'oidc', flowSeconds);
  if (!transaction || url.searchParams.get('state') !== transaction.state) {
    return authRedirect(workspaceLoginPath(null, 'failed'), clearFlow);
  }
  const next = workspaceReturn(transaction.next);
  const failure = () => authRedirect(workspaceLoginPath(next, 'failed'), clearFlow);
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.has('error')) return failure();
  try {
    const response = await fetch(config.authority + '/oauth2/v2.0/token', {
      method: 'POST',
      body: new URLSearchParams({
        client_id: config.clientId, client_secret: config.clientSecret, grant_type: 'authorization_code',
        redirect_uri: config.redirectUri, code, code_verifier: transaction.verifier,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return failure();
    const { id_token: idToken } = await response.json();
    if (typeof idToken !== 'string') return failure();
    if (!remoteKeys.has(config.tenantId)) {
      remoteKeys.set(config.tenantId, createRemoteJWKSet(new URL(config.authority + '/discovery/v2.0/keys')));
    }
    const { payload } = await jwtVerify(idToken, remoteKeys.get(config.tenantId), {
      algorithms: ['RS256'], issuer: config.issuer, audience: config.clientId,
      requiredClaims: ['exp', 'iat', 'sub', 'tid', 'oid', 'nonce'], maxTokenAge: '10m', clockTolerance: 30,
    });
    if (payload.tid !== config.tenantId || typeof payload.oid !== 'string' || !uuidPattern.test(payload.oid) ||
        payload.nonce !== transaction.nonce || (payload.azp !== undefined && payload.azp !== config.clientId)) return failure();
    const email = normalizeEmployeeEmail(payload.email) || normalizeEmployeeEmail(payload.preferred_username);
    const employee = await employeeForEmail(env, email);
    if (!employee) return authRedirect(workspaceLoginPath(next, 'employee'), clearFlow, setAuthCookie(sessionCookie, '', 0));
    const session = await sealAuth(config, 'session',
      { tid: payload.tid, oid: payload.oid.toLowerCase(), employee }, sessionSeconds);
    return authRedirect(next, clearFlow, setAuthCookie(sessionCookie, session, sessionSeconds));
  } catch (error) {
    if (error instanceof HttpError && error.status === 503) return authRedirect(workspaceLoginPath(next, 'hub'), clearFlow);
    return failure();
  }
}

async function authRoute(request, url, env) {
  const mode = authMode(env);
  if (mode !== 'entra' && mode !== 'google') notFound();
  const google = mode === 'google';
  const config = google ? googleConfig(env, url.origin) : entraConfig(env, url.origin);
  if (url.pathname === '/auth/login' && request.method === 'GET') {
    return (google ? beginGoogle : beginEntra)(config, url.searchParams.get('next'));
  }
  if (url.pathname === '/auth/callback' && request.method === 'GET') {
    return google ? finishGoogle(request, url, config) : finishEntra(request, url, config, env);
  }
  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    if (request.headers.get('origin') !== config.origin) forbidden();
    const headers = new Headers(securityHeaders);
    headers.append('Set-Cookie', setAuthCookie(sessionCookie, '', 0));
    headers.append('Set-Cookie', setAuthCookie(flowCookie, '', 0));
    return Response.json({ ok: true }, { headers });
  }
  notFound();
}

// Records how sign-in ended, and puts the reference on the error page the person sees.
async function signInRoute(request, url, env) {
  const response = await authRoute(request, url, env);
  if (url.pathname !== '/auth/callback') return response;
  const location = response.headers.get('Location') ?? '';
  const problem = location.startsWith('/login') && new URL(location, url.origin).searchParams.get('signin');
  if (!problem) {
    await logEvent(env, 'SIGNIN_SUCCEEDED', { requestId: env.requestId });
    return response;
  }
  const code = problem === 'hub' ? 'SIGNIN_UNAVAILABLE' : problem === 'employee' ? 'SIGNIN_DENIED' : 'SIGNIN_FAILED';
  await logEvent(env, code, { requestId: env.requestId, details: { reason: problem } });
  const headers = new Headers(response.headers);
  headers.set('Location', location + '&ref=' + encodeURIComponent(env.requestId));
  return new Response(null, { status: response.status, headers });
}

async function requestIdentity(request, url, env) {
  const mode = authMode(env);
  if (mode === 'google') {
    return { mode, subject: await googleSubject(request, googleConfig(env, url.origin)), signInPath: '/auth/login' };
  }
  if (mode !== 'entra') {
    return { mode, subject: request.headers.get('oai-authenticated-user-id'), signInPath: '/signin-with-chatgpt?return_to=%2F' };
  }
  const config = entraConfig(env, url.origin);
  const session = await openAuth(request, config, sessionCookie, 'session', sessionSeconds);
  const subject = session?.tid === config.tenantId && typeof session.oid === 'string' && uuidPattern.test(session.oid)
    ? `entra:${session.tid}:${session.oid}` : null;
  const employee = subject ? await activeEmployee(env, session.employee) : null;
  return { mode, subject, employee, employmentDenied: Boolean(subject && !employee), signInPath: '/auth/login' };
}
