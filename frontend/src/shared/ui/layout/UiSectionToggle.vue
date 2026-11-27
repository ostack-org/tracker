<script setup lang="ts">
// A section heading that folds its section.
import { ChevronDown, ChevronRight } from 'lucide-vue-next';

defineProps<{ open: boolean }>();
</script>

<template>
  <button
    type="button"
    class="flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover"
    :aria-expanded="open"
  >
    <component :is="open ? ChevronDown : ChevronRight" :size="16" class="text-subtle" /> <slot />
  </button>
</template>
