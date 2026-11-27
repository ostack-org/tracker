<script setup lang="ts">
import { Diamond, Pencil, Trash2 } from 'lucide-vue-next';
import { UiButton } from '@/shared/ui';
import { shortDate } from '@/shared/lib/format';
import type { Milestone } from '@/domain/projects/types';
import ProgressBar from '../marks/ProgressBar.vue';

defineProps<{ milestone: Milestone; editable: boolean }>();
const emit = defineEmits<{ edit: []; remove: [] }>();
</script>

<template>
  <tr class="group h-10 border-t border-border hover:bg-hover">
    <td class="pl-3 pr-2">
      <span class="flex items-center gap-2"
        ><Diamond
          :size="14"
          class="shrink-0 text-subtle"
          :fill="
            milestone.progress.total && milestone.progress.done === milestone.progress.total
              ? 'currentColor'
              : 'none'
          "
        /><span class="truncate text-text">{{ milestone.name }}</span></span
      >
    </td>
    <td class="px-2" :class="milestone.target_date ? 'text-text' : 'text-subtle'">
      {{ milestone.target_date ? shortDate(milestone.target_date) : 'None' }}
    </td>
    <td class="px-2"><ProgressBar :progress="milestone.progress" /></td>
    <td class="px-2">
      <div v-if="editable" class="flex justify-end gap-0.5">
        <UiButton
          variant="subtle"
          size="sm"
          icon
          class="invisible group-hover:visible"
          :aria-label="`Edit ${milestone.name}`"
          @click="emit('edit')"
          ><Pencil :size="13"
        /></UiButton>
        <UiButton
          variant="subtle"
          size="sm"
          icon
          class="invisible group-hover:visible"
          :aria-label="`Delete ${milestone.name}`"
          @click="emit('remove')"
          ><Trash2 :size="13"
        /></UiButton>
      </div>
    </td>
  </tr>
</template>
