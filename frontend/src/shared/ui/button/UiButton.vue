<script setup lang="ts">
// Every button that looks like a button. Renders a link when given `to`.
// The default type is "button": forms opt in with type="submit".
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

const props = withDefaults(
  defineProps<{
    variant?: 'neutral' | 'primary' | 'subtle' | 'danger';
    /** lg: the one call to action on a welcome page. */
    size?: 'md' | 'sm' | 'lg';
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
  props.size === 'lg' && 'btn-lg',
  props.icon && 'btn-icon',
  props.compact && 'btn-compact',
  props.selected && 'btn-selected',
]);

// Where the pointer is, for the primary button's hover light. Set straight on
// the element so moving the pointer never re-renders. The light layer overhangs
// the button by 40% on each side, so positions are given in its box.
function track(e: PointerEvent) {
  if (props.variant !== 'primary') return;
  const el = e.currentTarget as HTMLElement;
  const r = el.getBoundingClientRect();
  const inLayer = (offset: number, size: number) => ((offset / size + 0.4) / 1.8) * 100;
  el.style.setProperty('--x', `${inLayer(e.clientX - r.left, r.width).toFixed(1)}%`);
  el.style.setProperty('--y', `${inLayer(e.clientY - r.top, r.height).toFixed(1)}%`);
}
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="classes" @pointermove="track"><slot /></RouterLink>
  <button v-else :type="type" :class="classes" @pointermove="track"><slot /></button>
</template>
