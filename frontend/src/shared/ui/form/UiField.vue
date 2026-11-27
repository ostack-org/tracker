<script setup lang="ts">
// A labelled form control. Use as="div" when the control is not a single input.
withDefaults(
  defineProps<{ label: string; required?: boolean; as?: 'label' | 'div'; help?: string }>(),
  { as: 'label' },
);
</script>

<template>
  <component :is="as" class="block">
    <span class="field-label" :title="help"
      >{{ label }} <span v-if="required" class="text-danger">*</span></span
    >
    <slot />
  </component>
</template>
