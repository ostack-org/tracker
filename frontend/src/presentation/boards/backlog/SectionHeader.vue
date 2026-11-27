<script setup lang="ts">
import { ChevronDown, ChevronRight } from 'lucide-vue-next';
import { UiButton, UiLozenge } from '@/shared/ui';
import { dayMonth } from '@/shared/lib/format';
import type { BacklogList } from '@/application/boards/useBacklogPlan';
import { useBacklogContext } from './context';
import SprintActions from './SprintActions.vue';

defineProps<{ list: BacklogList }>();
const { plan, collapsed } = useBacklogContext();
const canEdit = plan.canEdit;
const counts = [
  { tone: 'todo', title: 'To do' },
  { tone: 'prog', title: 'In progress' },
  { tone: 'done', title: 'Done' },
] as const;
</script>

<template>
  <header class="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 pl-1">
    <UiButton
      variant="subtle"
      size="sm"
      icon
      class="w-6"
      :aria-label="collapsed[list.id] ? 'Expand' : 'Collapse'"
      @click="collapsed[list.id] = !collapsed[list.id]"
    >
      <component :is="collapsed[list.id] ? ChevronRight : ChevronDown" :size="16" />
    </UiButton>
    <h2 class="font-semibold text-text">{{ list.sprint?.name ?? 'Backlog' }}</h2>
    <span v-if="list.sprint?.start_at" class="text-sm text-subtle"
      >{{ dayMonth(list.sprint.start_at) }} – {{ dayMonth(list.sprint.end_at) }}</span
    >
    <span class="text-sm text-subtle"
      >({{ list.all.length }} work item{{ list.all.length === 1 ? '' : 's' }})</span
    >
    <span v-if="list.sprint?.goal" class="min-w-0 truncate text-sm text-subtlest">{{
      list.sprint.goal
    }}</span>
    <div class="ml-auto flex items-center gap-1">
      <UiLozenge
        v-for="c in counts"
        :key="c.tone"
        :tone="c.tone"
        class="min-w-5 justify-center rounded-full"
        :title="c.title"
        >{{ list.counts[c.tone] }}</UiLozenge
      >
      <SprintActions v-if="canEdit" :list="list" />
    </div>
  </header>
</template>
