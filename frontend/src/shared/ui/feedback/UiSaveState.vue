<script setup lang="ts">
// Where an autosave stands. The error slot says what to do about a failure.
import { Check } from 'lucide-vue-next';
import type { SaveState } from './saveState';

defineProps<{ state: SaveState }>();
</script>

<template>
  <span
    class="flex items-center gap-1"
    :class="state === 'error' && 'text-danger'"
    aria-live="polite"
  >
    <template v-if="state === 'saving'">Saving…</template>
    <template v-else-if="state === 'saved'"
      ><Check :size="12" :stroke-width="2.5" /> Saved</template
    >
    <slot v-else-if="state === 'error'" name="error">Couldn’t save.</slot>
  </span>
</template>
