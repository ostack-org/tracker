<script setup lang="ts">
import { computed } from 'vue'
// A space's avatar: a coloured tile with its key's first letter.
const props = withDefaults(defineProps<{ space: { key: string; name?: string }; size?: number }>(), { size: 24 })
const colors = ['--c-blue', '--c-purple', '--c-orange', '--c-green', '--c-pink', '--c-cyan', '--c-teal', '--c-red'].map((v) => `var(${v})`)
const bg = computed(() => colors[[...props.space.key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 3) % colors.length])
</script>

<template>
  <span class="inline-flex shrink-0 select-none items-center justify-center rounded-lg font-bold text-[var(--on-accent)]"
    :style="{ width: `${size}px`, height: `${size}px`, background: bg, fontSize: `${Math.round(size * 0.5)}px` }" :title="space.name ?? space.key">
    {{ (space.name ?? space.key)[0]?.toUpperCase() }}
  </span>
</template>
