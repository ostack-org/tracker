<script setup lang="ts">
// One project, laid out like a work item: title and sections on the left,
// the status button and a Details panel on the right.
import { LayoutDashboard, ListChecks, MessageSquare } from 'lucide-vue-next';
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useOrgRole } from '@/application/identity';
import { UiDetailLayout, UiTabs, askToConfirm } from '@/shared/ui';
import { useCollapse } from '@/shared/composables/useCollapse';
import { useProject } from '@/application/projects/queries';
import { usePlanEditor } from '@/application/projects/usePlanEditor';
import { percent } from '@/domain/projects/plan';
import PlanHeader from '../record/PlanHeader.vue';
import PlanSidebar from '../record/PlanSidebar.vue';
import UpdatesFeed from '../record/UpdatesFeed.vue';
import ItemsTab from './ItemsTab.vue';
import OverviewTab from './OverviewTab.vue';
import ProjectDetails from './ProjectDetails.vue';

const props = defineProps<{ org: string; id: string }>();
const route = useRoute(),
  router = useRouter();
const project = useProject(
  () => props.org,
  () => props.id,
);
const p = computed(() => project.data.value);
const { canWrite } = useOrgRole(() => props.org);
const editor = usePlanEditor(
  'projects',
  () => props.org,
  () => props.id,
  p,
);
const error = editor.error;

type Tab = 'overview' | 'items' | 'updates';
const tab = computed<Tab>({
  get: () =>
    ['items', 'updates'].includes(route.query.tab as string)
      ? (route.query.tab as Tab)
      : 'overview',
  set: (t) => {
    router.replace({ query: { ...route.query, tab: t === 'overview' ? undefined : t } });
  },
});
const tabs = computed(() => [
  { key: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
  { key: 'items' as const, label: 'Work items', icon: ListChecks, count: p.value?.progress.total },
  { key: 'updates' as const, label: 'Updates', icon: MessageSquare },
]);
const { open } = useCollapse({ description: true, milestones: true, update: true });
const { open: panels } = useCollapse({ details: true, progress: true });

async function remove() {
  const sure = await askToConfirm({
    title: `Delete the project “${p.value!.name}”?`,
    message: 'Its work items stay in their spaces.',
    action: 'Delete',
    danger: true,
  });
  if (!sure) return;
  await editor.remove();
  router.replace(`/${props.org}/projects`);
}
</script>

<template>
  <div v-if="project.isError.value" class="p-10 text-center text-subtle">
    {{ project.error.value?.message }}
  </div>
  <UiDetailLayout v-else-if="p">
    <PlanHeader
      :parent="{ label: 'Projects', to: `/${org}/projects` }"
      :record="p"
      label="Project name"
      :editor="editor"
      :can-write="canWrite"
    />
    <UiTabs v-model="tab" :tabs="tabs" class="mb-5 mt-3" />
    <p v-if="error" class="mb-3 error-text" role="alert">{{ error }}</p>

    <OverviewTab
      v-if="tab === 'overview'"
      v-model:open="open"
      :project="p"
      :editor="editor"
      :can-write="canWrite"
      @view-updates="tab = 'updates'"
    />
    <ItemsTab
      v-else-if="tab === 'items'"
      :org="org"
      :project="p"
      :editor="editor"
      :can-write="canWrite"
    />
    <UpdatesFeed v-else :org="org" kind="projects" :id="p.id" :can-write="canWrite" />

    <template #aside>
      <PlanSidebar
        :open="panels"
        :record="p"
        kind="project"
        :can-write="canWrite"
        @status="(s) => editor.save({ status: s })"
        @update="tab = 'updates'"
        @remove="remove"
      >
        <template #details
          ><ProjectDetails :org="org" :project="p" :editor="editor" :can-write="canWrite"
        /></template>
        <template #progress
          >{{ p.progress.done }} of {{ p.progress.total }} work items done ·
          {{ p.progress.started }} in progress · {{ percent(p.progress) }}%</template
        >
      </PlanSidebar>
    </template>
  </UiDetailLayout>
</template>
