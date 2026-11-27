<script setup lang="ts">
// The project's work items on a timeline, and adding one by key.
import { Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton } from '@/shared/ui';
import { useAddWorkItem } from '@/application/projects/useAddWorkItem';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import type { Project } from '@/domain/projects/types';
import Timeline from '../timeline/Timeline.vue';

const props = defineProps<{
  org: string;
  project: Project;
  editor: PlanEditor;
  canWrite: boolean;
}>();
const { key, add } = useAddWorkItem(props.editor);
const openIds = computed(() => [props.project.id]);
</script>

<template>
  <form v-if="canWrite" class="mb-3 flex flex-wrap gap-2" @submit.prevent="add">
    <input
      v-model="key"
      class="input h-8! w-56 uppercase"
      placeholder="Add work item by key, e.g. PAY-12"
      aria-label="Work item key"
    />
    <UiButton type="submit" size="sm" class="h-8!" :disabled="!key.trim()"
      ><Plus :size="14" /> Add</UiButton
    >
    <span class="self-center text-xs text-subtlest"
      >Child work items come along. You can also set the project from any work item.</span
    >
  </form>
  <Timeline
    :org="org"
    :projects="[project]"
    :open="openIds"
    :editable="canWrite"
    class="min-h-[420px] flex-1"
  />
</template>
