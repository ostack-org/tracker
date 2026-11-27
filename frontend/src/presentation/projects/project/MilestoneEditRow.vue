<script setup lang="ts">
import { Check, X } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';
import type { Milestones } from '@/application/projects/useMilestones';

const props = defineProps<{ model: Milestones; adding?: boolean }>();
const { draft, save, cancel } = props.model;
</script>

<template>
  <tr class="h-10 border-t border-border">
    <td class="pl-3 pr-2">
      <input
        v-model="draft.name"
        class="input h-8!"
        maxlength="100"
        :placeholder="adding ? 'Milestone name' : undefined"
        aria-label="Milestone name"
        autofocus
        @keydown.enter="save"
        @keydown.esc="cancel"
      />
    </td>
    <td class="px-2">
      <input v-model="draft.target_date" type="date" class="input h-8!" aria-label="Target date" />
    </td>
    <td />
    <td class="px-2">
      <div class="flex justify-end gap-0.5">
        <UiButton
          variant="primary"
          size="sm"
          icon
          :aria-label="adding ? 'Add milestone' : 'Save'"
          :disabled="!draft.name.trim()"
          @click="save"
          ><Check :size="14"
        /></UiButton>
        <UiButton variant="subtle" size="sm" icon aria-label="Cancel" @click="cancel"
          ><X :size="14"
        /></UiButton>
      </div>
    </td>
  </tr>
</template>
