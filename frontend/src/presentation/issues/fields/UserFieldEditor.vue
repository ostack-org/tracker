<script setup lang="ts">
import { computed } from 'vue';
import { useMembers } from '@/application/identity';
import { UserPicker } from '@/presentation/identity';
import { UiAvatar } from '@/shared/ui';
import type { FieldValue } from '@/domain/issues/types';
import { triggerClass, type FieldEditorProps } from './editorProps';

const props = defineProps<FieldEditorProps>();
const emit = defineEmits<{ save: [value: FieldValue] }>();
const members = useMembers(() => props.org);
const person = computed(() => {
  const m = members.data.value?.find((x) => x.id === props.value);
  return m ? { id: m.id, display_name: m.display_name } : null;
});
</script>

<template>
  <UserPicker :org="org" :current="person" :disabled="!editable" @pick="(id) => emit('save', id)">
    <button type="button" :class="triggerClass(variant)">
      <UiAvatar :person="person" :size="variant === 'inline' ? 24 : 20" /><span
        :class="!person && 'text-subtle'"
        >{{ person?.display_name ?? 'None' }}</span
      >
    </button>
  </UserPicker>
</template>
