<script setup lang="ts">
import { computed } from 'vue';
import { priorityStrength } from '@/domain/issues/priority';
// Priority as three rising bars: how many are lit shows the level. Urgent ones
// swap the bars for a solid "!" badge. Each level has its own colour.
const props = withDefaults(defineProps<{ priority: string | null | undefined; size?: number }>(), {
  size: 16,
});
const strength = computed(() => priorityStrength(props.priority));
const tones = ['slate', 'blue', 'yellow', 'orange'];
const color = computed(() => `var(--c-${tones[strength.value.level]})`);
const bars = [
  { x: 2, y: 9, h: 5 },
  { x: 6.5, y: 5.5, h: 8.5 },
  { x: 11, y: 2, h: 12 },
];
</script>

<template>
  <svg
    v-if="priority"
    :width="size"
    :height="size"
    viewBox="0 0 16 16"
    fill="none"
    class="shrink-0"
    role="img"
    :aria-label="`${priority} priority`"
  >
    <title>{{ priority }}</title>
    <template v-if="strength.urgent">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" style="fill: var(--c-red)" />
      <path
        d="M8 4.5v4.25"
        stroke-width="1.8"
        stroke-linecap="round"
        style="stroke: var(--on-accent)"
      />
      <circle cx="8" cy="11.25" r="1.05" style="fill: var(--on-accent)" />
    </template>
    <rect
      v-for="(b, n) in bars"
      v-else
      :key="n"
      :x="b.x"
      :y="b.y"
      width="3"
      :height="b.h"
      rx="1"
      :style="n < strength.level ? { fill: color } : { fill: 'var(--subtle)', opacity: 0.25 }"
    />
  </svg>
</template>
