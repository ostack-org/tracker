<script setup lang="ts">
import type { FieldValue } from '@/domain/issues/types';
import type { FieldEditorProps } from './editorProps';

defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
</script>

<template>
  <label class="flex h-8 items-center gap-2" :class="editable && 'cursor-pointer'">
    <input
      type="checkbox"
      class="size-4 accent-[var(--brand)]"
      :checked="value === true"
      :disabled="!editable"
      :aria-label="field.name"
      @change="emit('save', ($event.target as HTMLInputElement).checked)"
    />
    <span class="text-sm text-subtle">{{ value === true ? 'Yes' : 'No' }}</span>
  </label>
</template>
