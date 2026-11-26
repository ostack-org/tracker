<script setup lang="ts">
import { computed } from 'vue'
// Priority as three rising bars: how many are lit shows the level.
// Highest swaps the bars for a solid "!" badge so it stands out. Each level has
// its own colour: red, orange, yellow, blue, grey.
const props = withDefaults(defineProps<{ priority: string | null | undefined; size?: number }>(), { size: 16 })
const lit: Record<string, number> = { high: 3, major: 3, medium: 2, normal: 2, low: 1, minor: 1, lowest: 0, trivial: 0 }
const p = computed(() => (props.priority ?? '').toLowerCase())
const urgent = computed(() => ['highest', 'critical', 'blocker', 'urgent'].includes(p.value))
const level = computed(() => lit[p.value] ?? 0)
const tones = ['slate', 'blue', 'yellow', 'orange']
const color = computed(() => `var(--c-${tones[level.value]})`)
const bars = [{ x: 2, y: 9, h: 5 }, { x: 6.5, y: 5.5, h: 8.5 }, { x: 11, y: 2, h: 12 }]
</script>

<template>
  <svg v-if="priority" :width="size" :height="size" viewBox="0 0 16 16" fill="none" class="shrink-0" role="img" :aria-label="`${priority} priority`">
    <title>{{ priority }}</title>
    <template v-if="urgent">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" style="fill: var(--c-red)" />
      <path d="M8 4.5v4.25" stroke-width="1.8" stroke-linecap="round" style="stroke: var(--on-accent)" />
      <circle cx="8" cy="11.25" r="1.05" style="fill: var(--on-accent)" />
    </template>
    <rect v-for="(b, n) in bars" v-else :key="n" :x="b.x" :y="b.y" width="3" :height="b.h" rx="1"
      :style="n < level ? { fill: color } : { fill: 'var(--subtle)', opacity: 0.25 }" />
  </svg>
</template>
