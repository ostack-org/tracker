// @ts-check
// Dates as UTC day numbers, so timeline arithmetic ignores time zones.
import { DAY_MS } from '@/shared/lib/format.js';

/** @param {string | null | undefined} s */
export const parseDay = (s) => {
  if (!s) return null;
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};
/** @param {number} n */
export const formatDay = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);
export const todayDay = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / DAY_MS);
/** @param {number} n */
export const ymd = (n) => {
  const d = new Date(n * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: (d.getUTCDay() + 6) % 7 };
};
/** @param {number} y @param {number} m */
export const monthStart = (y, m) => Date.UTC(y, m, 1) / DAY_MS;
/** @param {number} n */
export const longDay = (n) =>
  new Date(n * DAY_MS).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
