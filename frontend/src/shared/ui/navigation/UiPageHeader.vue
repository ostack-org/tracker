<script setup lang="ts">
// The top of a page: the way back up when there is one, the title (or the
// default slot, for an icon and an editable name) and the page's actions. The
// description slot says what the page is for. The page sets the space below.
import type { RouteLocationRaw } from 'vue-router';

defineProps<{ title?: string; parent?: { label: string; to: RouteLocationRaw } }>();
</script>

<template>
  <header>
    <nav
      v-if="parent"
      class="mb-1 flex items-center gap-2 text-sm text-subtle"
      aria-label="Breadcrumb"
    >
      <RouterLink :to="parent.to" class="hover:underline">{{ parent.label }}</RouterLink><span
        >/</span
      >
    </nav>
    <div class="flex min-h-8 items-center gap-2">
      <slot
        ><h1 class="page-title">{{ title }}</h1></slot
      >
      <div v-if="$slots.actions" class="ml-auto flex items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
    <p v-if="$slots.description" class="mt-1 max-w-2xl text-sm text-subtle">
      <slot name="description" />
    </p>
  </header>
</template>
