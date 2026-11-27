<script setup lang="ts">
import { computed } from 'vue';
import { CalendarClock, CircleCheck, FilePlus2, Pencil } from 'lucide-vue-next';
import { recentActivity } from '@/domain/issues/summary';
import type { Card } from '@/domain/issues/types';

const props = defineProps<{ cards: Card[] }>();
const now = Date.now();
const stats = computed(() => {
  const n = recentActivity(props.cards, now);
  return [
    { icon: CircleCheck, n: n.completed, label: 'completed', hint: 'in the last 7 days' },
    { icon: Pencil, n: n.updated, label: 'updated', hint: 'in the last 7 days' },
    { icon: FilePlus2, n: n.created, label: 'created', hint: 'in the last 7 days' },
    { icon: CalendarClock, n: n.dueSoon, label: 'due soon', hint: 'in the next 7 days' },
  ];
});
</script>

<template>
  <div class="mb-4 grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
    <div
      v-for="s in stats"
      :key="s.label"
      class="flex items-center gap-3 rounded-xl border border-border bg-raised p-4 shadow-raised"
    >
      <span
        class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-selected text-selected-text"
        ><component :is="s.icon" :size="20"
      /></span>
      <div>
        <div class="font-semibold text-text">{{ s.n }} {{ s.label }}</div>
        <div class="text-sm text-subtle">{{ s.hint }}</div>
      </div>
    </div>
  </div>
</template>
