<script setup lang="ts">
import { UserPicker } from '@/presentation/identity';
import { UiAvatar, UiProperty } from '@/shared/ui';
import { useProperty } from './useProperty';

const { work, issue, canEdit, update } = useProperty();
</script>

<template>
  <UiProperty label="Assignee" value-class="flex flex-wrap items-center gap-x-3">
    <UserPicker
      :org="work.org()"
      :current="issue.assignee"
      :disabled="!canEdit"
      @pick="(id) => update({ assignee_id: id })"
    >
      <button
        type="button"
        class="-ml-1 flex items-center gap-2 whitespace-nowrap rounded-md pl-1 pr-2 py-1 text-left hover:bg-hover"
      >
        <UiAvatar :person="issue.assignee" :size="24" /><span
          :class="!issue.assignee && 'text-subtle'"
          >{{ issue.assignee?.display_name ?? 'Unassigned' }}</span
        >
      </button>
    </UserPicker>
    <button
      v-if="canEdit && issue.assignee?.id !== work.session.me?.user.id"
      type="button"
      class="link text-sm"
      @click="update({ assignee_id: work.session.me?.user.id })"
    >
      Assign to me
    </button>
  </UiProperty>
</template>
