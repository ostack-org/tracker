<script setup lang="ts">
// A coding agent's mark, in place of a person's avatar: Claude's logo
// (public/claude-color.svg) for Claude Code, a bot for the others.
import { computed } from 'vue';
import { Bot } from 'lucide-vue-next';
import { agentKind } from '@/shared/domain/agents';

const props = withDefaults(defineProps<{ agent: string; size?: number }>(), { size: 20 });
const kind = computed(() => agentKind(props.agent));
</script>

<template>
  <img
    v-if="agent === 'claude_code'"
    src="/claude-color.svg"
    :alt="kind.name"
    :title="kind.name"
    :width="size"
    :height="size"
    class="shrink-0 select-none"
    draggable="false"
  />
  <Bot
    v-else
    :size="size"
    :stroke-width="2"
    color="var(--agent)"
    class="shrink-0"
    role="img"
    :aria-label="kind.name"
  />
</template>
