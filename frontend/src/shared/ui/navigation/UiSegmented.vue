<script setup lang="ts" generic="K extends string">
// A compact switch between a few views of the same thing.
import type { Tab } from './tabs';

withDefaults(defineProps<{ options: Tab<K>[]; label: string; size?: 'md' | 'sm' }>(), {
  size: 'md',
});
const model = defineModel<K>({ required: true });
</script>

<template>
  <div class="flex rounded-md border border-border p-0.5" role="group" :aria-label="label">
    <button
      v-for="o in options"
      :key="o.key"
      type="button"
      class="rounded px-2 font-medium"
      :class="[
        size === 'sm' ? 'h-6 text-xs' : 'inline-flex h-7 items-center gap-1.5 text-sm',
        model === o.key ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover',
      ]"
      :aria-pressed="model === o.key"
      @click="model = o.key"
    >
      <component :is="o.icon" v-if="o.icon" :size="15" /> {{ o.label }}
    </button>
  </div>
</template>
