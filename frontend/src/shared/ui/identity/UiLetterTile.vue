<script setup lang="ts">
// A coloured tile with a name's first letter; the seed fixes the colour.
import { computed } from 'vue';
import { pickColor, tokenColors } from '@/shared/lib/colors';

const props = withDefaults(defineProps<{ seed: string; name: string; size?: number }>(), {
  size: 24,
});
const palette = tokenColors('blue', 'purple', 'orange', 'green', 'pink', 'cyan', 'teal', 'red');
const background = computed(() => pickColor(props.seed, palette, 3));
</script>

<template>
  <span
    class="inline-flex shrink-0 select-none items-center justify-center rounded-lg font-bold text-[var(--on-accent)]"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      background,
      fontSize: `${Math.round(size * 0.5)}px`,
    }"
    :title="name"
  >
    {{ name[0]?.toUpperCase() }}
  </span>
</template>
