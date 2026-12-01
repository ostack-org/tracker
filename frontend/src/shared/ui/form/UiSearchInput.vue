<script setup lang="ts">
// A text box with a magnifier. Classes set its width; other attributes go to the input.
import { Search } from 'lucide-vue-next';

defineOptions({ inheritAttrs: false });
withDefaults(defineProps<{ label: string; placeholder?: string; size?: 'md' | 'sm' }>(), {
  size: 'md',
});
const model = defineModel<string>({ required: true });
</script>

<template>
  <div class="relative" :class="$attrs.class">
    <Search
      :size="size === 'sm' ? 14 : 16"
      class="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2"
      :class="size === 'sm' ? 'text-subtlest' : 'text-subtle'"
    />
    <input
      v-model="model"
      class="input"
      :class="size === 'sm' ? 'input-sm pl-7 text-compact' : 'pl-8'"
      :placeholder="placeholder ?? label"
      :aria-label="label"
    />
  </div>
</template>
