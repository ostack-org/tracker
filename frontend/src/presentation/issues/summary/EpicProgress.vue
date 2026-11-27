<script setup lang="ts">
import { computed } from 'vue';
import { progressByParent } from '@/domain/issues/summary';
import type { Card } from '@/domain/issues/types';
import TypeIcon from '../marks/TypeIcon.vue';
import DashboardCard from './DashboardCard.vue';

const props = defineProps<{ cards: Card[] }>();
const epics = computed(() => progressByParent(props.cards));
const percent = (part: number, whole: number) => (100 * part) / whole;
</script>

<template>
  <DashboardCard
    v-if="epics.length"
    title="Epic progress"
    hint="See how your epics are progressing at a glance."
    class="lg:col-span-2"
  >
    <div class="space-y-3">
      <div
        v-for="e in epics"
        :key="e.key"
        class="grid grid-cols-[minmax(0,240px)_1fr] items-center gap-4 text-sm"
      >
        <RouterLink :to="{ query: { issue: e.key } }" class="flex min-w-0 items-center gap-2"
          ><TypeIcon type="Epic" /><span class="truncate text-text hover:underline">{{
            e.title
          }}</span></RouterLink
        >
        <div
          class="flex h-6 overflow-hidden rounded-md bg-bar-todo"
          :title="`${e.done} done, ${e.prog} in progress, ${e.n - e.done - e.prog} to do`"
        >
          <div
            class="flex items-center bg-bar-done px-1.5 text-xs font-semibold text-[var(--on-accent)]"
            :style="{ width: `${percent(e.done, e.n)}%` }"
          >
            {{ e.done ? Math.round(percent(e.done, e.n)) + '%' : '' }}
          </div>
          <div class="bg-bar-prog" :style="{ width: `${percent(e.prog, e.n)}%` }" />
        </div>
      </div>
    </div>
  </DashboardCard>
</template>
