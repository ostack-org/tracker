<script setup lang="ts">
// The bold, toned status control at the top of a details column.
import { ChevronDown } from 'lucide-vue-next';
import { boldTone, type Tone } from './tones';

defineProps<{ tone: Tone; open?: boolean }>();
</script>

<template>
  <button
    type="button"
    class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-3 text-sm font-medium transition hover:brightness-110"
    :style="boldTone(tone)"
    :aria-expanded="open"
  >
    <slot /> <ChevronDown :size="16" :class="open && 'rotate-180'" />
  </button>
</template>
