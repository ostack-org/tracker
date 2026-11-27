<script setup lang="ts">
import { computed } from 'vue';
import { colorFor } from '@/shared/lib/colors';
// The parent (usually an epic) as a small tinted tag.
const props = defineProps<{ parent: { key: string; title: string } }>();
const color = computed(() => colorFor(props.parent.key));
</script>

<template>
  <span
    class="inline-flex h-5 max-w-full items-center gap-1.5 rounded-full px-2 text-xs font-medium"
    :style="{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }"
    :title="`${parent.key} ${parent.title}`"
  >
    <span class="size-1.5 shrink-0 rounded-full" :style="{ background: color }" />
    <span class="truncate">{{ parent.title }}</span>
  </span>
</template>
