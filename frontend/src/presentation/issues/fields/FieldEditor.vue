<script setup lang="ts">
// Edits one custom field value with the editor for its type. A new field type
// needs an editor here and nothing else.
import { computed, type Component } from 'vue';
import { isScale } from '@/domain/issues/fields';
import type { Field, FieldType, FieldValue } from '@/domain/issues/types';
import CheckboxFieldEditor from './CheckboxFieldEditor.vue';
import InputFieldEditor from './InputFieldEditor.vue';
import MultiSelectFieldEditor from './MultiSelectFieldEditor.vue';
import ScaleFieldEditor from './ScaleFieldEditor.vue';
import SelectFieldEditor from './SelectFieldEditor.vue';
import UserFieldEditor from './UserFieldEditor.vue';

const props = withDefaults(
  defineProps<{
    field: Field;
    value: FieldValue | undefined;
    org: string;
    editable?: boolean;
    variant?: 'inline' | 'form';
  }>(),
  { editable: true, variant: 'inline' },
);
const emit = defineEmits<{ save: [value: FieldValue] }>();

const editors: Record<FieldType, Component> = {
  text: InputFieldEditor,
  url: InputFieldEditor,
  number: InputFieldEditor,
  date: InputFieldEditor,
  checkbox: CheckboxFieldEditor,
  select: SelectFieldEditor,
  multi_select: MultiSelectFieldEditor,
  user: UserFieldEditor,
};
const editor = computed(() =>
  isScale(props.field) ? ScaleFieldEditor : editors[props.field.type],
);
</script>

<template>
  <component :is="editor" v-bind="props" @save="(v: FieldValue) => emit('save', v)" />
</template>
