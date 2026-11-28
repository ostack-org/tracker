<script setup lang="ts">
// An agent run's status as a small rounded pill with a dot, tinted by how much
// it asks of people: working pulses, waiting stands out, failure reads as danger.
import { computed } from 'vue';
import { describeStatus, type AgentRun } from '@/domain/agents/run';

const props = withDefaults(defineProps<{ run: AgentRun; short?: boolean; small?: boolean }>(), {
  short: false,
  small: false,
});
const status = computed(() => describeStatus(props.run));
</script>

<template>
  <span class="agent-pill" :class="small && 'agent-pill-sm'" :data-look="status.look"
    ><span class="agent-dot" />{{ short ? status.short : status.label }}</span
  >
</template>

<style scoped>
@reference '../../shared/ui/styles/index.css';

.agent-pill {
  @apply inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold leading-4;
  background: var(--pill-bg);
  color: var(--pill-text);
}
.agent-pill-sm {
  @apply gap-1 px-1.5 text-[11px];
}
.agent-dot {
  @apply size-1.5 shrink-0 rounded-full bg-current;
}
[data-look='live'] {
  --pill-bg: var(--prog-bg);
  --pill-text: var(--prog-text);
}
[data-look='live'] .agent-dot {
  animation: agent-pulse 1.6s ease-in-out infinite;
}
[data-look='attention'] {
  --pill-bg: var(--prog-bold);
  --pill-text: var(--prog-bold-text);
}
[data-look='good'] {
  --pill-bg: var(--done-bg);
  --pill-text: var(--done-text);
}
[data-look='bad'] {
  --pill-bg: var(--danger-bg);
  --pill-text: var(--danger);
}
[data-look='quiet'] {
  --pill-bg: var(--todo-bg);
  --pill-text: var(--todo-text);
}
@keyframes agent-pulse {
  50% {
    opacity: 0.25;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-look='live'] .agent-dot {
    animation: none;
  }
}
</style>
