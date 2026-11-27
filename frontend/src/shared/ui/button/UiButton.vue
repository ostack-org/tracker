<script setup lang="ts">
// Every button that looks like a button. Renders a link when given `to`.
// The default type is "button": forms opt in with type="submit".
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

const props = withDefaults(
  defineProps<{
    variant?: 'neutral' | 'primary' | 'subtle' | 'danger';
    size?: 'md' | 'sm';
    /** Square, for a lone icon. Give it an aria-label. */
    icon?: boolean;
    /** The 28px square used in dense rows. */
    compact?: boolean;
    selected?: boolean;
    type?: 'button' | 'submit';
    to?: RouteLocationRaw;
  }>(),
  { variant: 'neutral', size: 'md', type: 'button' },
);

const classes = computed(() => [
  'btn',
  props.variant !== 'neutral' && `btn-${props.variant}`,
  props.size === 'sm' && 'btn-sm',
  props.icon && 'btn-icon',
  props.compact && 'btn-compact',
  props.selected && 'btn-selected',
]);
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="classes"><slot /></RouterLink>
  <button v-else :type="type" :class="classes"><slot /></button>
</template>
