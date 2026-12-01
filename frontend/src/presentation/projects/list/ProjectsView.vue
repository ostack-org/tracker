<script setup lang="ts">
// Every project in the organization, as a list or on a timeline.
import { ChevronDown, Flag, GanttChart, Layers, List, Plus, TrendingUp } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useOrgRole } from '@/application/identity';
import {
  UiButton,
  UiMenuItem,
  UiPopover,
  UiSearchInput,
  UiSegmented,
  UiWelcome,
  UiPageHeader,
} from '@/shared/ui';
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
// No projects at all, as opposed to none matching the filters.
const empty = computed(() => projects.data.value?.length === 0);
const welcome = [
  { icon: Layers, text: 'Work items from any space, gathered toward one goal' },
  { icon: Flag, text: 'A lead, a target date and milestones along the way' },
  { icon: TrendingUp, text: 'Progress from its work items, on a list or a timeline' },
];
const count = (f: ProjectFilter) =>
  (projects.data.value ?? []).filter((p) => inFilter(p, f)).length;
</script>

<template>
  <UiWelcome
    v-if="empty"
    eyebrow="Projects"
    title="Ship work that spans teams."
    description="A project brings together the work behind one outcome, wherever it lives, so everyone can see how close it is and what is left."
    :points="welcome"
  >
    <UiButton v-if="canWrite" variant="primary" size="lg" @click="creating = true"
      ><Plus :size="18" /> Create your first project</UiButton
    >
    <p v-else class="text-sm text-subtlest">Members can create projects.</p>
  </UiWelcome>
  <div v-else class="page flex h-full flex-col">
    <UiPageHeader title="Projects" class="mb-5">
      <template #actions>
        <UiButton v-if="canWrite" variant="primary" @click="creating = true"
          ><Plus :size="16" /> New project</UiButton
        >
      </template>
    </UiPageHeader>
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
    <p v-if="projects.isError.value" class="error-text" role="alert">
      {{ projects.error.value?.message }}
    </p>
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
  </div>
  <PlanFormDialog v-if="creating" :org="org" kind="project" @close="creating = false" />
</template>
