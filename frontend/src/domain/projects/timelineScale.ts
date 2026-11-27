// The timeline's horizontal axis: its zoom, range and column headings.
import { monthStart, parseDay, ymd } from './calendar';
import type { Project, ProjectItem } from './types';

export const zooms = ['weeks', 'months', 'quarters'] as const;
export type Zoom = (typeof zooms)[number];
export const pxPerDay: Record<Zoom, number> = { weeks: 28, months: 8, quarters: 3 };

export interface Range {
  start: number;
  days: number;
}
/** Wide enough for every date shown, and some room around today. */
export function timelineRange(
  zoom: Zoom,
  today: number,
  projects: Project[],
  items: ProjectItem[],
): Range {
  const dates = [
    ...projects.flatMap((p) => [
      p.start_date,
      p.target_date,
      ...p.milestones.map((m) => m.target_date),
    ]),
    ...items.flatMap((i) => [i.start_date, i.due_date]),
  ];
  const days = [today, ...dates.map(parseDay).filter((n): n is number => n !== null)];
  const lo = Math.min(...days, today - 30),
    hi = Math.max(...days, today + 120);
  const a = ymd(lo - 21),
    b = ymd(hi + 60);
  const start = zoom === 'quarters' ? monthStart(a.y, a.m - (a.m % 3)) : monthStart(a.y, a.m);
  return { start, days: monthStart(b.y, b.m + 1) - start };
}

export interface Heading {
  left: number;
  width: number;
  label: string;
}
export function timelineHeadings(
  zoom: Zoom,
  { start, days }: Range,
): { top: Heading[]; bottom: Heading[] } {
  const end = start + days,
    px = pxPerDay[zoom];
  const span = (from: number, to: number, label: string): Heading => ({
    left: (from - start) * px,
    width: (to - from) * px,
    label,
  });
  const top: Heading[] = [],
    bottom: Heading[] = [];
  const months: { s: number; e: number; y: number; m: number }[] = [];
  for (let { y, m } = ymd(start); monthStart(y, m) < end; m++) {
    const s = monthStart(y, m),
      e = monthStart(y, m + 1);
    months.push({ s, e, y: ymd(s).y, m: ymd(s).m });
  }
  const name = (m: number, y: number, long: boolean) =>
    new Date(Date.UTC(y, m, 1)).toLocaleDateString(undefined, {
      month: long ? 'long' : 'short',
      year: m === 0 || long ? 'numeric' : undefined,
      timeZone: 'UTC',
    });
  if (zoom === 'quarters') {
    for (const mo of months) {
      if (mo.m % 3 === 0)
        top.push(span(mo.s, monthStart(mo.y, mo.m + 3), `Q${mo.m / 3 + 1} ${mo.y}`));
      bottom.push(span(mo.s, mo.e, name(mo.m, mo.y, false).replace(/\s\d{4}$/, '')));
    }
  } else {
    for (const mo of months) top.push(span(mo.s, mo.e, name(mo.m, mo.y, zoom === 'weeks')));
    for (let d = start + ((7 - ymd(start).wd) % 7); d < end; d += 7)
      bottom.push(span(d, d + 7, String(ymd(d).d)));
  }
  return { top, bottom };
}
