<script setup lang="ts">
import { computed } from 'vue';
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import TypeIcon from '../../marks/TypeIcon.vue';
import { useProperty } from './useProperty';

const { work, issue, canEdit, update } = useProperty();
// An item keeps its level in the hierarchy, so only types of that level fit.
const types = computed(() =>
  work.config.data.value?.issue_types.filter(
    (t) => t.hierarchy_level === issue.value.type.hierarchy_level,
  ),
);
</script>

<template>
  <UiProperty label="Work type">
    <UiPopover v-if="canEdit" :width="200">
      <template #trigger
        ><button type="button" class="field-button">
          <TypeIcon :type="issue.type.name" />{{ issue.type.name }}
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          v-for="t in types"
          :key="t.id"
          :selected="issue.type.id === t.id"
          @click="
            close();
            update({ type: t.name });
          "
        >
          <TypeIcon :type="t.name" /> {{ t.name }}
        </UiMenuItem>
      </template>
    </UiPopover>
    <div v-else class="flex items-center gap-2 py-1.5">
      <TypeIcon :type="issue.type.name" />{{ issue.type.name }}
    </div>
  </UiProperty>
</template>
