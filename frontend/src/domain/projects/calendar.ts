// Dates as UTC day numbers, so timeline arithmetic ignores time zones.
import { DAY_MS } from '@/shared/lib/format';

export const parseDay = (s: string | null | undefined) => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!) / DAY_MS;
};
export const formatDay = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const todayDay = (now = new Date()) =>
  Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY_MS);
export const ymd = (n: number) => {
  const d = new Date(n * DAY_MS);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth(),
    d: d.getUTCDate(),
    wd: (d.getUTCDay() + 6) % 7,
  };
};
export const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / DAY_MS;
export const longDay = (n: number) =>
  new Date(n * DAY_MS).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
