<script setup lang="ts">
// A coding agent on a board card: its mark and a one-word status, compact
// enough to sit beside the assignee.
import { computed } from 'vue';
import { describeStatus, type AgentRun } from '@/domain/agents/run';
import { agentKind } from '@/shared/domain/agents';
import { UiAgentMark } from '@/shared/ui';
import AgentStatusPill from './AgentStatusPill.vue';

const props = defineProps<{ run: AgentRun }>();
const title = computed(() => {
  const note = props.run.note ? `: ${props.run.note}` : '';
  return `${agentKind(props.run.agent).name} · ${describeStatus(props.run).label}${note}`;
});
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-1" :title="title" :aria-label="title">
    <UiAgentMark :agent="run.agent" :size="16" />
    <AgentStatusPill :run="run" short small />
  </span>
</template>
