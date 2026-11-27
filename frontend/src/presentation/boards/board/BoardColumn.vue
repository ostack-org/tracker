<script setup lang="ts">
import { Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import { columnTone, overLimit, type ColumnCards } from '@/domain/boards/columns';
import type { Column } from '@/domain/boards/types';
import { useBoardContext } from './context';
import DraggableCard from './DraggableCard.vue';
import DropMarker from './DropMarker.vue';
import SubtaskGroup from './SubtaskGroup.vue';

const props = defineProps<{ column: Column; cards: ColumnCards | undefined; first: boolean }>();
const emit = defineEmits<{ create: [] }>();
const board = useBoardContext();
const { drag } = board;
const shown = computed(() => props.cards?.flat ?? []);
const count = computed(() => props.cards?.count ?? 0);
</script>

<template>
  <section
    class="flex min-w-[270px] flex-1 basis-0 flex-col rounded-xl bg-column transition-colors"
    :class="drag.over.value?.list === column.id && 'bg-selected'"
    @dragover="drag.move($event, column.id)"
    @dragleave="drag.leave"
    @drop.prevent="board.drop(column.id, shown)"
  >
    <div class="flex h-11 shrink-0 items-center gap-2 px-3 text-sm font-semibold text-text">
      <span
        class="size-2 shrink-0 rounded-full"
        :style="{ background: `var(--bar-${columnTone(column)})` }"
      />
      <span class="truncate">{{ column.name }}</span>
      <span
        class="rounded-full px-1.5 text-xs font-medium"
        :class="overLimit(column, count) ? 'bg-danger-bg text-danger' : 'bg-neutral text-subtle'"
      >
        {{ count }}<template v-if="column.wip_max"> / {{ column.wip_max }}</template>
      </span>
    </div>
    <div class="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto px-1 pb-2">
      <template v-for="c in cards?.loose" :key="c.id">
        <DropMarker v-if="drag.markerAt(column.id, shown, c.key)" />
        <DraggableCard :card="c" :list="column.id" show-parent />
      </template>
      <SubtaskGroup
        v-for="g in cards?.groups"
        :key="g.parent.key"
        :group="g"
        :list="column.id"
        :shown="shown"
      />
      <DropMarker v-if="drag.markerAt(column.id, shown, null)" />
      <UiButton
        v-if="board.canEdit() && first"
        variant="subtle"
        class="mt-1 justify-start text-subtle"
        @click="emit('create')"
      >
        <Plus :size="16" /> Create
      </UiButton>
    </div>
  </section>
</template>
