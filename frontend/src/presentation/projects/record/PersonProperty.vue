<script setup lang="ts">
// Who leads or owns it.
import { UserPicker } from '@/presentation/identity';
import type { Person } from '@/shared/domain/person';
import { UiAvatar, UiProperty } from '@/shared/ui';

defineProps<{ label: string; org: string; person: Person | null; editable: boolean }>();
const emit = defineEmits<{ pick: [id: string | null] }>();
</script>

<template>
  <UiProperty :label="label">
    <UserPicker :org="org" :current="person" :disabled="!editable" @pick="(id) => emit('pick', id)">
      <button type="button" class="field-button">
        <UiAvatar :person="person" :size="24" /><span
          class="truncate"
          :class="!person && 'text-subtle'"
          >{{ person?.display_name ?? 'Unassigned' }}</span
        >
      </button>
    </UserPicker>
  </UiProperty>
</template>
