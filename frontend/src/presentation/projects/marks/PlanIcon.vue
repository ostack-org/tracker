<script setup lang="ts">
// A project or initiative mark: its icon in its colour on a soft tile.
import { computed } from 'vue';
import type { IconName } from '@/domain/projects/plan';
import { planIcons } from './icons';

const props = withDefaults(defineProps<{ icon: string; color: string; size?: number }>(), {
  size: 20,
});
const glyph = computed(() => planIcons[props.icon as IconName] ?? planIcons.box);
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-md"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background: `color-mix(in srgb, ${color} 16%, transparent)`,
      color,
    }"
  >
    <component :is="glyph" :size="Math.round(size * 0.62)" :stroke-width="2.2" />
  </span>
</template>
