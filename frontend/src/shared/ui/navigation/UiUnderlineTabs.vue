<script setup lang="ts" generic="K extends string">
// Underlined tabs inside dialogs.
import type { Tab } from './tabs';

defineProps<{ tabs: Tab<K>[] }>();
const model = defineModel<K>({ required: true });
</script>

<template>
  <div class="flex gap-1 border-b border-border" role="tablist">
    <button
      v-for="t in tabs"
      :key="t.key"
      type="button"
      role="tab"
      class="tab"
      :aria-selected="model === t.key"
      @click="model = t.key"
    >
      {{ t.label }}
    </button>
  </div>
</template>
