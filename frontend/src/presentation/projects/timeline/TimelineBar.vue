<script setup lang="ts">
import { computed } from 'vue';
import { longDay } from '@/domain/projects/calendar';
import { barDays, type Row } from '@/domain/projects/timelineRows';
import { useTimelineContext } from './context';

const props = defineProps<{ row: Row }>();
const { model, bars, editable } = useTimelineContext();
const { x, px } = model;
const { drag, down } = bars;
const isProject = computed(() => props.row.kind === 'project');

const color = computed(() => {
  if (isProject.value) return props.row.project.color;
  const c = props.row.item!.status.category;
  return c === 'done'
    ? 'var(--bar-done)'
    : c === 'in_progress'
      ? 'var(--c-blue)'
      : 'var(--c-slate)';
});
const position = computed(() => {
  const { start, end } = barDays(props.row);
  return { left: `${x(start)}px`, width: `${Math.max(px.value, (end - start + 1) * px.value)}px` };
});
const title = computed(() => {
  const { start, end } = barDays(props.row);
  return `${isProject.value ? props.row.project.name : `${props.row.item!.key} ${props.row.item!.title}`}\n${longDay(start)} – ${longDay(end)}`;
});
const doneShare = computed(() => {
  const p = props.row.project.progress;
  return isProject.value && p.total ? p.done / p.total : 0;
});
</script>

<template>
  <div
    class="bar absolute top-2 h-6 overflow-hidden rounded-md shadow-raised"
    :class="[
      editable() && 'cursor-grab active:cursor-grabbing',
      drag?.row.id === row.id && 'ring-2 ring-focus',
    ]"
    :style="{
      ...position,
      background: `color-mix(in srgb, ${color} ${isProject ? 30 : 85}%, var(--surface))`,
    }"
    :title="title"
    @pointerdown="down($event, row, 'move')"
  >
    <div
      v-if="isProject"
      class="absolute inset-y-0 left-0"
      :style="{ width: `${doneShare * 100}%`, background: row.project.color, opacity: 0.55 }"
    />
    <span
      class="relative block truncate px-2 text-xs leading-6 font-medium"
      :class="isProject ? 'text-text' : 'text-[var(--on-accent)]'"
    >
      {{ isProject ? row.project.name : row.item!.title }}
    </span>
    <template v-if="editable()">
      <span
        class="absolute inset-y-0 left-0 w-2 cursor-ew-resize"
        @pointerdown.stop="down($event, row, 'start')"
      />
      <span
        class="absolute inset-y-0 right-0 w-2 cursor-ew-resize"
        @pointerdown.stop="down($event, row, 'end')"
      />
    </template>
  </div>
</template>
