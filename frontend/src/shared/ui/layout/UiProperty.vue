<script setup lang="ts">
import { inject } from 'vue';
import { propertyLayoutKey } from './propertyLayout';

// valueClass replaces the value's layout where it is not a single control.
defineProps<{ label: string; help?: string; valueClass?: string }>();
const layout = inject(propertyLayoutKey, 'grid');
</script>

<template>
  <dt
    :class="
      layout === 'grid'
        ? 'self-start py-2.5 text-sm font-medium text-subtle'
        : 'pt-3 pb-1 text-xs font-medium text-subtlest'
    "
    :title="help"
  >
    {{ label }}
  </dt>
  <!-- In the grid, a popover's wrapper must span the column so long values truncate. -->
  <dd :class="valueClass ?? (layout === 'grid' ? 'min-w-0 [&>span]:flex' : undefined)"><slot /></dd>
</template>
