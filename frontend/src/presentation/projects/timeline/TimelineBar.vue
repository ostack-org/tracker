<script setup lang="ts">
import { computed } from 'vue';
import { longDay } from '@/domain/projects/calendar';
import { barDays, type Row } from '@/domain/projects/timelineRows';
import { useTimelineContext } from './context';

const props = defineProps<{ row: Row }>();
const { model, bars, editable } = useTimelineContext();
const { x, px } = model;
const { drag, down } = bars;
const position = computed(() => {
  const { start, end } = barDays(props.row);
  return { left: `${x(start)}px`, width: `${Math.max(px.value, (end - start + 1) * px.value)}px` };
});
const title = computed(() => {
  const { start, end } = barDays(props.row);
  return `${props.row.project.name}\n${longDay(start)} – ${longDay(end)}`;
});
const doneShare = computed(() => {
  const p = props.row.project.progress;
  return p.total ? p.done / p.total : 0;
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
      background: `color-mix(in srgb, ${row.project.color} 30%, var(--surface))`,
    }"
    :title="title"
    @pointerdown="down($event, row, 'move')"
  >
    <div
      class="absolute inset-y-0 left-0"
      :style="{ width: `${doneShare * 100}%`, background: row.project.color, opacity: 0.55 }"
    />
    <span class="relative block truncate px-2 text-xs leading-6 font-medium text-text">
      {{ row.project.name }}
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
