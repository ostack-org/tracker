<script setup lang="ts">
// The top of a page: the way back up, then the icon and title (default slot).
import type { RouteLocationRaw } from 'vue-router';

defineProps<{ parent: { label: string; to: RouteLocationRaw } }>();
</script>

<template>
  <nav class="mb-1 flex items-center gap-2 text-sm text-subtle" aria-label="Breadcrumb">
    <RouterLink :to="parent.to" class="hover:underline">{{ parent.label }}</RouterLink><span
      >/</span
    >
  </nav>
  <div class="flex items-center gap-2"><slot /></div>
</template>
