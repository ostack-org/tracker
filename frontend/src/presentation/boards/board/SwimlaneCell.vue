<script setup lang="ts">
import type { Card } from '@/domain/issues';
import { useBoardContext } from './context';
import DraggableCard from './DraggableCard.vue';
import DropMarker from './DropMarker.vue';

defineProps<{ list: string; column: string; cards: Card[] }>();
const board = useBoardContext();
const { drag } = board;
</script>

<template>
  <div
    class="flex min-h-16 min-w-[270px] flex-1 basis-0 flex-col gap-1 rounded-md bg-column p-1"
    :class="drag.over.value?.list === list && 'outline-2 outline-dashed outline-brand'"
    @dragover="drag.move($event, list)"
    @dragleave="drag.leave"
    @drop.prevent="board.drop(column, cards)"
  >
    <template v-for="c in cards" :key="c.id">
      <DropMarker v-if="drag.markerAt(list, cards, c.key)" />
      <!-- A card keeps its column, not its lane, as the list it comes from. -->
      <DraggableCard :card="c" :list="column" show-parent />
    </template>
    <DropMarker v-if="drag.markerAt(list, cards, null)" />
  </div>
</template>
