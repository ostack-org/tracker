<script setup lang="ts">
// A project or initiative status: the bold dropdown button at the top of the
// details column, or a lozenge in lists. Toned like work item statuses.
import { computed } from 'vue';
import { boldTone, UiLozenge, UiMenuItem, UiPopover, UiStatusButton } from '@/shared/ui';
import {
  initiativeStatuses,
  projectStatuses,
  statusLabel,
  statusTone,
} from '@/domain/projects/plan';

const props = withDefaults(
  defineProps<{
    status: string;
    kind?: 'project' | 'initiative';
    variant?: 'button' | 'lozenge';
    editable?: boolean;
  }>(),
  { kind: 'project', variant: 'lozenge', editable: false },
);
const emit = defineEmits<{ change: [status: string] }>();
const tone = computed(() => statusTone(props.status));
const options = computed(() => (props.kind === 'project' ? projectStatuses : initiativeStatuses));
</script>

<template>
  <UiPopover v-if="variant === 'button' && editable" :width="200">
    <template #trigger
      ><UiStatusButton :tone="tone">{{ statusLabel(status) }}</UiStatusButton></template
    >
    <template #default="{ close }">
      <UiMenuItem
        v-for="s in options"
        :key="s.k"
        :selected="status === s.k"
        @click="
          close();
          emit('change', s.k);
        "
      >
        <UiLozenge :tone="statusTone(s.k)">{{ s.label }}</UiLozenge>
      </UiMenuItem>
    </template>
  </UiPopover>
  <span
    v-else-if="variant === 'button'"
    class="inline-flex h-8 items-center rounded-md px-3 text-sm font-medium"
    :style="boldTone(tone)"
    >{{ statusLabel(status) }}</span
  >
  <UiLozenge v-else :tone="tone">{{ statusLabel(status) }}</UiLozenge>
</template>
