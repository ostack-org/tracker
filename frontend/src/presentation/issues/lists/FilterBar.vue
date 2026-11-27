<script setup lang="ts">
// Search box, assignee avatars and dropdown filters, as on the board toolbar.
import { UiButton, UiCheckboxMenu, UiSearchInput } from '@/shared/ui';
import type { CardFilterModel } from '@/application/issues/useCardFilter';
import ParentChip from '../marks/ParentChip.vue';
import TypeIcon from '../marks/TypeIcon.vue';
import AssigneeToggles from './AssigneeToggles.vue';

const props = defineProps<{ f: CardFilterModel; placeholder?: string }>();
const f = props.f;
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UiSearchInput v-model="f.filter.text" :label="placeholder ?? 'Search board'" class="w-44" />
    <AssigneeToggles
      v-if="f.people.length || f.hasUnassigned"
      :people="f.people"
      :unassigned="f.hasUnassigned"
      :picked="f.filter.assignees"
      @toggle="f.toggleAssignee"
    />
    <UiCheckboxMenu
      v-if="f.parentOptions.length"
      v-model="f.filter.parents"
      label="Epic"
      :options="f.parentOptions"
    >
      <template #option="{ option }"
        ><ParentChip :parent="{ key: option.value, title: option.label }"
      /></template>
    </UiCheckboxMenu>
    <UiCheckboxMenu v-model="f.filter.types" label="Type" :options="f.typeOptions">
      <template #option="{ option }"><TypeIcon :type="option.value" /> {{ option.label }}</template>
    </UiCheckboxMenu>
    <UiButton v-if="f.active" variant="subtle" @click="f.clear()">Clear filters</UiButton>
    <slot />
  </div>
</template>
