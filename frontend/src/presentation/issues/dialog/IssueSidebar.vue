<script setup lang="ts">
import { ChevronDown, ChevronRight } from 'lucide-vue-next';
import { computed } from 'vue';
import { ago, dateTime, shortDate } from '@/shared/lib/format';
import StatusSelect from '../marks/StatusSelect.vue';
import { useDialog, type ItemSlotProps, type PlanningSlotProps } from './context';
import IssueDetails from './IssueDetails.vue';

defineSlots<{
  planning(props: PlanningSlotProps): unknown;
  agent(props: ItemSlotProps): unknown;
}>();
const { work, open } = useDialog();
const i = computed(() => work.item.value!);
const canEdit = work.canEdit;
const fail = (message: string) => {
  work.error.value = message;
};
</script>

<template>
  <aside
    class="w-[380px] shrink-0 overflow-y-auto px-6 pb-8 max-md:w-full max-md:border-t max-md:border-border max-md:bg-overlay max-md:pt-4 max-sm:px-4"
  >
    <div class="mb-4 flex items-center gap-2">
      <StatusSelect
        :org="work.org()"
        :issue-key="i.key"
        :name="i.status.name"
        :category="i.status.category"
        :color="i.status.color"
        :version="i.version"
        :disabled="!canEdit"
        variant="button"
        @error="fail"
        @changed="work.refresh()"
      />
      <span v-if="i.resolution" class="text-sm text-subtle">{{ i.resolution.name }}</span>
    </div>

    <div>
      <button
        type="button"
        class="-ml-1 flex h-9 w-full items-center gap-1.5 rounded-md px-1 text-xs font-medium text-subtlest hover:text-subtle"
        @click="open.details = !open.details"
      >
        <component :is="open.details ? ChevronDown : ChevronRight" :size="14" /> Details
      </button>
      <IssueDetails v-if="open.details">
        <template #planning="slot"><slot name="planning" v-bind="slot" /></template>
        <template #agent="slot"><slot name="agent" v-bind="slot" /></template>
      </IssueDetails>
    </div>
    <div class="mt-2 space-y-0.5 border-t border-border pt-4 text-xs text-subtlest">
      <p :title="dateTime(i.created_at)">
        Created {{ shortDate(i.created_at)
        }}<template v-if="i.creator"> by {{ i.creator.display_name }}</template>
      </p>
      <p :title="dateTime(i.updated_at)">Updated {{ ago(i.updated_at) }}</p>
      <p v-if="i.resolved_at" :title="dateTime(i.resolved_at)">
        Resolved {{ shortDate(i.resolved_at) }}
      </p>
    </div>
  </aside>
</template>
