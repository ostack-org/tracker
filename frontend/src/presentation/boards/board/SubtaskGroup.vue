<script setup lang="ts">
// Sub-tasks gathered under their parent inside a column.
import { type Card } from '@/domain/issues';
import { TypeIcon } from '@/presentation/issues';
import type { Group } from '@/domain/boards/columns';
import { useBoardContext } from './context';
import DraggableCard from './DraggableCard.vue';
import DropMarker from './DropMarker.vue';

defineProps<{ group: Group; list: string; shown: Card[] }>();
const board = useBoardContext();
const { drag } = board;
</script>

<template>
  <div class="rounded-lg bg-group p-1">
    <button
      type="button"
      class="flex w-full items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-xs hover:bg-hover"
      @click="board.open(group.parent.key)"
    >
      <TypeIcon :type="group.type ?? 'Story'" :size="14" />
      <span class="key shrink-0 text-subtlest">{{ group.parent.key }}</span>
      <span class="truncate text-text">{{ group.parent.title }}</span>
    </button>
    <div class="flex flex-col gap-1">
      <template v-for="c in group.cards" :key="c.id">
        <DropMarker v-if="drag.markerAt(list, shown, c.key)" />
        <DraggableCard :card="c" :list="list" />
      </template>
    </div>
  </div>
</template>
