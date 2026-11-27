<script setup lang="ts">
// A block of code or a command, with a button that copies it.
import { Check, Copy } from 'lucide-vue-next';
import { useCopyText } from '@/shared/composables/useClipboard';
import UiButton from '../button/UiButton.vue';

const props = defineProps<{ code: string; label?: string }>();
const { copied, copy } = useCopyText();
</script>

<template>
  <div class="relative rounded-lg border border-border bg-sunken">
    <div v-if="label" class="border-b border-border px-3 py-1.5 text-xs text-subtlest">
      {{ label }}
    </div>
    <pre
      class="overflow-x-auto px-3 py-2.5 pr-12 font-mono text-xs leading-5 text-text"
    ><code>{{ code }}</code></pre>
    <UiButton
      variant="subtle"
      icon
      compact
      class="absolute right-1.5 bottom-1.5"
      :aria-label="copied ? 'Copied' : 'Copy'"
      :title="copied ? 'Copied' : 'Copy'"
      @click="copy(props.code)"
    >
      <Check v-if="copied" :size="15" class="text-done-text" />
      <Copy v-else :size="15" />
    </UiButton>
  </div>
</template>
