<script setup lang="ts">
import { UserPicker } from '@/presentation/identity';
import { UiAvatar, UiProperty } from '@/shared/ui';
import { useProperty } from './useProperty';

const { work, issue, canEdit, update } = useProperty();
</script>

<template>
  <UiProperty label="Reporter">
    <UserPicker
      :org="work.org()"
      :current="issue.reporter"
      :disabled="!canEdit"
      :allow-none="false"
      @pick="(id) => id && update({ reporter_id: id })"
    >
      <button
        type="button"
        class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md pl-1 pr-2 py-1 text-left hover:bg-hover"
      >
        <UiAvatar :person="issue.reporter" :size="24" />{{ issue.reporter?.display_name ?? 'None' }}
      </button>
    </UserPicker>
  </UiProperty>
</template>
