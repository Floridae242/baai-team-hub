// The deployable build: Microsoft Entra is the only way in, and there are no development pages.
function authMode(env) {
  if ((env.BAAI_AUTH_MODE || 'entra') !== 'entra') fail(503, 'การตั้งค่าระบบลงชื่อเข้าใช้ไม่ถูกต้อง');
  return 'entra';
}

const developerIdentity = async () => null;
const signInProviderFor = (mode, url, env) => entraProvider(url, env);
const developerPage = () => null;
const developerEnrol = async () => null;
const isDemoMode = () => false;
const bootstrapSubject = (configured) => configured;
