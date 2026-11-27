<script setup lang="ts">
// Columns split into one row per assignee.
import { ChevronDown, ChevronRight } from 'lucide-vue-next';
import { computed } from 'vue';
import type { Card } from '@/domain/issues';
import { assigneeLanes, inLane, type ColumnCards } from '@/domain/boards/columns';
import type { Column } from '@/domain/boards/types';
import SwimlaneCell from './SwimlaneCell.vue';

const props = defineProps<{
  boardColumns: Column[];
  columns: Record<string, ColumnCards>;
  visible: Card[];
}>();
const collapsed = defineModel<Record<string, boolean>>('collapsed', { required: true });
const lanes = computed(() => assigneeLanes(props.visible));
const laneCards = (lane: string, column: string) => inLane(props.columns[column]?.flat ?? [], lane);
</script>

<template>
  <div class="min-h-0 flex-1 overflow-auto px-6 pb-6">
    <div class="flex gap-2">
      <div
        v-for="col in boardColumns"
        :key="col.id"
        class="min-w-[270px] flex-1 basis-0 rounded-t-xl bg-column px-3 py-2.5 text-sm font-semibold text-text"
      >
        {{ col.name }} <span class="ml-1">{{ columns[col.id]?.count }}</span>
      </div>
    </div>
    <section v-for="lane in lanes" :key="lane.id" class="mt-2">
      <button
        type="button"
        class="flex items-center gap-2 rounded-md px-1 py-1.5 text-sm font-semibold text-text hover:bg-hover"
        @click="collapsed[lane.id] = !collapsed[lane.id]"
      >
        <component :is="collapsed[lane.id] ? ChevronRight : ChevronDown" :size="16" />
        {{ lane.person?.display_name ?? 'Unassigned' }}
        <span class="font-normal text-subtle"
          >({{ lane.count }} work item{{ lane.count === 1 ? '' : 's' }})</span
        >
      </button>
      <div v-if="!collapsed[lane.id]" class="flex gap-2">
        <SwimlaneCell
          v-for="col in boardColumns"
          :key="col.id"
          :list="`${lane.id}:${col.id}`"
          :column="col.id"
          :cards="laneCards(lane.id, col.id)"
        />
      </div>
    </section>
  </div>
</template>
