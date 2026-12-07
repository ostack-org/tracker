// @ts-check
// What a timeline shows: the zoom, which rows are open and their work items.
import { computed, createRoot, effect, onCleanup, signal, untrack, watch } from '@ostack/core/reactive/index.js';
import { fetchQuery, query } from '@ostack/core/query/index.js';
import { readStored, writeStored } from '@ostack/ui/lib/storage.js';
import { todayDay } from '@/domain/projects/calendar.js';
import { timelineRows } from '@/domain/projects/timelineRows.js';
import { pxPerDay, timelineHeadings, timelineRange, zooms } from '@/domain/projects/timelineScale.js';
import { itemsQuery } from './queries.js';

const ZOOM = 'timeline-zoom';

/**
 * @param {() => string} org
 * @param {() => import('@/domain/projects/types.js').Project[]} projects
 * @param {() => string[] | undefined} openIds
 * @param {() => Record<string, import('@/domain/projects/timelineRows.js').Dates>} pending
 */
export function useTimeline(org, projects, openIds, pending) {
  const today = todayDay();
  const zoom = signal(zooms.find((z) => z === readStored(ZOOM)) ?? 'months');
  watch(zoom, (z) => writeStored(ZOOM, z));
  const px = computed(() => pxPerDay[zoom()]);

  const expanded = signal(/** @type {Record<string, boolean>} */ (Object.fromEntries((openIds() ?? []).map((id) => [id, true]))));
  watch(openIds, (ids) => {
    const next = { ...expanded.peek() };
    let changed = false;
    for (const id of ids ?? []) if (next[id] === undefined) ((next[id] = true), (changed = true));
    if (changed) expanded.set(next);
  });
  const openProjects = computed(() => projects().filter((p) => expanded()[p.id]).map((p) => p.id));

  // One query per open project, so each refreshes when its work items change.
  /** @type {Map<string, { items: () => import('@/domain/projects/types.js').ProjectItem[] | undefined, dispose: () => void }>} */
  const open = new Map();
  const version = signal(0);
  effect(() => {
    const ids = new Set(openProjects());
    untrack(() => {
      for (const id of ids)
        if (!open.has(id))
          createRoot((dispose) => {
            const q = query({ key: () => itemsQuery(org(), id).key, fn: () => itemsQuery(org(), id).fn() });
            open.set(id, { items: q.data, dispose });
          });
      for (const [id, o] of open)
        if (!ids.has(id)) {
          o.dispose();
          open.delete(id);
        }
      version.update((v) => v + 1);
    });
  });
  onCleanup(() => open.forEach((o) => o.dispose()));
  const items = computed(() => {
    version();
    /** @type {Record<string, import('@/domain/projects/types.js').ProjectItem[] | undefined>} */
    const out = {};
    for (const [id, o] of open) out[id] = o.items();
    return out;
  });

  const rows = computed(() => timelineRows(projects(), items(), expanded(), pending()));
  const allOpen = computed(() => rows().filter((r) => r.kids).every((r) => r.open));
  /** @param {import('@/domain/projects/timelineRows.js').Row} row */
  const toggle = (row) => expanded.update((e) => ({ ...e, [row.id]: !row.open }));
  async function toggleAll() {
    if (allOpen.peek()) return expanded.set({});
    // Open projects first; once their items load, open every parent too.
    expanded.update((e) => ({ ...e, ...Object.fromEntries(projects().map((p) => [p.id, true])) }));
    const lists = await Promise.all(projects().map((p) => fetchQuery({ key: itemsQuery(org(), p.id).key, fn: () => itemsQuery(org(), p.id).fn() })));
    const parents = lists.flat().filter((i) => i.parent_id).map((i) => /** @type {string} */ (i.parent_id));
    expanded.update((e) => ({ ...e, ...Object.fromEntries(parents.map((id) => [id, true])) }));
  }

  const range = computed(() => timelineRange(zoom(), today, projects()));
  const width = computed(() => range().days * px());
  /** Where a day starts, in pixels from the left of the range. @param {number} day */
  const x = (day) => (day - range().start) * px();
  const headings = computed(() => timelineHeadings(zoom(), range()));
  return { today, zoom, px, items, rows, allOpen, toggle, toggleAll, range, width, x, headings };
}
