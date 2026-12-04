// All "days" are calendar dates in Asia/Kolkata, written YYYY-MM-DD.
const TZ = 'Asia/Kolkata';

export const todayKey = (now = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

export const timeNow = (now = new Date()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);

// Date arithmetic is done in UTC so the device's own time zone cannot shift a day.
const toUtc = (key: string) => new Date(`${key}T00:00:00Z`);
export const addDays = (key: string, n: number) => new Date(toUtc(key).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const diffDays = (a: string, b: string) => Math.round((toUtc(a).getTime() - toUtc(b).getTime()) / 86_400_000);
/** 0 = Sunday. */
export const weekday = (key: string) => toUtc(key).getUTCDay();
/** Monday of the week containing the date. */
export const weekStart = (key: string) => addDays(key, -((weekday(key) + 6) % 7));
export const range = (from: string, to: string) =>
  Array.from({ length: Math.max(0, diffDays(to, from) + 1) }, (_, i) => addDays(from, i));
export const formatDate = (key: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('en-IN', { ...options, timeZone: 'UTC' }).format(toUtc(key));
export const addMonths = (month: string, n: number) => {
  const d = toUtc(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};
