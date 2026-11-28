<script setup lang="ts">
// One memory: what it says, where it applies, where it came from and who kept it.
import { Check, FileText, Pencil, Pin, PinOff, Trash2, X } from 'lucide-vue-next';
import { RouterLink } from 'vue-router';
import { UiAgentMark, UiButton, UiLozenge, UiPersonName } from '@/shared/ui';
import { ago, dateTime } from '@/shared/lib/format';
import {
  canBeCore,
  isCandidate,
  sourceDocuments,
  sourceRefs,
  whereLabel,
} from '@/domain/memory/memory';
import type { Memory } from '@/domain/memory/types';

defineProps<{ org: string; memory: Memory }>();
const emit = defineEmits<{
  edit: [];
  forget: [];
  tier: [tier: Memory['tier']];
  approve: [];
}>();
</script>

<template>
  <li class="group flex gap-3 border-b border-border px-1 py-3">
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-2">
        <UiLozenge v-if="memory.tier === 'core'" tone="prog">Core</UiLozenge>
        <span class="font-medium text-text">{{ memory.title }}</span>
      </div>
      <p class="mt-1 whitespace-pre-line text-sm text-subtle">{{ memory.body }}</p>
      <div class="mt-2 flex flex-wrap items-center gap-2 text-xs text-subtlest">
        <UiLozenge>{{ memory.kind }}</UiLozenge>
        <UiLozenge>{{ whereLabel(memory) }}</UiLozenge>
        <RouterLink
          v-for="ref in sourceRefs(memory)"
          :key="ref"
          :to="{ query: { issue: ref } }"
          class="link"
          >{{ ref }}</RouterLink
        >
        <RouterLink
          v-for="doc in sourceDocuments(memory)"
          :key="doc.id"
          :to="`/${org}/spaces/${doc.space}/docs/${doc.id}`"
          class="link inline-flex items-center gap-1"
          ><FileText :size="12" />{{ doc.title || 'Untitled' }}</RouterLink
        >
        <span class="flex items-center gap-1">
          <UiPersonName :person="memory.author" :size="16" empty="Someone" />
          <template v-if="memory.agent">
            <span>with</span><UiAgentMark :agent="memory.agent" :size="16" />
          </template>
        </span>
        <span :title="dateTime(memory.created_at)">{{ ago(memory.created_at) }}</span>
      </div>
    </div>
    <div v-if="isCandidate(memory)" class="flex shrink-0 items-start gap-1">
      <template v-if="memory.can_approve">
        <UiButton size="sm" variant="primary" @click="emit('approve')"
          ><Check :size="14" /> Approve</UiButton
        >
        <UiButton size="sm" @click="emit('forget')"><X :size="14" /> Reject</UiButton>
      </template>
    </div>
    <div
      v-else-if="memory.can_edit"
      class="flex shrink-0 items-start gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
    >
      <UiButton
        v-if="canBeCore(memory)"
        variant="subtle"
        compact
        icon
        :aria-label="memory.tier === 'core' ? 'Stop starting sessions with it' : 'Make core'"
        :title="
          memory.tier === 'core'
            ? 'Stop starting sessions with it'
            : 'Make core: every agent session starts with it'
        "
        @click="emit('tier', memory.tier === 'core' ? 'archival' : 'core')"
      >
        <PinOff v-if="memory.tier === 'core'" :size="16" /><Pin v-else :size="16" />
      </UiButton>
      <UiButton variant="subtle" compact icon aria-label="Edit" @click="emit('edit')"
        ><Pencil :size="16"
      /></UiButton>
      <UiButton variant="subtle" compact icon aria-label="Forget" @click="emit('forget')"
        ><Trash2 :size="16"
      /></UiButton>
    </div>
  </li>
</template>
