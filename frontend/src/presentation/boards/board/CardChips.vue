<script setup lang="ts">
import { type Card } from '@/domain/issues';
import { ParentChip, PriorityIcon } from '@/presentation/issues';
import { dayMonth } from '@/shared/lib/format';
import type { Chip } from '@/domain/boards/cardChips';

defineProps<{ card: Card; chips: Chip[]; overdue: boolean }>();
</script>

<template>
  <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
    <template v-for="ch in chips" :key="ch.key">
      <span v-if="ch.kind === 'priority'" class="chip"
        ><PriorityIcon :priority="card.priority" :size="12" />{{ card.priority }}</span
      >
      <span
        v-else-if="ch.kind === 'due'"
        class="chip"
        :class="overdue && 'border-transparent! bg-danger-bg text-danger!'"
        >{{ dayMonth(card.due_date) }}</span
      >
      <ParentChip v-else-if="ch.kind === 'parent'" :parent="card.parent!" class="max-w-full" />
      <span v-for="l in ch.labels" v-else-if="ch.kind === 'labels'" :key="l" class="chip">{{
        l
      }}</span>
      <span v-else class="chip max-w-full truncate" :title="ch.title">{{ ch.text }}</span>
    </template>
  </div>
</template>
