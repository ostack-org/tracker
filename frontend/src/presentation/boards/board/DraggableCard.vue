<script setup lang="ts">
import type { Card } from '@/domain/issues';
import BoardCard from './BoardCard.vue';
import { useBoardContext } from './context';

defineProps<{ card: Card; list: string; showParent?: boolean }>();
const board = useBoardContext();
const { drag } = board;
</script>

<template>
  <div
    :data-card="card.key"
    :draggable="board.canEdit()"
    :class="drag.dragging.value === card.key && 'opacity-40'"
    @dragstart="drag.start($event, card.key, list)"
    @dragend="drag.end"
    @click="board.open(card.key)"
  >
    <BoardCard
      :card="card"
      :show-parent="showParent"
      :agent-run="board.agentRun(card.key)"
      v-bind="board.cardProps()"
    />
  </div>
</template>
