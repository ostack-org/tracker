<script setup lang="ts">
// Text, URL, number and date: saved as you leave the input.
import { computed, ref, watch } from 'vue';
import type { FieldValue } from '@/domain/issues/types';
import type { FieldEditorProps } from './editorProps';

const props = defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
const inputType = computed(() =>
  ['number', 'date', 'url'].includes(props.field.type) ? props.field.type : 'text',
);
const draft = ref('');
const reset = () =>
  (draft.value = props.value == null || typeof props.value === 'object' ? '' : String(props.value));
watch(() => props.value, reset, { immediate: true });
function commit() {
  const t = String(draft.value ?? '').trim(); // v-model makes number inputs numbers
  const current = props.value == null ? '' : String(props.value);
  if (t === current) return;
  emit('save', t === '' ? null : props.field.type === 'number' ? Number(t) : t);
}
const blur = (e: Event) => (e.target as HTMLInputElement).blur();
</script>

<template>
  <a
    v-if="field.type === 'url' && !editable && value"
    :href="String(value)"
    target="_blank"
    rel="noopener noreferrer"
    class="link block truncate py-1.5"
    >{{ value }}</a
  >
  <input
    v-else
    v-model="draft"
    :type="inputType"
    :step="field.type === 'number' ? 'any' : undefined"
    :class="variant === 'inline' ? 'field-inline' : 'input'"
    :readonly="!editable"
    :placeholder="editable ? (variant === 'inline' ? 'None' : '') : 'None'"
    :aria-label="field.name"
    @blur="commit"
    @change="field.type === 'date' && commit()"
    @keydown.enter.prevent="blur"
    @keydown.esc="
      reset();
      blur($event);
    "
  />
</template>
