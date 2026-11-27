<script setup lang="ts">
import { Ellipsis } from 'lucide-vue-next';
import { UiButton, UiMenuItem, UiPopover } from '@/shared/ui';
import type { BacklogList } from '@/application/boards/useBacklogPlan';
import { useBacklogContext } from './context';

defineProps<{ list: BacklogList }>();
const { plan, sprintForm, boardLink } = useBacklogContext();
const hasActive = plan.hasActive;
const { createSprint, deleteSprint } = plan;
const creating = createSprint.isPending;
</script>

<template>
  <template v-if="list.sprint">
    <UiButton
      v-if="list.sprint.state === 'future'"
      class="ml-1"
      :disabled="hasActive || !list.all.length"
      :title="
        hasActive
          ? 'Complete the active sprint first'
          : !list.all.length
            ? 'Add work items to start this sprint'
            : ''
      "
      @click="sprintForm.open(list.sprint)"
      >Start sprint</UiButton
    >
    <UiButton v-else :to="boardLink()" class="ml-1">Complete sprint</UiButton>
    <UiPopover align="end" :width="180">
      <template #trigger
        ><UiButton variant="subtle" icon aria-label="Sprint actions"
          ><Ellipsis :size="16" /></UiButton
      ></template>
      <template #default="{ close }">
        <UiMenuItem
          @click="
            close();
            sprintForm.open(list.sprint!, true);
          "
          >Edit sprint</UiMenuItem
        >
        <UiMenuItem
          v-if="list.sprint.state === 'future'"
          @click="
            close();
            deleteSprint.mutate(list.sprint!.id);
          "
          >Delete sprint</UiMenuItem
        >
      </template>
    </UiPopover>
  </template>
  <UiButton v-else class="ml-1" :disabled="creating" @click="createSprint.mutate()"
    >Create sprint</UiButton
  >
</template>
