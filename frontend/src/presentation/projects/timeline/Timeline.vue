<script setup lang="ts">
// A Gantt timeline of projects. Expanding a project loads its work items and
// nests them as in the space hierarchy: epics, then stories and tasks, then
// sub-tasks. Only projects have dates: drag a bar to move it, drag an edge to
// change one date, click an empty project row to give it dates.
import { onMounted, ref, watch } from 'vue';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { useRouter } from 'vue-router';
import { useTimeline } from '@/application/projects/useTimeline';
import { useTimelineDates } from '@/application/projects/useTimelineDates';
import type { Row } from '@/domain/projects/timelineRows';
import type { Project } from '@/domain/projects/types';
import { LEFT, provideTimeline } from './context';
import TimelineGrid from './TimelineGrid.vue';
import TimelineHeader from './TimelineHeader.vue';
import TimelineRow from './TimelineRow.vue';
import TimelineToolbar from './TimelineToolbar.vue';
import { useBarDrag } from './useBarDrag';

const props = withDefaults(
  defineProps<{ org: string; projects: Project[]; editable?: boolean; open?: string[] }>(),
  { editable: true, open: undefined },
);
const router = useRouter();
const { openIssue } = useIssueLink();
const dates = useTimelineDates(() => props.org);
const model = useTimeline(
  () => props.org,
  () => props.projects,
  () => props.open,
  () => dates.pending.value,
);
const { zoom, rows, width, x, today, px } = model;
function openRow(row: Row) {
  if (row.kind === 'project') router.push(`/${props.org}/projects/${row.project.id}`);
  else openIssue(row.item!.key);
}
const bars = useBarDrag({
  editable: () => props.editable,
  px: () => px.value,
  open: openRow,
  dates,
});
const { drag } = bars;
const error = dates.error;
provideTimeline({ model, dates, bars, editable: () => props.editable, openRow });

const scroller = ref<HTMLElement>();
function scrollToToday(smooth = false) {
  const el = scroller.value;
  if (el)
    el.scrollTo({
      left: Math.max(0, x(today) - (el.clientWidth - LEFT) / 3),
      behavior: smooth ? 'smooth' : 'auto',
    });
}
onMounted(() => scrollToToday());
watch(zoom, () => requestAnimationFrame(() => scrollToToday()));
</script>

<template>
  <div class="flex min-h-0 flex-col">
    <TimelineToolbar @today="scrollToToday(true)" />
    <p v-if="error" class="mb-2 text-sm text-danger" role="alert">{{ error }}</p>

    <div
      ref="scroller"
      class="timeline relative min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-surface"
      :class="drag && 'select-none'"
    >
      <div class="relative" :style="{ width: `${LEFT + width}px` }">
        <TimelineHeader />
        <TimelineGrid />
        <TimelineRow v-for="row in rows" :key="row.id" :row="row" />
        <div
          v-if="!projects.length"
          class="sticky left-0 p-10 text-center text-subtlest"
          :style="{ width: `${LEFT}px` }"
        >
          No projects yet.
        </div>
      </div>
    </div>
  </div>
</template>
