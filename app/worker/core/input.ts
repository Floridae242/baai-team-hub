class HttpError extends Error {
  declare status: number;
  declare access?: string;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// `access` names why someone cannot get in, so the page can say what to do about it.
function fail(status: number, message: string, access?: string): never {
  throw Object.assign(new HttpError(status, message), access ? { access } : {});
}

const notFound: () => never = () => fail(404, 'ไม่พบรายการ');
const forbidden: () => never = () => fail(403, 'คุณไม่มีสิทธิ์ทำรายการนี้');
const conflictMessage = 'ข้อมูลมีการเปลี่ยนแปลง กรุณาเปิดข้อมูลล่าสุดแล้วลองอีกครั้ง';
const conflict: () => never = () => fail(409, conflictMessage);

const unsupportedText = 'ข้อความมีอักขระที่ระบบไม่รองรับ';

function textField(value: unknown, label: string, max?: number, required?: true): string;
function textField(value: unknown, label: string, max: number | undefined, required: boolean): string | null;
function textField(value: unknown, label: string, max = 2000, required = true): string | null {
  if (typeof value === 'string' && value.includes('\0')) fail(400, unsupportedText);
  if (typeof value === 'string' && value.trim() && value.length <= max) return value.trim();
  if (!required && (value == null || (typeof value === 'string' && !value.trim()))) return null;
  fail(400, `กรุณากรอก${label}ให้ถูกต้อง (ไม่เกิน ${max} ตัวอักษร)`);
}

function choice<Option extends string | boolean>(value: unknown, options: readonly Option[], label: string): Option {
  if (!options.includes(value as Option)) fail(400, `กรุณาเลือก${label}`);
  return value as Option;
}

function calendarDate(value: unknown, label: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    if (Number.isFinite(+date) && date.toISOString().slice(0, 10) === value) return value;
  }
  fail(400, `กรุณาระบุ${label}ให้ถูกต้อง`);
}

function dateRange(body: JsonBody): [string, string] {
  const start = calendarDate(body.starts_on, 'วันเริ่มต้น');
  const end = calendarDate(body.ends_on, 'วันสิ้นสุด');
  if (end < start) fail(400, 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น');
  return [start, end];
}

// Every date the server shows or compares is a Bangkok (UTC+7) calendar day; instants are stored in UTC.
const BANGKOK_OFFSET_MS = 7 * 3600000;
const DAY_MS = 86400000;
/** The Bangkok calendar day ("YYYY-MM-DD") of an instant; now when none is given. */
const bangkokDay = (instant: string | number = Date.now()): string => new Date(new Date(instant).getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
/** The Bangkok minute ("YYYY-MM-DD HH:mm") of an instant. */
const bangkokMinute = (instant: string): string => new Date(Date.parse(instant) + BANGKOK_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
/** The instant a Bangkok calendar day starts, as UTC ISO text. */
const bangkokDayStart = (day: string): string => new Date(day + 'T00:00:00+07:00').toISOString();
/** The instant after a Bangkok calendar day ends. */
const bangkokDayEnd = (day: string): string => new Date(Date.parse(day + 'T00:00:00+07:00') + DAY_MS).toISOString();

function bangkokDeadline(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    fail(400, 'กรุณาระบุวันและเวลากำหนดส่ง');
  }
  calendarDate(value.slice(0, 10), 'วันที่กำหนดส่ง');
  return new Date(value + ':00+07:00').toISOString();
}

function safeLink(value: unknown): string | null {
  const link = textField(value, 'ลิงก์อ้างอิง', 1000, false);
  if (!link) return null;
  try {
    const url = new URL(link);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // Return the same validation message for any unsupported URL.
  }
  fail(400, 'ลิงก์อ้างอิงต้องเป็น URL แบบ HTTPS หรือ HTTP');
}

async function jsonBody(request: Request): Promise<JsonBody> {
  if (request.headers.get('content-type')?.split(';')[0]!.trim().toLowerCase() !== 'application/json') {
    fail(415, 'รูปแบบข้อมูลต้องเป็น JSON');
  }
  if (Number(request.headers.get('content-length')) > 32768) fail(413, 'ข้อมูลยาวเกินไป');
  if (!request.body) fail(400, 'กรุณาส่งข้อมูลในรูปแบบ JSON');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let raw = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32768) {
        await reader.cancel();
        fail(413, 'ข้อมูลยาวเกินไป');
      }
      raw += decoder.decode(value, { stream: true });
    }
    const result = JSON.parse(raw + decoder.decode());
    if (!result || typeof result !== 'object' || Array.isArray(result)) fail(400, 'รูปแบบข้อมูลไม่ถูกต้อง');
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    fail(400, 'รูปแบบข้อมูลไม่ถูกต้อง');
  }
}

function optionalVersion(value: unknown): string | null {
  return textField(value, 'เวอร์ชันข้อมูล', 64, false);
}

function optionalBoolean(value: unknown, label: string): boolean {
  return value === undefined ? false : choice(value, [true, false], label);
}

function afterVersion(now: string, previous: string): string {
  const last = Date.parse(previous);
  return Number.isFinite(last) && Date.parse(now) <= last ? new Date(last + 1).toISOString() : now;
}
