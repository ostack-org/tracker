<script setup lang="ts">
// The side column, as on a work item: status and actions, then the details and
// progress panels the page fills in.
import { Ellipsis, Link2, Trash2 } from 'lucide-vue-next';
import { UiButton, UiMenuItem, UiPanel, UiPopover } from '@/shared/ui';
import { useCopyLink } from '@/shared/composables/useClipboard';
import { ago, dateTime } from '@/shared/lib/format';
import type { Health, Progress } from '@/domain/projects/types';
import HealthBadge from '../marks/HealthBadge.vue';
import PlanStatus from '../marks/PlanStatus.vue';
import ProgressBar from '../marks/ProgressBar.vue';

defineProps<{
  record: {
    status: string;
    health: Health | null;
    progress: Progress;
    created_at: string;
    updated_at: string;
    can_delete: boolean;
  };
  kind: 'project' | 'initiative';
  canWrite: boolean;
}>();
const open = defineModel<{ details: boolean; progress: boolean }>('open', { required: true });
const emit = defineEmits<{ status: [status: string]; update: []; remove: [] }>();
const { copied, copy } = useCopyLink();
</script>

<template>
  <div class="mb-4 flex items-center gap-2">
    <PlanStatus
      :status="record.status"
      :kind="kind"
      variant="button"
      :editable="canWrite"
      @change="(s) => emit('status', s)"
    />
    <HealthBadge :health="record.health" />
    <UiButton
      variant="subtle"
      icon
      class="ml-auto"
      :title="copied ? 'Link copied' : 'Copy link'"
      aria-label="Copy link"
      @click="copy"
      ><Link2 :size="16"
    /></UiButton>
    <UiPopover align="end" :width="200">
      <template #trigger
        ><UiButton variant="subtle" icon aria-label="More actions"><Ellipsis :size="16" /></UiButton
      ></template>
      <template #default="{ close }">
        <UiMenuItem
          v-if="canWrite"
          @click="
            close();
            emit('update');
          "
          >Post an update</UiMenuItem
        >
        <UiMenuItem
          @click="
            close();
            copy();
          "
          ><Link2 :size="16" /> Copy link</UiMenuItem
        >
        <UiMenuItem
          v-if="record.can_delete"
          danger
          @click="
            close();
            emit('remove');
          "
          ><Trash2 :size="16" /> Delete</UiMenuItem
        >
      </template>
    </UiPopover>
  </div>

  <UiPanel v-model:open="open.details" title="Details"><slot name="details" /></UiPanel>
  <UiPanel v-model:open="open.progress" title="Progress">
    <div class="px-4 py-3">
      <ProgressBar :progress="record.progress" />
      <p class="mt-2 text-xs text-subtle"><slot name="progress" /></p>
    </div>
  </UiPanel>

  <div class="space-y-1 px-1 text-xs text-subtlest">
    <p :title="dateTime(record.created_at)">Created {{ ago(record.created_at) }}</p>
    <p :title="dateTime(record.updated_at)">Updated {{ ago(record.updated_at) }}</p>
  </div>
</template>
