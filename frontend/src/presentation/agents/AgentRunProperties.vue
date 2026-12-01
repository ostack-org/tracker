<script setup lang="ts">
// An issue's agent and its status, as rows of the issue's details. Only the
// agent reports its status; people see it.
import { computed } from 'vue';
import { useAgentRun } from '@/application/agents/useAgentRun';
import { agentKind } from '@/shared/domain/agents';
import { ago, dateTime } from '@/shared/lib/format';
import { UiAgentMark, UiProperty } from '@/shared/ui';
import AgentStatusPill from './AgentStatusPill.vue';

const props = defineProps<{ org: string; issueKey: string }>();
const { run } = useAgentRun(
  () => props.org,
  () => props.issueKey,
);
const name = computed(() => (run.value ? agentKind(run.value.agent).name : ''));
const seen = computed(() => run.value?.finished_at ?? run.value?.seen_at ?? '');
</script>

<template>
  <template v-if="run">
    <UiProperty label="Agent">
      <div class="flex min-w-0 items-center gap-2 py-1">
        <UiAgentMark :agent="run.agent" :size="18" />
        <span class="truncate">{{ name }}</span>
      </div>
    </UiProperty>
    <UiProperty label="Agent status">
      <div class="min-w-0 py-1">
        <div class="flex items-center gap-2">
          <AgentStatusPill :run="run" />
          <span class="text-xs text-subtlest" :title="dateTime(seen)">{{ ago(seen) }}</span>
        </div>
        <p v-if="run.note" class="mt-1.5 break-words text-compact leading-5 text-subtle">
          {{ run.note }}
        </p>
      </div>
    </UiProperty>
  </template>
</template>
