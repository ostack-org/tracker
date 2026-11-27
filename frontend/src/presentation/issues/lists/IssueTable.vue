<script setup lang="ts">
// A table of work items, as in the list view.
import { ChevronDown, ChevronUp } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { nextSort, sortCards, type Sort, type SortColumn } from '@/domain/issues/cardSort';
import type { Card } from '@/domain/issues/types';
import IssueTableRow from './IssueTableRow.vue';

const props = defineProps<{ cards: Card[]; empty?: string; showSpace?: boolean }>();
const { openIssue } = useIssueLink();
const sort = ref<Sort>(null);
const rows = computed(() => sortCards(props.cards, sort.value));
const columns: { id: SortColumn; label: string; cls: string }[] = [
  { id: 'key', label: 'Key', cls: 'w-32 pl-4' },
  { id: 'title', label: 'Summary', cls: 'min-w-72' },
  { id: 'status', label: 'Status', cls: 'w-36' },
  { id: 'assignee', label: 'Assignee', cls: 'w-48' },
  { id: 'due', label: 'Due date', cls: 'w-28' },
  { id: 'priority', label: 'Priority', cls: 'w-28' },
  { id: 'updated', label: 'Updated', cls: 'w-32' },
];
</script>

<template>
  <div class="overflow-auto">
    <table class="w-full min-w-[960px] border-collapse text-sm">
      <thead class="sticky top-0 z-10 bg-surface">
        <tr>
          <th v-for="c in columns" :key="c.id" class="table-head" :class="c.cls">
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-hover"
              @click="sort = nextSort(sort, c.id)"
            >
              {{ c.label }}
              <component
                :is="sort?.asc ? ChevronUp : ChevronDown"
                v-if="sort?.by === c.id"
                :size="14"
              />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <IssueTableRow v-for="c in rows" :key="c.id" :card="c" @click="openIssue(c.key)" />
        <tr v-if="!rows.length">
          <td :colspan="columns.length" class="p-10 text-center text-subtlest">
            {{ empty ?? 'No work items' }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
