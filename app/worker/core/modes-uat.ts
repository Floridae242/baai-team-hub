// The deployable build: Microsoft Entra is the only way in, and there are no development pages.
function authMode(env: Env) {
  if ((env.BAAI_AUTH_MODE || 'entra') !== 'entra') fail(503, 'การตั้งค่าระบบลงชื่อเข้าใช้ไม่ถูกต้อง');
  return 'entra';
}

const developerIdentity: (mode: string, request: Request, url: URL, env: Env) => Promise<Identity | null> = async () => null;
const signInProviderFor = (mode: string, url: URL, env: Env) => entraProvider(url, env);
const developerPage: (url: URL, env: Env) => Response | null = () => null;
const developerEnrol: (env: Env, slug: string, subject: string) => Promise<Actor | null> = async () => null;
const isDemoMode: (mode: string) => boolean = () => false;
const bootstrapSubject = (configured: string | undefined): string | undefined => configured;
