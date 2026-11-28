<script setup lang="ts">
import { computed } from 'vue';
import { UiPersonName } from '@/shared/ui';
import type { IssueSummary } from '@/domain/issues/types';
import PriorityIcon from '../marks/PriorityIcon.vue';
import StatusSelect from '../marks/StatusSelect.vue';
import TypeIcon from '../marks/TypeIcon.vue';
import { useDialog } from './context';

defineProps<{ child: IssueSummary }>();
const { work, goTo } = useDialog();
const canEdit = computed(() => work.canEdit.value);
const fail = (message: string) => {
  work.error.value = message;
};
</script>

<template>
  <tr
    class="h-10 cursor-pointer border-b border-border last:border-0 hover:bg-hover"
    @click="goTo(child.key)"
  >
    <td class="pl-3 pr-2">
      <div class="flex min-w-0 items-center gap-2">
        <TypeIcon :type="child.type ?? 'Task'" /><span
          class="key shrink-0 text-subtlest"
          :class="child.status_category === 'done' && 'line-through'"
          >{{ child.key }}</span
        ><span class="truncate text-text">{{ child.title }}</span>
      </div>
    </td>
    <td class="px-2"><PriorityIcon :priority="child.priority" /></td>
    <td class="px-2">
      <div class="flex min-w-0 items-center gap-2"><UiPersonName :person="child.assignee" /></div>
    </td>
    <td class="px-2" @click.stop>
      <StatusSelect
        :org="work.org()"
        :issue-key="child.key"
        :name="child.status ?? ''"
        :category="child.status_category"
        :color="child.status_color"
        :disabled="!canEdit"
        @error="fail"
        @changed="work.refresh()"
      />
    </td>
  </tr>
</template>
