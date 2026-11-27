<script setup lang="ts" generic="K extends string">
// Pill tabs under a page header, switching what the page shows.
import type { Tab } from './tabs';

defineProps<{ tabs: Tab<K>[] }>();
const model = defineModel<K>({ required: true });
</script>

<template>
  <div
    class="-mx-1 flex items-center gap-1 overflow-x-auto border-b border-border pb-2"
    role="tablist"
  >
    <button
      v-for="t in tabs"
      :key="t.key"
      type="button"
      role="tab"
      :aria-selected="model === t.key"
      class="pill-tab"
      :class="model === t.key ? 'pill-active' : 'pill-idle'"
      @click="model = t.key"
    >
      <component :is="t.icon" v-if="t.icon" :size="16" /> {{ t.label
      }}<span v-if="t.count !== undefined" class="text-xs text-subtlest">{{ t.count }}</span>
    </button>
  </div>
</template>
