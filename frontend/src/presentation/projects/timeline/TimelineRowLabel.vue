<script setup lang="ts">
// The frozen columns: what the row is, and its status.
import { ChevronDown, ChevronRight } from 'lucide-vue-next';
import { StatusPill, TypeIcon } from '@/presentation/issues';
import { rowName, type Row } from '@/domain/projects/timelineRows';
import PlanIcon from '../marks/PlanIcon.vue';
import PlanStatus from '../marks/PlanStatus.vue';
import { LEFT, useTimelineContext } from './context';

defineProps<{ row: Row }>();
const { model, openRow } = useTimelineContext();
const { items, toggle } = model;
</script>

<template>
  <div
    class="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-surface group-hover:bg-hover"
    :style="{ width: `${LEFT}px` }"
  >
    <div
      class="flex min-w-0 flex-1 items-center gap-1.5 pr-2"
      :style="{ paddingLeft: `${8 + row.depth * 20}px` }"
    >
      <button
        v-if="row.kids"
        type="button"
        class="btn btn-subtle btn-icon size-6! min-h-0! shrink-0 text-subtle"
        :aria-expanded="row.open"
        :aria-label="`${row.open ? 'Collapse' : 'Expand'} ${rowName(row)}`"
        @click="toggle(row)"
      >
        <component :is="row.open ? ChevronDown : ChevronRight" :size="16" />
      </button>
      <span v-else class="w-6 shrink-0" />
      <template v-if="row.kind === 'project'">
        <PlanIcon :icon="row.project.icon" :color="row.project.color" :size="20" />
        <button
          type="button"
          class="min-w-0 truncate text-left font-medium text-text hover:underline"
          @click="openRow(row)"
        >
          {{ row.project.name }}
        </button>
        <span v-if="row.loading" class="text-xs text-subtlest">Loading…</span>
        <span v-else-if="row.open && !items[row.id]?.length" class="text-xs text-subtlest"
          >No work items</span
        >
      </template>
      <template v-else>
        <TypeIcon :type="row.item!.type" />
        <button
          type="button"
          class="flex min-w-0 items-center gap-2 text-left hover:underline"
          @click="openRow(row)"
        >
          <span
            class="key shrink-0 text-subtle"
            :class="row.item!.status.category === 'done' && 'line-through'"
            >{{ row.item!.key }}</span
          >
          <span class="truncate text-text">{{ row.item!.title }}</span>
        </button>
      </template>
    </div>
    <div class="flex w-[132px] shrink-0 items-center px-3">
      <PlanStatus
        v-if="row.kind === 'project'"
        :status="row.project.status"
        class="max-w-full truncate"
      />
      <StatusPill
        v-else
        :name="row.item!.status.name"
        :category="row.item!.status.category"
        :color="row.item!.status.color"
        class="max-w-full truncate"
      />
    </div>
  </div>
</template>
