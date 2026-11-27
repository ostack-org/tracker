<script setup lang="ts">
// The same pill tabs, as links between pages. The default slot follows them.
import type { LinkTab } from './tabs';

defineProps<{ tabs: LinkTab[]; label: string }>();
</script>

<template>
  <nav
    class="-mx-1 flex items-center gap-1 overflow-x-auto border-b border-border pb-2"
    :aria-label="label"
  >
    <RouterLink
      v-for="t in tabs"
      :key="t.to"
      :to="t.to"
      class="pill-tab"
      :class="t.active ? 'pill-active' : 'pill-idle'"
    >
      <component :is="t.icon" :size="16" /> {{ t.label }}
    </RouterLink>
    <slot />
  </nav>
</template>
