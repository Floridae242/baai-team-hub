import { pathToFileURL } from 'node:url';

const microsoft = 'https://login.microsoftonline.com';
const defaultSapHub = 'https://zgsapsynchub-ffemahc2b4hha5de.southeastasia-01.azurewebsites.net';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const flowToken = /^[A-Za-z0-9_-]{43}$/;
const employeeIdPattern = /^[A-Za-z0-9-]{1,64}$/;

// Same rule as worker/core/hub.ts: ZG_HUB_ORIGIN is an https origin, otherwise the production hub.
function sapHubOrigin(env) {
  const value = env.ZG_HUB_ORIGIN?.trim();
  if (!value) return defaultSapHub;
  let url = null;
  try { url = new URL(value); } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.href !== url.origin + '/') throw new Error('ZG_HUB_ORIGIN ต้องเป็น https origin เท่านั้น');
  return url.origin;
}

// A UAT keeps its data apart, so it names the hub it is allowed to read, even when that is the production one.
function requireNamedHub(env) {
  if (/uat/i.test(env.BAAI_ENVIRONMENT || '') && !env.ZG_HUB_ORIGIN?.trim()) {
    throw new Error('BAAI_ENVIRONMENT เป็น UAT: ต้องตั้ง ZG_HUB_ORIGIN เป็นปลายทาง SAP ที่อนุมัติ');
  }
}

function approvedOrigin(value) {
  let origin;
  try {
    origin = new URL(value);
  } catch {
    throw new Error('กำหนด BAAI_PUBLIC_ORIGIN เป็น URL HTTPS ที่ IT อนุมัติ');
  }
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/' ||
      /^(localhost|127(?:\.\d+){3}|\[::1\]|baai\.example\.com)$/i.test(origin.hostname)) {
    throw new Error('BAAI_PUBLIC_ORIGIN ต้องเป็น HTTPS origin ของปลายทางจริง โดยไม่ใส่ path');
  }
  return origin.origin;
}

function check(condition, message) {
  if (!condition) throw new Error(message);
}

async function read(fetchImpl, url, label, headers) {
  try {
    return await fetchImpl(url, { method: 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(10000) });
  } catch {
    throw new Error('ติดต่อ' + label + 'ไม่ได้ ตรวจ DNS, TLS และการเข้าถึงจากเครื่องนี้');
  }
}

async function json(response, label) {
  try {
    return await response.json();
  } catch {
    throw new Error(label + 'ไม่ส่ง JSON ตามที่คาด');
  }
}

export async function verifyProduction(env, fetchImpl = fetch) {
  const origin = approvedOrigin(env.BAAI_PUBLIC_ORIGIN);
  requireNamedHub(env);
  const tenant = env.ENTRA_TENANT_ID;
  const client = env.ENTRA_CLIENT_ID;
  const employeeId = env.ZG_HUB_VERIFY_EMPLOYEE_ID;
  check(uuid.test(tenant || '') && uuid.test(client || ''), 'กำหนด ENTRA_TENANT_ID และ ENTRA_CLIENT_ID ให้เป็น UUID');
  if (employeeId) {
    check(employeeIdPattern.test(employeeId), 'ZG_HUB_VERIFY_EMPLOYEE_ID มีรูปแบบไม่ถูกต้อง');
    check(Boolean(env.ZG_HUB_API_KEY?.trim()), 'การตรวจ SAP ต้องใช้ ZG_HUB_API_KEY จาก secret store');
  }

  const authority = microsoft + '/' + tenant.toLowerCase();
  const metadataResponse = await read(fetchImpl, authority + '/v2.0/.well-known/openid-configuration', 'Entra tenant');
  check(metadataResponse.status === 200, 'อ่าน Entra tenant ไม่สำเร็จ (HTTP ' + metadataResponse.status + ')');
  const metadata = await json(metadataResponse, 'Entra tenant');
  check(metadata?.issuer === authority + '/v2.0' && metadata.authorization_endpoint === authority + '/oauth2/v2.0/authorize',
    'issuer หรือ authorization endpoint ไม่ตรงกับ Entra tenant ที่ระบุ');

  const state = await read(fetchImpl, origin + '/api/state', 'BAAI Team Hub',
    { 'oai-authenticated-user-id': 'production-verification-no-session' });
  check(state.status === 401, 'ปลายทางต้องปฏิเสธคำขอที่ไม่มี Entra session (HTTP ' + state.status + ')');
  const denied = await json(state, 'BAAI Team Hub');
  check(denied?.sign_in === '/auth/login', 'ปลายทางไม่ได้ใช้หน้าเข้าสู่ระบบ Entra ของ BAAI Team Hub');

  const signIn = await read(fetchImpl, origin + '/auth/login', 'หน้าเข้าสู่ระบบ');
  check(signIn.status === 303, 'หน้าเข้าสู่ระบบไม่ส่งต่อไป Entra (HTTP ' + signIn.status + ')');
  let location;
  try {
    location = new URL(signIn.headers.get('location'));
  } catch {
    throw new Error('หน้าเข้าสู่ระบบไม่ส่ง URL ของ Microsoft');
  }
  const params = location.searchParams;
  check(location.origin + location.pathname === metadata.authorization_endpoint &&
    params.get('client_id') === client.toLowerCase() && params.get('redirect_uri') === origin + '/auth/callback' &&
    params.get('response_type') === 'code' && params.get('code_challenge_method') === 'S256' &&
    ['code_challenge', 'state', 'nonce'].every((key) => flowToken.test(params.get(key) || '')),
    'Tenant, Client ID, Redirect URI หรือพารามิเตอร์ PKCE ไม่ตรงกับการตั้งค่าจริง');
  const authCookie = signIn.headers.getSetCookie().find((value) => value.startsWith('__Host-baai-oidc='));
  check(authCookie && /; Secure/i.test(authCookie) && /; HttpOnly/i.test(authCookie) &&
    /; SameSite=Lax/i.test(authCookie), 'การเข้าสู่ระบบไม่มีคุกกี้ OIDC ตามที่คาด');

  if (employeeId) {
    const sap = await read(fetchImpl, sapHubOrigin(env) + '/api/v1/employees/' + encodeURIComponent(employeeId), 'SAP Hub',
      { 'x-api-key': env.ZG_HUB_API_KEY, Accept: 'application/json' });
    check(sap.status === 200, 'ตรวจ SAP Employee Master ไม่สำเร็จ (HTTP ' + sap.status + ')');
    const payload = await json(sap, 'SAP Hub');
    const rows = Array.isArray(payload?.data) ? payload.data : [payload?.data];
    check(rows.some((row) => row?.employeeId === employeeId && row.isActive === true && row.status !== 'R' && row.redacted !== true),
      'SAP Hub ไม่คืนข้อมูลพนักงานทดสอบที่ยังทำงาน');
  }
  return { entraRedirect: true, sapEmployee: Boolean(employeeId) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await verifyProduction(process.env);
    console.log('ผ่าน: ปลายทางบังคับ Entra session และส่งต่อไป Tenant, Client ID และ callback ที่กำหนด');
    console.log(result.sapEmployee
      ? 'ผ่าน: SAP Hub คืนข้อมูลพนักงานทดสอบที่ยังทำงาน'
      : 'ยังไม่ได้ตรวจ SAP Hub: ระบุ ZG_HUB_VERIFY_EMPLOYEE_ID หากต้องการตรวจ');
    console.log('ยังต้องลงชื่อเข้าใช้ด้วยบัญชี ZyGen จริงเพื่อยืนยัน callback, ฐานข้อมูล และสิทธิ์สมาชิก');
  } catch (error) {
    console.error('ตรวจปลายทางไม่ผ่าน: ' + error.message);
    process.exitCode = 1;
  }
}
