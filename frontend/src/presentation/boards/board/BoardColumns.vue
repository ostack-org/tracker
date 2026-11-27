<script setup lang="ts">
import type { ColumnCards } from '@/domain/boards/columns';
import type { Column } from '@/domain/boards/types';
import BoardColumn from './BoardColumn.vue';

defineProps<{ boardColumns: Column[]; columns: Record<string, ColumnCards>; truncated: boolean }>();
const emit = defineEmits<{ create: [] }>();
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-2 overflow-x-auto px-6 pb-4 max-sm:px-4">
    <BoardColumn
      v-for="(col, i) in boardColumns"
      :key="col.id"
      :column="col"
      :cards="columns[col.id]"
      :first="i === 0"
      @create="emit('create')"
    />
    <p v-if="truncated" class="self-end text-xs text-subtlest">
      Showing the first 1000 work items.
    </p>
  </div>
</template>
