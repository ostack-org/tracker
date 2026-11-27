<script setup lang="ts">
// The initiative's projects: adding them, and the list or timeline of them.
import { GanttChart, List, Plus } from 'lucide-vue-next';
import { computed } from 'vue';
import { UiButton, UiMenuItem, UiPopover, UiSegmented } from '@/shared/ui';
import { useProjects } from '@/application/projects/queries';
import type { PlanEditor } from '@/application/projects/usePlanEditor';
import { toggled } from '@/domain/projects/plan';
import type { Initiative } from '@/domain/projects/types';
import ProjectTable from '../list/ProjectTable.vue';
import PlanIcon from '../marks/PlanIcon.vue';
import Timeline from '../timeline/Timeline.vue';

const props = defineProps<{
  org: string;
  initiative: Initiative;
  editor: PlanEditor;
  canWrite: boolean;
}>();
const view = defineModel<'list' | 'timeline'>('view', { required: true });
const emit = defineEmits<{ create: [] }>();
const all = useProjects(() => props.org);
const linked = computed(() => new Set(props.initiative.projects?.map((p) => p.id) ?? []));
const toggle = (id: string) => props.editor.save({ projects: toggled([...linked.value], id) });
const views = [
  { key: 'list' as const, icon: List, label: 'List' },
  { key: 'timeline' as const, icon: GanttChart, label: 'Timeline' },
];
</script>

<template>
  <div class="mb-3 flex flex-wrap items-center gap-2">
    <UiPopover v-if="canWrite" :width="280">
      <template #trigger
        ><UiButton size="sm"><Plus :size="14" /> Add projects</UiButton></template
      >
      <UiMenuItem
        v-for="p in all.data.value"
        :key="p.id"
        :selected="linked.has(p.id)"
        check
        @click="toggle(p.id)"
      >
        <PlanIcon :icon="p.icon" :color="p.color" :size="18" /><span class="flex-1 truncate">{{
          p.name
        }}</span>
      </UiMenuItem>
      <p v-if="!all.data.value?.length" class="px-3 py-1.5 text-sm text-subtlest">
        No projects yet
      </p>
    </UiPopover>
    <UiButton v-if="canWrite" variant="subtle" size="sm" @click="emit('create')"
      ><Plus :size="14" /> Create project</UiButton
    >
    <UiSegmented v-model="view" :options="views" label="View" class="ml-auto" />
  </div>
  <ProjectTable
    v-if="view === 'list'"
    :org="org"
    :projects="initiative.projects ?? []"
    empty="No projects in this initiative yet."
  />
  <Timeline
    v-else
    :org="org"
    :projects="initiative.projects ?? []"
    :editable="canWrite"
    class="min-h-[380px] flex-1"
  />
</template>
