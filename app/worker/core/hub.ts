// The default is the production SAP Sync Hub. A UAT with its own hub sets ZG_HUB_ORIGIN (an https origin, nothing after the host).
const defaultHubOrigin = 'https://zgsapsynchub-ffemahc2b4hha5de.southeastasia-01.azurewebsites.net';
function hubOriginFor(env: Env): string {
  const value = env.ZG_HUB_ORIGIN?.trim();
  if (!value) return defaultHubOrigin;
  let url: URL | null = null;
  try { url = new URL(value); } catch { url = null; }
  if (!url || url.protocol !== 'https:' || url.href !== url.origin + '/') hubUnavailable();
  return url.origin;
}
const employeeTtl = 60 * 60 * 1000;
const employmentError = 'ไม่พบข้อมูลพนักงาน กรุณาติดต่อ HR';
interface EmployeeDirectory { key: unknown; origin: string; expires: number; byEmail: Map<string, Employee | null>; byId: Map<string, Employee | null> }
let employeeCache: EmployeeDirectory | undefined;

function hubUnavailable(): never {
  fail(503, 'เชื่อมต่อระบบข้อมูลพนักงานไม่ได้ กรุณารอสักครู่แล้วลองอีกครั้ง', 'hub');
}

async function hubGet(env: Env, path: string): Promise<Record<string, any> | null> {
  const key = env.ZG_HUB_API_KEY;
  if (typeof key !== 'string' || !key.trim()) hubUnavailable();
  try {
    const response = await fetch(hubOriginFor(env) + path, {
      headers: { 'x-api-key': key, Accept: 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return null;
    if (!response.ok) hubUnavailable();
    const body = await response.json();
    if (!body || typeof body !== 'object') hubUnavailable();
    return body;
  } catch {
    hubUnavailable();
  }
}

function normalizeEmployeeEmail(value: unknown): string {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : '';
}

const hubText = (value: unknown): string | null => typeof value === 'string' && value.length <= 250 ? value.trim() || null : null;
const hubEmployeeId = (value: unknown): string | null => typeof value === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(value) ? value : null;
const fullName = (first: unknown, last: unknown): string => [hubText(first), hubText(last)].filter(Boolean).join(' ');

async function employeeDirectory(env: Env): Promise<EmployeeDirectory> {
  if (employeeCache?.key === env.ZG_HUB_API_KEY && employeeCache?.origin === hubOriginFor(env) && (employeeCache?.expires as number) > Date.now()) return employeeCache!;
  const body = await hubGet(env, '/api/v1/employees');
  if (!Array.isArray(body?.data)) hubUnavailable();
  const byId = new Map<string, Employee | null>();
  const byEmail = new Map<string, Employee | null>();
  for (const row of body.data) {
    const id = hubEmployeeId(row?.employeeId);
    const email = normalizeEmployeeEmail(row?.email);
    if (!id || row.isActive !== true || row.status === 'R' || row.redacted === true) continue;
    const employee: Employee = {
      employeeId: id,
      name: fullName(row.firstNameTh, row.lastNameTh) || fullName(row.firstName, row.lastName) || null,
      employeeGroup: hubText(row.employeeGroup),
      employeeGroupName: hubText(row.employeeGroupName),
      positionDescription: hubText(row.positionDescription),
    };
    byId.set(id, byId.has(id) ? null : employee);
    if (email) byEmail.set(email, byEmail.has(email) ? null : employee);
  }
  employeeCache = { key: env.ZG_HUB_API_KEY, origin: hubOriginFor(env), expires: Date.now() + employeeTtl, byEmail, byId };
  return employeeCache;
}

async function employeeForEmail(env: Env, email: string): Promise<Employee | null> {
  if (!email) return null;
  const directory = await employeeDirectory(env);
  const employee = directory.byEmail.get(email);
  return employee && directory.byId.get(employee.employeeId) === employee ? employee : null;
}

async function activeEmployee(env: Env, previous: any): Promise<Employee | null> {
  if (!hubEmployeeId(previous?.employeeId)) return null;
  return (await employeeDirectory(env)).byId.get(previous.employeeId) ?? null;
}

async function myCoachStats(env: Env, employee: Employee | null | undefined): Promise<Record<string, unknown>> {
  if (env.ZG_HUB_CM_ENABLED !== 'true' || !employee) notFound();
  const result = await hubGet(env, '/api/v1/cm-stats/' + encodeURIComponent(employee.employeeId));
  if (!result) return { available: false };
  const row = Array.isArray(result.data) ? result.data.find((item) => item?.employeeId === employee.employeeId) : result.data;
  if (row?.employeeId !== employee.employeeId) return { available: false };
  const validDay = (value: unknown): string | null => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
  return {
    available: true, periodFrom: validDay(result.periodFrom), periodTo: validDay(result.periodTo),
    syncedAt: hubText(result.syncedAt),
    roles: Object.fromEntries(['coach', 'mentor', 'coachee', 'mentee'].map((role) => {
      const item = row[role];
      return [role, {
        sessions: Number.isSafeInteger(item?.sessions) && item.sessions >= 0 ? item.sessions : null,
        coveragePct: typeof item?.coveragePct === 'number' && item.coveragePct >= 0 && item.coveragePct <= 100 ? item.coveragePct : null,
        rating: ['good', 'fair', 'low'].includes(item?.rating) ? item.rating : null,
      }];
    })),
  };
}
