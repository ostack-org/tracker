<script setup lang="ts">
import { computed } from 'vue';
import { UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import { useSearch } from '@/application/issues/queries';
import { canBeParented, isParentLevel } from '@/domain/issues/hierarchy';
import ParentChip from '../../marks/ParentChip.vue';
import TypeIcon from '../../marks/TypeIcon.vue';
import { useProperty } from './useProperty';

const { work, goTo, issue, canEdit, update } = useProperty();
const search = useSearch(work.org, () => ({ spaces: [work.item.value?.space ?? ''] }), 300);
const parents = computed(() =>
  (search.data.value ?? []).filter((c) =>
    isParentLevel(c.hierarchy_level, issue.value.type.hierarchy_level),
  ),
);
</script>

<template>
  <UiProperty label="Parent">
    <UiPopover v-if="canEdit && canBeParented(issue)" :width="320">
      <template #trigger
        ><button type="button" class="field-button">
          <ParentChip v-if="issue.parent" :parent="issue.parent" /><span v-else class="text-subtle"
            >None</span
          >
        </button></template
      >
      <template #default="{ close }">
        <UiMenuItem
          :selected="!issue.parent"
          @click="
            close();
            update({ parent: null });
          "
          >None</UiMenuItem
        >
        <UiMenuItem
          v-for="p in parents"
          :key="p.key"
          :selected="issue.parent?.key === p.key"
          @click="
            close();
            update({ parent: p.key });
          "
        >
          <TypeIcon :type="p.type" /><span class="key shrink-0 text-subtlest">{{ p.key }}</span
          ><span class="truncate">{{ p.title }}</span>
        </UiMenuItem>
        <p v-if="!parents.length" class="px-3 py-2 text-subtlest">
          No possible parents in this space
        </p>
      </template>
    </UiPopover>
    <div v-else class="py-1.5">
      <button v-if="issue.parent" type="button" class="link" @click="goTo(issue.parent.key)">
        {{ issue.parent.key }} {{ issue.parent.title }}</button
      ><span v-else class="text-subtle">None</span>
    </div>
  </UiProperty>
</template>
