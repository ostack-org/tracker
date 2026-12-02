// @ts-check
// The timeline's horizontal axis: its zoom, range and column headings.
import { monthStart, parseDay, ymd } from './calendar.js';

/**
 * @typedef {'weeks' | 'months' | 'quarters'} Zoom
 * @typedef {{ start: number, days: number }} Range
 * @typedef {{ left: number, width: number, label: string }} Heading
 */
/** @type {Zoom[]} */
export const zooms = ['weeks', 'months', 'quarters'];
/** @type {Record<Zoom, number>} */
export const pxPerDay = { weeks: 28, months: 8, quarters: 3 };

/**
 * Wide enough for every date shown, and some room around today.
 * @param {Zoom} zoom
 * @param {number} today
 * @param {import('./types.js').Project[]} projects
 * @returns {Range}
 */
export function timelineRange(zoom, today, projects) {
  const dates = projects.flatMap((p) => [p.start_date, p.target_date, ...p.milestones.map((m) => m.target_date)]);
  const days = [today, ...dates.map(parseDay).filter((n) => n !== null)];
  const lo = Math.min(...days, today - 30);
  const hi = Math.max(...days, today + 120);
  const a = ymd(lo - 21);
  const b = ymd(hi + 60);
  const start = zoom === 'quarters' ? monthStart(a.y, a.m - (a.m % 3)) : monthStart(a.y, a.m);
  return { start, days: monthStart(b.y, b.m + 1) - start };
}

/**
 * @param {Zoom} zoom
 * @param {Range} range
 * @returns {{ top: Heading[], bottom: Heading[] }}
 */
export function timelineHeadings(zoom, { start, days }) {
  const end = start + days;
  const px = pxPerDay[zoom];
  /** @param {number} from @param {number} to @param {string} label @returns {Heading} */
  const span = (from, to, label) => ({ left: (from - start) * px, width: (to - from) * px, label });
  /** @type {Heading[]} */
  const top = [];
  /** @type {Heading[]} */
  const bottom = [];
  /** @type {{ s: number, e: number, y: number, m: number }[]} */
  const months = [];
  for (let { y, m } = ymd(start); monthStart(y, m) < end; m++) {
    const s = monthStart(y, m);
    const e = monthStart(y, m + 1);
    months.push({ s, e, y: ymd(s).y, m: ymd(s).m });
  }
  /** @param {number} m @param {number} y @param {boolean} long */
  const name = (m, y, long) =>
    new Date(Date.UTC(y, m, 1)).toLocaleDateString(undefined, {
      month: long ? 'long' : 'short',
      year: m === 0 || long ? 'numeric' : undefined,
      timeZone: 'UTC',
    });
  if (zoom === 'quarters') {
    for (const mo of months) {
      if (mo.m % 3 === 0) top.push(span(mo.s, monthStart(mo.y, mo.m + 3), `Q${mo.m / 3 + 1} ${mo.y}`));
      bottom.push(span(mo.s, mo.e, name(mo.m, mo.y, false).replace(/\s\d{4}$/, '')));
    }
  } else {
    for (const mo of months) top.push(span(mo.s, mo.e, name(mo.m, mo.y, zoom === 'weeks')));
    for (let d = start + ((7 - ymd(start).wd) % 7); d < end; d += 7) bottom.push(span(d, d + 7, String(ymd(d).d)));
  }
  return { top, bottom };
}
