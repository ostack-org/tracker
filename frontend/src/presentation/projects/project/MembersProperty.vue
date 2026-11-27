<script setup lang="ts">
import { useMembers } from '@/application/identity';
import { UiAvatar, UiMenuItem, UiPopover, UiProperty } from '@/shared/ui';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import { toggled } from '@/domain/projects/plan';
import type { Project } from '@/domain/projects/types';

const props = defineProps<{
  org: string;
  project: Project;
  editor: PlanEditor;
  editable: boolean;
}>();
const members = useMembers(() => props.org);
const isMember = (id: string) => !!props.project.members?.some((m) => m.id === id);
const toggle = (id: string) =>
  props.editor.save({ member_ids: toggled(props.project.members?.map((m) => m.id) ?? [], id) });
</script>

<template>
  <UiProperty label="Members">
    <UiPopover v-if="editable" :width="240">
      <template #trigger
        ><button type="button" class="field-button" aria-label="Members">
          <span v-if="project.members?.length" class="flex -space-x-1.5"
            ><UiAvatar
              v-for="m in project.members.slice(0, 8)"
              :key="m.id"
              :person="m"
              :size="24"
              class="ring-2 ring-[var(--surface)]"
          /></span>
          <span v-else class="text-subtle">None</span>
        </button></template
      >
      <UiMenuItem
        v-for="m in members.data.value"
        :key="m.id"
        :selected="isMember(m.id)"
        check
        @click="toggle(m.id)"
      >
        <UiAvatar :person="m" :size="20" /><span class="flex-1 truncate">{{ m.display_name }}</span>
      </UiMenuItem>
    </UiPopover>
    <div v-else class="flex -space-x-1.5 py-1.5">
      <UiAvatar v-for="m in project.members" :key="m.id" :person="m" :size="24" />
    </div>
  </UiProperty>
</template>
