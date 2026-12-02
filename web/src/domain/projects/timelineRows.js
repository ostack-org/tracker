// @ts-check
// The timeline's rows: projects, and under an open one its work items nested as
// in the space hierarchy. Only projects have dates.
import { parseDay } from './calendar.js';

/**
 * @typedef {import('./types.js').Project} Project
 * @typedef {import('./types.js').ProjectItem} ProjectItem
 * @typedef {{ start: number | null, end: number | null }} Dates
 * @typedef {Dates & { id: string, kind: 'project' | 'item', depth: number, project: Project, item?: ProjectItem, kids: boolean, open: boolean, loading?: boolean }} Row
 * @typedef {'move' | 'start' | 'end'} DragMode
 */

/**
 * @param {Project[]} projects
 * @param {Record<string, ProjectItem[] | undefined>} items
 * @param {Record<string, boolean>} expanded
 * @param {Record<string, Dates>} pending
 * @returns {Row[]}
 */
export function timelineRows(projects, items, expanded, pending) {
  /** @type {Row[]} */
  const out = [];
  for (const p of projects) {
    const open = !!expanded[p.id];
    const its = items[p.id];
    const d = pending[p.id] ?? { start: parseDay(p.start_date), end: parseDay(p.target_date) };
    out.push({ id: p.id, kind: 'project', depth: 0, project: p, kids: true, open, ...d, loading: open && !its });
    if (!open || !its) continue;
    const ids = new Set(its.map((i) => i.id));
    /** @type {Map<string, ProjectItem[]>} */
    const kids = new Map();
    /** @type {ProjectItem[]} */
    const roots = [];
    for (const i of its) {
      if (i.parent_id && ids.has(i.parent_id)) kids.set(i.parent_id, [...(kids.get(i.parent_id) ?? []), i]);
      else roots.push(i);
    }
    /** @param {ProjectItem[]} list @param {number} depth */
    const walk = (list, depth) => {
      for (const i of list) {
        const k = kids.get(i.id) ?? [];
        const o = expanded[i.id] ?? false;
        out.push({ id: i.id, kind: 'item', depth, project: p, item: i, kids: k.length > 0, open: o, start: null, end: null });
        if (o) walk(k, depth + 1);
      }
    };
    walk(roots, 1);
  }
  return out;
}

/** @param {Dates} row */
export const isDated = (row) => row.start !== null || row.end !== null;
/** A bar's first and last day; one date alone makes a one-day bar. @param {Dates} row */
export const barDays = (row) => ({ start: /** @type {number} */ (row.start ?? row.end), end: /** @type {number} */ (row.end ?? row.start) });

/**
 * The dates after dragging a bar, or one of its edges, by some days.
 * @param {{ start: number, end: number }} from
 * @param {DragMode} mode
 * @param {number} by
 */
export function dragDates(from, mode, by) {
  if (mode === 'move') return { start: from.start + by, end: from.end + by };
  if (mode === 'start') return { start: Math.min(from.start + by, from.end), end: from.end };
  return { start: from.start, end: Math.max(from.end + by, from.start) };
}
/** How long a bar placed by clicking an undated project is. */
export const defaultSpan = 28;
/** @param {Row} row */
export const rowName = (row) => (row.kind === 'project' ? row.project.name : /** @type {ProjectItem} */ (row.item).key);
