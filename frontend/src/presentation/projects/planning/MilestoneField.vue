<script setup lang="ts">
import type { Issue } from '@/domain/issues';
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import { shortDate } from '@/shared/lib/format';
import type { Milestone } from '@/domain/projects/types';

defineProps<{ issue: Issue; editable: boolean; milestones: Milestone[] }>();
const emit = defineEmits<{ change: [id: string | null] }>();
</script>

<template>
  <UiProperty label="Milestone">
    <UiPopover v-if="editable" :width="240">
      <template #trigger
        ><button type="button" class="field-button">
          <span v-if="issue.milestone">{{ issue.milestone.name }}</span><span
            v-else
            class="text-subtle"
            >None</span
          >
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          :selected="!issue.milestone"
          @click="
            close();
            emit('change', null);
          "
          >None</UiMenuItem
        >
        <UiMenuItem
          v-for="m in milestones"
          :key="m.id"
          :selected="issue.milestone?.id === m.id"
          @click="
            close();
            emit('change', m.id);
          "
        >
          <span class="flex-1 truncate">{{ m.name }}</span><span
            v-if="m.target_date"
            class="text-xs text-subtlest"
            >{{ shortDate(m.target_date) }}</span
          >
        </UiMenuItem>
        <p v-if="!milestones.length" class="px-3 py-2 text-subtlest">
          This project has no milestones
        </p>
      </template>
    </UiPopover>
    <div v-else class="py-1.5">
      <span v-if="issue.milestone">{{ issue.milestone.name }}</span><span v-else class="text-subtle"
        >None</span
      >
    </div>
  </UiProperty>
</template>
