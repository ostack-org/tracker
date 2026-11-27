<script setup lang="ts">
import { UiPersonName } from '@/shared/ui';
import { shortDate } from '@/shared/lib/format';
import type { Card } from '@/domain/issues/types';
import ParentChip from '../marks/ParentChip.vue';
import PriorityIcon from '../marks/PriorityIcon.vue';
import StatusPill from '../marks/StatusPill.vue';
import TypeIcon from '../marks/TypeIcon.vue';

defineProps<{ card: Card }>();
</script>

<template>
  <tr class="group h-11 cursor-pointer border-b border-border/60 hover:bg-hover">
    <td class="pl-4 pr-3">
      <div class="flex items-center gap-2">
        <TypeIcon :type="card.type" /><span
          class="key text-subtlest group-hover:text-subtle"
          :class="card.status.category === 'done' && 'line-through'"
          >{{ card.key }}</span
        >
      </div>
    </td>
    <td class="px-3">
      <div class="flex min-w-0 items-center gap-2">
        <span
          class="truncate font-medium"
          :class="card.status.category === 'done' ? 'text-subtle' : 'text-text'"
          >{{ card.title }}</span
        >
        <ParentChip v-if="card.parent" :parent="card.parent" class="max-w-48 shrink-0" />
      </div>
    </td>
    <td class="px-3"><StatusPill :name="card.status.name" :category="card.status.category" /></td>
    <td class="px-3">
      <div class="flex items-center gap-2 text-subtle">
        <UiPersonName :person="card.assignee" :size="20" />
      </div>
    </td>
    <td class="whitespace-nowrap px-3 text-subtle">
      {{ card.due_date ? shortDate(card.due_date) : '' }}
    </td>
    <td class="px-3">
      <div v-if="card.priority" class="flex items-center gap-1.5 text-subtle">
        <PriorityIcon :priority="card.priority" :size="14" /> {{ card.priority }}
      </div>
    </td>
    <td class="whitespace-nowrap px-3 text-subtle">{{ shortDate(card.updated_at) }}</td>
  </tr>
</template>
