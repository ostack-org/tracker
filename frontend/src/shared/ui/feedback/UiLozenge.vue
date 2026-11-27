<script setup lang="ts">
// A small rounded label, tinted by status tone.
import { computed } from 'vue';
import { softTone, type Tone } from './tones';

const props = defineProps<{ tone?: Tone | 'danger'; dot?: boolean }>();
const style = computed(() =>
  !props.tone
    ? undefined
    : props.tone === 'danger'
      ? { background: 'var(--danger-bg)', color: 'var(--danger)' }
      : softTone(props.tone),
);
</script>

<template>
  <span class="lozenge" :style="style"
    ><span v-if="dot" class="size-1.5 shrink-0 rounded-full bg-current" /><slot
  /></span>
</template>
