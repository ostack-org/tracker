<script setup lang="ts">
// The status control: shows the current status and lists the workflow's
// transitions out of it. As a button it is the large coloured control of the
// item view; as a lozenge it fits table rows.
import { ChevronDown } from 'lucide-vue-next';
import { computed } from 'vue';
import { softTone, UiMenuItem, UiPopover, UiStatusButton } from '@/shared/ui';
import { useTransitions } from '@/application/issues/useTransitions';
import type { PaletteColor } from '@/shared/domain/palette';
import { statusTone } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';
import StatusPill from './StatusPill.vue';
import TransitionComment from './TransitionComment.vue';

const props = withDefaults(
  defineProps<{
    org: string;
    issueKey: string;
    name: string;
    category: Category | string | undefined;
    color?: PaletteColor | null;
    version?: number;
    disabled?: boolean;
    variant?: 'button' | 'lozenge';
  }>(),
  { variant: 'lozenge' },
);
const emit = defineEmits<{ error: [message: string]; changed: [] }>();
const { transitions, move, load, asking, take, answer } = useTransitions(
  { org: () => props.org, key: () => props.issueKey, version: () => props.version },
  { error: (m) => emit('error', m), changed: () => emit('changed') },
);
const tone = computed(() => statusTone(props.category, props.color));
</script>

<template>
  <UiPopover v-if="!disabled" :width="200" @open="load">
    <template #trigger="{ open }">
      <UiStatusButton
        v-if="variant === 'button'"
        :tone="tone"
        :open="open"
        :disabled="move.isPending.value"
        >{{ name }}</UiStatusButton
      >
      <button
        v-else
        type="button"
        class="inline-flex cursor-pointer items-center rounded-md hover:brightness-110"
        :aria-expanded="open"
        :disabled="move.isPending.value"
      >
        <span class="lozenge gap-0.5" :style="softTone(tone)"
          >{{ name }} <ChevronDown :size="12" :stroke-width="3"
        /></span>
      </button>
    </template>
    <template #default="{ close }">
      <div v-if="transitions.isPending.value" class="px-3 py-2 text-subtlest">Loading…</div>
      <div v-else-if="!transitions.data.value?.length" class="px-3 py-2 text-subtlest">
        No transitions
      </div>
      <UiMenuItem
        v-for="t in transitions.data.value"
        :key="t.id"
        class="justify-between"
        @click="
          close();
          take(t);
        "
      >
        <span class="truncate">{{ t.name }}</span>
        <StatusPill
          v-if="t.name !== t.to_status.name"
          :name="t.to_status.name"
          :category="t.to_status.category"
          :color="t.to_status.color"
        />
      </UiMenuItem>
    </template>
  </UiPopover>
  <StatusPill v-else :name="name" :category="category" :color="color" />
  <TransitionComment v-if="asking" :transition="asking" @submit="answer" @close="asking = null" />
</template>
