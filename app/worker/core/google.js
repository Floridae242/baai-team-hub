const googleIssuers = ['https://accounts.google.com', 'accounts.google.com'];
let googleKeys;

function googleConfig(env, origin) {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret, BAAI_PUBLIC_ORIGIN: publicOrigin,
    BAAI_SESSION_SECRET: secret, GOOGLE_HOSTED_DOMAIN: hostedDomain } = env;
  const unavailable = () => fail(503, 'ยังไม่ได้ตั้งค่าการลงชื่อเข้าใช้ Google กรุณาติดต่อผู้ดูแลระบบ');
  if (typeof clientId !== 'string' || !clientId.endsWith('.apps.googleusercontent.com') || !clientSecret ||
      typeof secret !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(secret)) unavailable();
  let canonical;
  try {
    canonical = new URL(publicOrigin);
  } catch {
    unavailable();
  }
  // Plain HTTP is accepted for a developer's own machine only.
  const secure = canonical.protocol === 'https:' || (canonical.protocol === 'http:' && canonical.hostname === 'localhost');
  if (!secure || canonical.href !== canonical.origin + '/' || canonical.origin !== origin) unavailable();
  const key = base64url.decode(secret);
  if (key.byteLength !== 32) unavailable();
  return {
    clientId, clientSecret, key, origin, redirectUri: origin + '/auth/callback',
    hostedDomain: typeof hostedDomain === 'string' ? hostedDomain.trim().toLowerCase() : '',
  };
}

async function beginGoogle(config, next) {
  const { transaction, challenge } = await newTransaction(next);
  const authorize = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authorize.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', scope: 'openid email profile',
    state: transaction.state, nonce: transaction.nonce, code_challenge: challenge, code_challenge_method: 'S256',
    prompt: 'select_account', ...(config.hostedDomain ? { hd: config.hostedDomain } : {}),
  });
  const encrypted = await sealAuth(config, 'oidc', transaction, flowSeconds);
  return authRedirect(authorize.href, setAuthCookie(flowCookie, encrypted, flowSeconds));
}

// Membership is keyed by email, so accept only addresses Google itself controls.
function trustedGoogleEmail(config, claims) {
  const email = claims.email_verified === true ? normalizeEmployeeEmail(claims.email) : '';
  if (!email) return '';
  if (config.hostedDomain) return claims.hd === config.hostedDomain ? email : '';
  return email.endsWith('@gmail.com') || typeof claims.hd === 'string' ? email : '';
}

async function finishGoogle(request, url, config) {
  const clearFlow = setAuthCookie(flowCookie, '', 0);
  const transaction = await openAuth(request, config, flowCookie, 'oidc', flowSeconds);
  if (!transaction || url.searchParams.get('state') !== transaction.state) {
    return authRedirect(workspaceLoginPath(null, 'failed'), clearFlow);
  }
  const next = workspaceReturn(transaction.next);
  const failure = (status = 'failed') => authRedirect(workspaceLoginPath(next, status), clearFlow);
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.has('error')) return failure();
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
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
    googleKeys ??= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
    const { payload } = await jwtVerify(idToken, googleKeys, {
      algorithms: ['RS256'], issuer: googleIssuers, audience: config.clientId,
      requiredClaims: ['exp', 'iat', 'sub', 'nonce'], maxTokenAge: '10m', clockTolerance: 30,
    });
    if (payload.nonce !== transaction.nonce || (payload.azp !== undefined && payload.azp !== config.clientId)) return failure();
    const email = trustedGoogleEmail(config, payload);
    if (!email) return failure('account');
    const session = await sealAuth(config, 'session', { email }, sessionSeconds);
    return authRedirect(next, clearFlow, setAuthCookie(sessionCookie, session, sessionSeconds));
  } catch {
    return failure();
  }
}

async function googleSubject(request, config) {
  const session = await openAuth(request, config, sessionCookie, 'session', sessionSeconds);
  return typeof session?.email === 'string' ? 'google:' + session.email : null;
}
