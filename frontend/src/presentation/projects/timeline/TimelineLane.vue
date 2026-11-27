<script setup lang="ts">
// A row's dates: its bar and milestones. An undated row shows where a click
// would put its bar.
import { computed, ref } from 'vue';
import { parseDay } from '@/domain/projects/calendar';
import { defaultSpan, isDated, type Row } from '@/domain/projects/timelineRows';
import { useTimelineContext } from './context';
import MilestoneMarker from './MilestoneMarker.vue';
import TimelineBar from './TimelineBar.vue';

const props = defineProps<{ row: Row }>();
const { model, dates, editable } = useTimelineContext();
const { width, x, px, range } = model;
const ghost = ref<number | null>(null);
const milestones = computed(() =>
  props.row.kind === 'project' ? props.row.project.milestones.filter((m) => m.target_date) : [],
);
function hover(e: MouseEvent) {
  if (!editable() || isDated(props.row)) {
    ghost.value = null;
    return;
  }
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  ghost.value = range.value.start + Math.floor((e.clientX - r.left) / px.value);
}
function place() {
  const start = ghost.value;
  if (start === null) return;
  ghost.value = null;
  dates.save(props.row, start, start + defaultSpan(props.row) - 1);
}
</script>

<template>
  <div
    class="relative"
    :style="{ width: `${width}px` }"
    :class="editable() && !isDated(row) && 'cursor-pointer'"
    @mousemove="hover"
    @mouseleave="ghost = null"
    @click="place"
  >
    <TimelineBar v-if="isDated(row)" :row="row" />
    <div
      v-else-if="ghost !== null"
      class="pointer-events-none absolute top-2 h-6 rounded-md border border-dashed border-border-bold bg-hover"
      :style="{ left: `${x(ghost)}px`, width: `${defaultSpan(row) * px}px` }"
    />
    <MilestoneMarker
      v-for="m in milestones"
      :key="m.id"
      :name="m.name"
      :day="parseDay(m.target_date)!"
      :color="row.project.color"
    />
  </div>
</template>
