<script setup lang="ts">
// A native select with an icon for the chosen value (the `icon` slot).
import { ChevronDown } from 'lucide-vue-next';

defineOptions({ inheritAttrs: false });
const model = defineModel<string>({ required: true });
</script>

<template>
  <div class="relative">
    <slot name="icon" class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" />
    <select v-model="model" class="input appearance-none pl-8" v-bind="$attrs">
      <slot />
    </select>
    <ChevronDown
      :size="16"
      class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle"
    />
  </div>
</template>
