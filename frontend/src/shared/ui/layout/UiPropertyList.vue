<script setup lang="ts">
// Name and value pairs, as in a details panel. Fill it with UiProperty.
import { provide } from 'vue';
import { propertyLayoutKey, type PropertyLayout } from './propertyLayout';

const props = withDefaults(defineProps<{ layout?: PropertyLayout }>(), { layout: 'grid' });
provide(propertyLayoutKey, props.layout);
</script>

<template>
  <dl
    :class="
      layout === 'grid'
        ? 'grid grid-cols-[112px_minmax(0,1fr)] items-center gap-x-3 px-4 py-2'
        : 'flex flex-col pb-4 text-sm'
    "
  >
    <slot />
  </dl>
</template>
