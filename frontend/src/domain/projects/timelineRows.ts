// The timeline's rows: projects, and under an open one its work items nested as
// in the space hierarchy.
import { parseDay } from './calendar';
import type { Project, ProjectItem } from './types';

export interface Dates {
  start: number | null;
  end: number | null;
}
export type Row = Dates & {
  id: string;
  kind: 'project' | 'item';
  depth: number;
  project: Project;
  item?: ProjectItem;
  kids: boolean;
  open: boolean;
  loading?: boolean;
};

export function timelineRows(
  projects: Project[],
  items: Record<string, ProjectItem[] | undefined>,
  expanded: Record<string, boolean>,
  pending: Record<string, Dates>,
): Row[] {
  const out: Row[] = [];
  for (const p of projects) {
    const open = !!expanded[p.id];
    const its = items[p.id];
    const d = pending[p.id] ?? { start: parseDay(p.start_date), end: parseDay(p.target_date) };
    out.push({
      id: p.id,
      kind: 'project',
      depth: 0,
      project: p,
      kids: true,
      open,
      ...d,
      loading: open && !its,
    });
    if (!open || !its) continue;
    const ids = new Set(its.map((i) => i.id));
    const kids = new Map<string, ProjectItem[]>();
    const roots: ProjectItem[] = [];
    for (const i of its) {
      if (i.parent_id && ids.has(i.parent_id))
        kids.set(i.parent_id, [...(kids.get(i.parent_id) ?? []), i]);
      else roots.push(i);
    }
    const walk = (list: ProjectItem[], depth: number) => {
      for (const i of list) {
        const k = kids.get(i.id) ?? [];
        const o = expanded[i.id] ?? false;
        const e = pending[i.id] ?? { start: parseDay(i.start_date), end: parseDay(i.due_date) };
        out.push({
          id: i.id,
          kind: 'item',
          depth,
          project: p,
          item: i,
          kids: k.length > 0,
          open: o,
          ...e,
        });
        if (o) walk(k, depth + 1);
      }
    };
    walk(roots, 1);
  }
  return out;
}

export const isDated = (row: Dates) => row.start !== null || row.end !== null;
/** A bar's first and last day; one date alone makes a one-day bar. */
export const barDays = (row: Dates) => ({
  start: row.start ?? row.end!,
  end: row.end ?? row.start!,
});

export type DragMode = 'move' | 'start' | 'end';
/** The dates after dragging a bar, or one of its edges, by some days. */
export function dragDates(from: { start: number; end: number }, mode: DragMode, by: number) {
  if (mode === 'move') return { start: from.start + by, end: from.end + by };
  if (mode === 'start') return { start: Math.min(from.start + by, from.end), end: from.end };
  return { start: from.start, end: Math.max(from.end + by, from.start) };
}
/** How long a bar placed by clicking an undated row is. */
export const defaultSpan = (row: Row) => (row.kind === 'project' ? 28 : 7);
export const rowName = (row: Row) => (row.kind === 'project' ? row.project.name : row.item!.key);
