<script setup lang="ts">
import { ChevronDown, Clock, Plus, Settings } from 'lucide-vue-next';
import { computed } from 'vue';
import { type CardFilterModel } from '@/application/issues';
import { FilterBar } from '@/presentation/issues';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
import { groupLabels, type GroupBy } from '@/domain/boards/columns';
import { timeRemaining } from '@/domain/boards/sprint';
import type { Sprint } from '@/domain/boards/types';

const props = defineProps<{
  filter: CardFilterModel;
  listMode: boolean;
  sprint: Sprint | undefined;
  canEdit: boolean;
  canAdmin: boolean;
}>();
const groupBy = defineModel<GroupBy>('groupBy', { required: true });
const emit = defineEmits<{ complete: []; settings: []; create: [] }>();
const remaining = computed(() => timeRemaining(props.sprint, Date.now()));
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 px-6 py-4 max-sm:px-4">
    <FilterBar :f="filter" :placeholder="listMode ? 'Search list' : 'Search board'" />
    <div class="ml-auto flex items-center gap-2">
      <span
        v-if="sprint && remaining"
        class="flex items-center gap-1 text-sm text-subtle"
        :title="`${sprint.name}${sprint.goal ? ': ' + sprint.goal : ''}`"
        ><Clock :size="16" /> {{ remaining }}</span
      >
      <UiButton v-if="sprint && canEdit" @click="emit('complete')">Complete sprint</UiButton>
      <UiPopover v-if="!listMode" align="end" :width="200">
        <template #trigger="{ open }">
          <UiButton :selected="open"
            >Group: {{ groupLabels[groupBy] }} <ChevronDown :size="16"
          /></UiButton>
        </template>
        <template #default="{ close }">
          <UiMenuItem
            v-for="(label, k) in groupLabels"
            :key="k"
            :selected="groupBy === k"
            @click="
              groupBy = k;
              close();
            "
            >{{ label }}</UiMenuItem
          >
        </template>
      </UiPopover>
      <UiButton
        v-if="canAdmin"
        icon
        aria-label="Board settings"
        title="Board settings"
        @click="emit('settings')"
        ><Settings :size="16"
      /></UiButton>
      <UiButton v-if="canEdit" variant="primary" @click="emit('create')"
        ><Plus :size="16" :stroke-width="2.5" /> Create</UiButton
      >
    </div>
  </div>
</template>
