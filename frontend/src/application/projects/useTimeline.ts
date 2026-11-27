// What a timeline shows: the zoom, which rows are open and their work items.
import { useQueries, useQueryClient } from '@tanstack/vue-query';
import { computed, ref, watch } from 'vue';
import { readStored, writeStored } from '@/shared/lib/storage';
import { todayDay } from '@/domain/projects/calendar';
import { timelineRows, type Dates, type Row } from '@/domain/projects/timelineRows';
import {
  pxPerDay,
  timelineHeadings,
  timelineRange,
  zooms,
  type Zoom,
} from '@/domain/projects/timelineScale';
import type { Project, ProjectItem } from '@/domain/projects/types';
import { itemsQuery } from './queries';

const ZOOM = 'timeline-zoom';

export function useTimeline(
  org: () => string,
  projects: () => Project[],
  openIds: () => string[] | undefined,
  pending: () => Record<string, Dates>,
) {
  const qc = useQueryClient();
  const today = todayDay();
  const zoom = ref<Zoom>(zooms.find((z) => z === readStored(ZOOM)) ?? 'months');
  watch(zoom, (z) => writeStored(ZOOM, z));
  const px = computed(() => pxPerDay[zoom.value]);

  const expanded = ref<Record<string, boolean>>(
    Object.fromEntries((openIds() ?? []).map((id) => [id, true])),
  );
  watch(openIds, (ids) => ids?.forEach((id) => (expanded.value[id] ??= true)));
  const openProjects = computed(() =>
    projects()
      .filter((p) => expanded.value[p.id])
      .map((p) => p.id),
  );
  const queries = useQueries({
    queries: computed(() => openProjects.value.map((id) => itemsQuery(org(), id))),
  });
  const items = computed(() => {
    const out: Record<string, ProjectItem[] | undefined> = {};
    openProjects.value.forEach((id, i) => (out[id] = queries.value[i]?.data));
    return out;
  });

  const rows = computed(() => timelineRows(projects(), items.value, expanded.value, pending()));
  const allOpen = computed(() => rows.value.filter((r) => r.kids).every((r) => r.open));
  const toggle = (row: Row) => {
    expanded.value[row.id] = !row.open;
  };
  async function toggleAll() {
    if (allOpen.value) {
      expanded.value = {};
      return;
    }
    // Open projects first; once their items load, open every parent too.
    projects().forEach((p) => (expanded.value[p.id] = true));
    const lists = await Promise.all(projects().map((p) => qc.fetchQuery(itemsQuery(org(), p.id))));
    lists.flat().forEach((i) => {
      if (i.parent_id) expanded.value[i.parent_id] = true;
    });
  }

  const range = computed(() =>
    timelineRange(
      zoom.value,
      today,
      projects(),
      Object.values(items.value).flatMap((list) => list ?? []),
    ),
  );
  const width = computed(() => range.value.days * px.value);
  /** Where a day starts, in pixels from the left of the range. */
  const x = (day: number) => (day - range.value.start) * px.value;
  const headings = computed(() => timelineHeadings(zoom.value, range.value));
  return { today, zoom, px, items, rows, allOpen, toggle, toggleAll, range, width, x, headings };
}
