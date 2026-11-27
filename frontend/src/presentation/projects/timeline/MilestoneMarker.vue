<script setup lang="ts">
import { Diamond } from 'lucide-vue-next';
import { longDay } from '@/domain/projects/calendar';
import { useTimelineContext } from './context';

defineProps<{ name: string; day: number; color: string }>();
const { x, px } = useTimelineContext().model;
</script>

<template>
  <span
    class="absolute top-1/2 z-[6] -translate-x-1/2 -translate-y-1/2"
    :style="{ left: `${x(day) + px / 2}px`, color }"
    :title="`${name}\n${longDay(day)}`"
  >
    <Diamond :size="14" fill="currentColor" stroke="var(--surface)" :stroke-width="2" />
  </span>
</template>
