<script setup lang="ts">
// A few points, each with an icon. `delay` staggers them where the list fades in
// line by line (see .pitch in motion.css).
import type { Feature } from './feature';

withDefaults(defineProps<{ points: readonly Feature[]; delay?: number }>(), { delay: 0 });
</script>

<template>
  <ul class="space-y-2.5">
    <li
      v-for="(pt, i) in points"
      :key="pt.text"
      class="pitch-line flex items-start gap-2.5 text-sm text-subtle"
      :style="{ '--i': i + delay }"
    >
      <span
        class="mt-px flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text"
        ><component :is="pt.icon" :size="14"
      /></span>
      {{ pt.text }}
    </li>
  </ul>
</template>
