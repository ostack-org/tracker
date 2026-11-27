<script setup lang="ts">
// A project or initiative mark: its icon in its colour on a soft tile.
import { computed } from 'vue'
import { icons } from '@/lib/plan'
const props = withDefaults(defineProps<{ icon: string; color: string; size?: number }>(), { size: 20 })
const glyph = computed(() => icons[props.icon as keyof typeof icons] ?? icons.box)
</script>

<template>
  <span class="inline-flex shrink-0 items-center justify-center rounded-md"
    :style="{ width: `${size}px`, height: `${size}px`, background: `color-mix(in srgb, ${color} 16%, transparent)`, color }">
    <component :is="glyph" :size="Math.round(size * 0.62)" :stroke-width="2.2" />
  </span>
</template>
