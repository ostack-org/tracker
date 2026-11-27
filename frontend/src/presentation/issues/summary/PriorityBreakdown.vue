<script setup lang="ts">
import { computed } from 'vue';
import { countByPriority } from '@/domain/issues/summary';
import type { Card } from '@/domain/issues/types';
import PriorityIcon from '../marks/PriorityIcon.vue';
import DashboardCard from './DashboardCard.vue';

const props = defineProps<{ cards: Card[] }>();
const priorities = computed(() => countByPriority(props.cards));
const max = computed(() => Math.max(1, ...priorities.value.map((p) => p.n)));
const colors: Record<string, string> = {
  Highest: 'var(--c-red)',
  High: 'var(--c-pink)',
  Medium: 'var(--c-orange)',
  Low: 'var(--c-blue)',
  Lowest: 'var(--c-cyan)',
};
</script>

<template>
  <DashboardCard
    title="Priority breakdown"
    hint="Get a holistic view of how work is being prioritized."
  >
    <div class="flex h-48 items-end gap-4 border-b border-border pb-px">
      <div
        v-for="p in priorities"
        :key="p.name"
        class="flex h-full flex-1 flex-col items-center justify-end gap-1"
      >
        <span class="text-xs text-subtle">{{ p.n }}</span>
        <div
          class="w-full max-w-14 rounded-t-md"
          :style="{
            height: `${(p.n / max) * 85}%`,
            background: colors[p.name] ?? 'var(--c-slate)',
          }"
          :title="`${p.name}: ${p.n}`"
        />
      </div>
    </div>
    <div class="mt-2 flex gap-4">
      <div
        v-for="p in priorities"
        :key="p.name"
        class="flex flex-1 items-center justify-center gap-1 text-xs text-subtle"
      >
        <PriorityIcon :priority="p.name" :size="14" />{{ p.name }}
      </div>
    </div>
  </DashboardCard>
</template>
