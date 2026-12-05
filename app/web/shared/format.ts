// Dates and addresses written exactly as the other screens write them.
const dayMs = 86400000;
// All-day dates stay 'YYYY-MM-DD' text; only report deadlines are instants, read in Thai time.
const thaiTime = (instant: string): string => new Date(Date.parse(instant) + 7 * 3600000).toISOString().slice(0, 16);
export const bangkokDay = (instant: string): string => thaiTime(instant).slice(0, 10);
export const clock = (instant: string): string => thaiTime(instant).slice(11);
export const today = (now: Date = new Date()): string => bangkokDay(now.toISOString());
export const addDays = (date: string, days: number): string => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
export const addMonths = (month: string, count: number): string => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
};

const monthFormat = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const monthNameFormat = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'long' });
const longDayFormat = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const shortDate = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric' });
export const monthTitle = (month: string): string => monthFormat.format(new Date(month + '-15'));
export const monthName = (number: number): string => monthNameFormat.format(new Date(Date.UTC(2001, number - 1, 15)));
export const longDay = (date: string): string => longDayFormat.format(new Date(date));
export const dateLabel = (value: string | null): string => value ? shortDate.format(new Date(value)) : '';

export const link = (page: string, params: Record<string, string> | URLSearchParams = {}): string => {
  const query = new URLSearchParams(params).toString();
  return `#${page}${query ? '?' + query : ''}`;
};
