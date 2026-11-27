<script setup lang="ts">
// Grid lines and today, behind the rows.
import { LEFT, useTimelineContext } from './context';

const { headings, width, x, today, px } = useTimelineContext().model;
</script>

<template>
  <div
    class="pointer-events-none absolute bottom-0 top-14"
    :style="{ left: `${LEFT}px`, width: `${width}px` }"
  >
    <div
      v-for="h in headings.bottom"
      :key="`g${h.left}`"
      class="absolute inset-y-0 border-l border-border opacity-50"
      :style="{ left: `${h.left}px` }"
    />
    <div
      class="absolute inset-y-0 z-[5] w-0.5 -translate-x-1/2 bg-brand"
      :style="{ left: `${x(today) + px / 2}px` }"
      title="Today"
    />
  </div>
</template>
