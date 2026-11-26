<script setup lang="ts">
import { computed } from 'vue'
import type { Category } from '@/api/types'
// A status pill: a dot and the name, toned by category.
const props = defineProps<{ name: string; category?: Category | string }>()
const tone = computed(() => (props.category === 'done' ? 'done' : props.category === 'in_progress' ? 'prog' : 'todo'))
</script>

<template>
  <span class="lozenge" :style="{ background: `var(--${tone}-bg)`, color: `var(--${tone}-text)` }">
    <span class="size-1.5 shrink-0 rounded-full bg-current" />{{ name }}
  </span>
</template>
