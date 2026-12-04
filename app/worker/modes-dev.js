// Sign-in and pages used only while developing: demo accounts, a trusted header, Google and the sample document.
// A deployable build uses worker/modes-uat.js instead of this file.
function authMode(env) {
  if (env.LOCAL_DEMO === true) return 'demo';
  const mode = env.BAAI_AUTH_MODE || 'entra';
  if (mode !== 'entra' && mode !== 'sites' && mode !== 'google') fail(503, 'การตั้งค่าระบบลงชื่อเข้าใช้ไม่ถูกต้อง');
  return mode;
}

// Who is calling in a development mode, or null when Microsoft Entra decides.
async function developerIdentity(mode, request, url, env) {
  if (mode === 'entra') return null;
  if (mode === 'google') {
    return { mode, subject: await googleSubject(request, googleConfig(env, url.origin)), signInPath: '/auth/login' };
  }
  return { mode, subject: request.headers.get('oai-authenticated-user-id'), signInPath: '/signin-with-chatgpt?return_to=%2F' };
}

// The configuration and the two steps of the redirect sign-in for this mode.
function signInProviderFor(mode, url, env) {
  if (mode === 'google') {
    const config = googleConfig(env, url.origin);
    return { config, begin: (next) => beginGoogle(config, next), finish: (request) => finishGoogle(request, url, config) };
  }
  if (mode !== 'entra') notFound();
  return entraProvider(url, env);
}

function developerPage(url, env) {
  return env.LOCAL_DEMO === true && url.pathname === '/demo-sources/aar-power-bi' ? asset(DEMO_AAR, 'text/html') : null;
}

const isDemoMode = (mode) => mode === 'demo';
// Google subjects are lower-cased at sign-in; accept the address however it was typed.
const bootstrapSubject = (configured) => (/^google:/i.test(configured) ? configured.toLowerCase() : configured);
