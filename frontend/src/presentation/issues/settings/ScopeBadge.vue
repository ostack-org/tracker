<script setup lang="ts">
// In a space: whether a row is the space's own or comes from the template.
import { useSettings } from './context';

defineProps<{ own: boolean }>();
const { space } = useSettings();
</script>

<template>
  <span
    v-if="space()"
    class="lozenge"
    :class="own ? 'bg-selected text-text' : 'bg-neutral text-subtle'"
    >{{ own ? space() : 'Template' }}</span
  >
</template>
