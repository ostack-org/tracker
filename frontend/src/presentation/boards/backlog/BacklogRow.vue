<script setup lang="ts">
// One line of the backlog: type, key, title, parent, status, priority, assignee.
import { type Card } from '@/domain/issues';
import { ParentChip, PriorityIcon, StatusSelect, TypeIcon } from '@/presentation/issues';
import { UiAvatar } from '@/shared/ui';

defineProps<{ card: Card; org: string; canEdit: boolean }>();
const emit = defineEmits<{ error: [message: string] }>();
</script>

<template>
  <div
    class="flex h-10 cursor-pointer items-center gap-2 border-b border-border bg-surface px-3 text-sm last:border-b-0 hover:bg-hover"
  >
    <TypeIcon :type="card.type" />
    <span
      class="key w-16 shrink-0 text-subtlest"
      :class="card.status.category === 'done' && 'line-through'"
      >{{ card.key }}</span
    >
    <span
      class="min-w-0 truncate font-medium"
      :class="card.status.category === 'done' ? 'text-subtle' : 'text-text'"
      >{{ card.title }}</span
    >
    <span class="flex-1" />
    <ParentChip v-if="card.parent" :parent="card.parent" class="max-w-40 shrink-0 max-sm:hidden" />
    <div class="shrink-0" @click.stop>
      <StatusSelect
        :org="org"
        :issue-key="card.key"
        :name="card.status.name"
        :category="card.status.category"
        :color="card.status.color"
        :version="card.version"
        :disabled="!canEdit"
        @error="(m) => emit('error', m)"
      />
    </div>
    <PriorityIcon :priority="card.priority" :size="14" class="max-sm:hidden" />
    <UiAvatar :person="card.assignee" :size="20" />
  </div>
</template>
