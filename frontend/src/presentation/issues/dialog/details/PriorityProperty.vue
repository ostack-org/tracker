<script setup lang="ts">
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import PriorityIcon from '../../marks/PriorityIcon.vue';
import { useProperty } from './useProperty';

const { work, issue, canEdit, update } = useProperty();
const config = work.config;
</script>

<template>
  <UiProperty label="Priority">
    <UiPopover v-if="canEdit" :width="200">
      <template #trigger
        ><button type="button" class="field-button">
          <PriorityIcon :priority="issue.priority?.name" />{{ issue.priority?.name ?? 'None' }}
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          v-for="p in config.data.value?.priorities"
          :key="p.id"
          :selected="issue.priority?.id === p.id"
          @click="
            close();
            update({ priority: p.name });
          "
        >
          <PriorityIcon :priority="p.name" /> {{ p.name }}
        </UiMenuItem>
      </template>
    </UiPopover>
    <div v-else class="flex items-center gap-2 py-1.5">
      <PriorityIcon :priority="issue.priority?.name" />{{ issue.priority?.name ?? 'None' }}
    </div>
  </UiProperty>
</template>
