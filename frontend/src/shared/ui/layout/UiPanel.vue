<script setup lang="ts">
// A bordered, foldable box in a side column.
import { ChevronDown, ChevronRight } from 'lucide-vue-next';

defineProps<{ title: string }>();
const open = defineModel<boolean>('open', { default: true });
</script>

<template>
  <section class="mb-4 rounded-md border border-border">
    <button
      type="button"
      class="flex h-11 w-full items-center justify-between rounded-md px-4 text-sm font-semibold text-text hover:bg-hover"
      :aria-expanded="open"
      @click="open = !open"
    >
      {{ title }}
      <component :is="open ? ChevronDown : ChevronRight" :size="16" class="text-subtle" />
    </button>
    <div v-if="open" class="border-t border-border"><slot /></div>
  </section>
</template>
