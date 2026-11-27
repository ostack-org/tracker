<script setup lang="ts">
// A row in a menu. `selected` highlights it; `check` also marks it with a tick.
import { Check } from 'lucide-vue-next';
import { RouterLink, type RouteLocationRaw } from 'vue-router';

withDefaults(
  defineProps<{ selected?: boolean; check?: boolean; danger?: boolean; to?: RouteLocationRaw }>(),
  { selected: undefined },
);
</script>

<template>
  <component
    :is="to ? RouterLink : 'button'"
    v-bind="to ? { to } : { type: 'button' }"
    class="menu-item"
    :class="danger && 'text-danger'"
    :aria-selected="selected"
  >
    <slot /><Check v-if="check && selected" :size="16" />
  </component>
</template>
