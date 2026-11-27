<script setup lang="ts">
// Every project in the organization, as a list or on a timeline.
import { ChevronDown, GanttChart, List, Plus } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useOrgRole } from '@/application/identity';
import { UiButton, UiMenuItem, UiPopover, UiSearchInput, UiSegmented } from '@/shared/ui';
import { useProjects } from '@/application/projects/queries';
import {
  inFilter,
  projectFilterLabels as labels,
  searchProjects,
  type ProjectFilter,
} from '@/domain/projects/plan';
import PlanFormDialog from '../PlanFormDialog.vue';
import Timeline from '../timeline/Timeline.vue';
import ProjectTable from './ProjectTable.vue';

const props = defineProps<{ org: string }>();
const route = useRoute(),
  router = useRouter();
const projects = useProjects(() => props.org);
const view = computed({
  get: () => (route.query.view === 'timeline' ? 'timeline' : 'list'),
  set: (v) => {
    router.replace({ query: { ...route.query, view: v === 'list' ? undefined : v } });
  },
});
const views = [
  { key: 'list' as const, icon: List, label: 'List' },
  { key: 'timeline' as const, icon: GanttChart, label: 'Timeline' },
];
const filter = ref<ProjectFilter>('active');
const query = ref('');
const creating = ref(false);
const { canWrite } = useOrgRole(() => props.org);
const rows = computed(() => searchProjects(projects.data.value ?? [], filter.value, query.value));
const count = (f: ProjectFilter) =>
  (projects.data.value ?? []).filter((p) => inFilter(p, f)).length;
</script>

<template>
  <div class="flex h-full flex-col px-6 py-6 max-sm:px-4">
    <div class="mb-5 flex items-center gap-3">
      <h1 class="text-2xl font-medium text-text">Projects</h1>
      <UiButton v-if="canWrite" variant="primary" class="ml-auto" @click="creating = true"
        ><Plus :size="16" /> New project</UiButton
      >
    </div>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <UiSearchInput v-model="query" label="Search projects" class="w-56" />
      <UiPopover :width="200">
        <template #trigger
          ><UiButton :class="filter !== 'all' && 'bg-selected! text-selected-text!'"
            >Status: {{ labels[filter] }} <ChevronDown :size="16" /></UiButton
        ></template>
        <template #default="{ close }">
          <UiMenuItem
            v-for="f in ['active', 'completed', 'all'] as const"
            :key="f"
            :selected="filter === f"
            @click="
              close();
              filter = f;
            "
          >
            <span class="flex-1">{{ labels[f] }}</span><span class="text-xs text-subtlest">{{
              count(f)
            }}</span>
          </UiMenuItem>
        </template>
      </UiPopover>
      <UiSegmented v-model="view" :options="views" label="View" class="ml-auto" />
    </div>
    <p v-if="projects.isError.value" class="text-danger">{{ projects.error.value?.message }}</p>
    <ProjectTable
      v-if="view === 'list'"
      :org="org"
      :projects="rows"
      :empty="
        projects.data.value?.length
          ? 'No projects match.'
          : 'No projects yet. Projects gather work from any space toward one goal.'
      "
    />
    <Timeline
      v-else
      :org="org"
      :projects="rows"
      :editable="canWrite"
      class="min-h-[420px] flex-1"
    />
    <PlanFormDialog v-if="creating" :org="org" kind="project" @close="creating = false" />
  </div>
</template>
