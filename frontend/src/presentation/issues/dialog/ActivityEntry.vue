<script setup lang="ts">
import { computed } from 'vue';
import { RichText, UiAgentMark, UiAvatar, UiLozenge } from '@/shared/ui';
import { agentKind } from '@/shared/domain/agents';
import { ago, dateTime } from '@/shared/lib/format';
import { changedFieldName, type Activity } from '@/domain/issues/activity';

const props = defineProps<{ entry: Activity; own: boolean }>();
const emit = defineEmits<{ remove: [id: string] }>();
const who = computed(() =>
  props.entry.kind === 'comment' ? props.entry.c.author : props.entry.h.actor,
);
// Work a person's coding agent did shows as the agent's, on their behalf.
const agent = computed(() => {
  const id = props.entry.kind === 'comment' ? props.entry.c.agent : props.entry.h.agent;
  return id ? agentKind(id) : null;
});
</script>

<template>
  <div class="group mb-5 flex gap-3">
    <span v-if="agent" class="flex size-8 shrink-0 items-center justify-center"
      ><UiAgentMark :agent="agent.id" :size="22"
    /></span>
    <UiAvatar v-else :person="who" :size="32" />
    <div class="min-w-0 flex-1">
      <div class="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm">
        <span v-if="agent" class="font-semibold text-text">{{ agent.name }}</span>
        <span v-else class="font-semibold text-text">{{ who?.display_name ?? 'Automation' }}</span>
        <span v-if="entry.kind === 'history'" class="text-subtle">
          <template v-if="entry.h.changes.length === 1"
            >changed the
            <b class="font-semibold">{{ changedFieldName(entry.h.changes[0]!.field) }}</b></template
          >
          <template v-else>made {{ entry.h.changes.length }} changes</template>
        </span>
        <span class="text-xs text-subtle" :title="dateTime(entry.at)">{{ ago(entry.at) }}</span>
        <UiLozenge v-if="entry.kind === 'comment' && entry.c.visibility" tone="prog">{{
          entry.c.visibility.value
        }}</UiLozenge>
      </div>
      <template v-if="entry.kind === 'comment'">
        <!-- Markdown, as people and agents write it, rendered like the description. -->
        <RichText :model-value="entry.c.body" :editable="false" class="py-0!" />
        <button
          v-if="own"
          type="button"
          class="mt-1 text-xs font-medium text-subtle hover:underline"
          @click="emit('remove', entry.c.id)"
        >
          Delete
        </button>
      </template>
      <div v-else class="space-y-1 text-sm">
        <div v-for="(ch, n) in entry.h.changes" :key="n" class="flex flex-wrap items-center gap-2">
          <span
            v-if="entry.h.changes.length > 1"
            class="w-24 shrink-0 text-xs font-semibold text-subtle"
            >{{ changedFieldName(ch.field) }}</span
          >
          <span class="text-subtle" :class="ch.from && 'line-through'">{{
            ch.from || 'None'
          }}</span>
          <span class="text-subtlest">→</span>
          <span class="text-text">{{ ch.to || 'None' }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
