<script setup lang="ts" generic="T extends { key: string; n: number; pct: number }">
// Rows of a label (the `label` slot) beside its share of all the work.
defineProps<{
  rows: T[];
  heading: string;
  barHeading: string;
  color: string;
  labelWidth: 'narrow' | 'wide';
}>();
</script>

<template>
  <div
    class="grid items-center gap-x-4 gap-y-3 text-sm"
    :class="
      labelWidth === 'wide' ? 'grid-cols-[minmax(0,180px)_1fr]' : 'grid-cols-[minmax(0,140px)_1fr]'
    "
  >
    <span class="text-xs font-semibold text-subtle">{{ heading }}</span><span
      class="text-xs font-semibold text-subtle"
      >{{ barHeading }}</span
    >
    <template v-for="r in rows" :key="r.key">
      <slot name="label" :row="r" />
      <div class="h-6 overflow-hidden rounded-md bg-neutral" :title="`${r.n} work items`">
        <div
          class="flex h-full items-center rounded-md px-2 text-xs font-semibold text-[var(--on-accent)]"
          :style="{ background: color, width: `${Math.max(r.pct, 8)}%` }"
        >
          {{ r.pct }}%
        </div>
      </div>
    </template>
  </div>
</template>
