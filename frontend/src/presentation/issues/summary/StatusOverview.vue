<script setup lang="ts">
// A donut by status, coloured by category.
import { computed } from 'vue';
import { countByStatus } from '@/domain/issues/summary';
import type { Card, Category } from '@/domain/issues/types';
import DashboardCard from './DashboardCard.vue';

const props = defineProps<{ cards: Card[] }>();
const tones: Record<Category, string[]> = {
  todo: ['var(--c-slate)', 'var(--border-bold)', 'var(--subtlest)'],
  in_progress: ['var(--bar-prog)', 'var(--c-orange)', 'var(--c-purple)'],
  done: ['var(--c-green)', 'var(--c-teal)', 'var(--c-yellow)'],
};
/** Statuses of one category take that category's shades in turn. */
const statuses = computed(() => {
  const used: Partial<Record<Category, number>> = {};
  return countByStatus(props.cards).map((s) => ({
    ...s,
    color: tones[s.category][(used[s.category] = (used[s.category] ?? -1) + 1) % 3]!,
  }));
});
const R = 70,
  C = 2 * Math.PI * R;
const arcs = computed(() => {
  let off = 0;
  const total = props.cards.length || 1;
  return statuses.value.map((s) => {
    const len = (s.n / total) * C;
    const a = { ...s, dash: `${Math.max(len - 2, 0.01)} ${C}`, off: -off };
    off += len;
    return a;
  });
});
</script>

<template>
  <DashboardCard title="Status overview" hint="Get a snapshot of the status of your work items.">
    <div class="flex items-center gap-8 max-sm:flex-col">
      <svg
        viewBox="0 0 180 180"
        class="size-48 shrink-0"
        role="img"
        :aria-label="`${cards.length} work items by status`"
      >
        <circle
          cx="90"
          cy="90"
          :r="R"
          fill="none"
          style="stroke: var(--bar-todo)"
          stroke-width="18"
          stroke-linecap="butt"
        />
        <circle
          v-for="a in arcs"
          :key="a.name"
          cx="90"
          cy="90"
          :r="R"
          fill="none"
          :style="{ stroke: a.color }"
          stroke-width="18"
          stroke-linecap="butt"
          :stroke-dasharray="a.dash"
          :stroke-dashoffset="a.off"
          transform="rotate(-90 90 90)"
        >
          <title>{{ a.name }}: {{ a.n }}</title>
        </circle>
        <text
          x="90"
          y="88"
          text-anchor="middle"
          class="fill-[var(--text)] text-[28px] font-semibold"
        >
          {{ cards.length }}
        </text>
        <text x="90" y="110" text-anchor="middle" class="fill-[var(--subtle)] text-[12px]">
          Total work items
        </text>
      </svg>
      <ul class="space-y-2 text-sm">
        <li v-for="s in statuses" :key="s.name" class="flex items-center gap-2">
          <span class="size-3 rounded-[3px]" :style="{ background: s.color }" /><span
            class="text-text"
            >{{ s.name }}: {{ s.n }}</span
          >
        </li>
      </ul>
    </div>
  </DashboardCard>
</template>
