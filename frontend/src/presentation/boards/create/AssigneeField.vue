<script setup lang="ts">
import { ChevronDown } from 'lucide-vue-next';
import { UserPicker } from '@/presentation/identity';
import { UiAvatar } from '@/shared/ui';
import type { CreateWorkItem } from '@/application/boards/useCreateWorkItem';

const props = defineProps<{ org: string; model: CreateWorkItem }>();
const { form, assignee, session } = props.model;
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3">
    <span class="field-label w-full">Assignee</span>
    <UserPicker :org="org" :current="assignee" @pick="(id) => (form.assignee = id)">
      <button type="button" class="input flex items-center gap-2 text-left">
        <UiAvatar :person="assignee" :size="20" /><span class="flex-1 truncate">{{
          assignee?.display_name ?? 'Automatic'
        }}</span
        ><ChevronDown :size="16" class="text-subtle" />
      </button>
    </UserPicker>
    <button
      v-if="form.assignee !== session.me?.user.id"
      type="button"
      class="link text-sm"
      @click="form.assignee = session.me?.user.id ?? null"
    >
      Assign to me
    </button>
  </div>
</template>
