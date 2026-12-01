<script setup lang="ts">
// One initiative, laid out like a work item: its projects as a list or on a
// timeline, updates, and a Details panel on the right.
import { Box, MessageSquare } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useOrgRole } from '@/application/identity';
import { UiDetailLayout, UiPropertyList, UiTabs, askToConfirm } from '@/shared/ui';
import { useCollapse } from '@/shared/composables/useCollapse';
import { useInitiative } from '@/application/projects/queries';
import { usePlanEditor } from '@/application/projects/usePlanEditor';
import { percent } from '@/domain/projects/plan';
import PlanFormDialog from '../PlanFormDialog.vue';
import DateProperty from '../record/DateProperty.vue';
import DescriptionSection from '../record/DescriptionSection.vue';
import IconProperty from '../record/IconProperty.vue';
import PersonProperty from '../record/PersonProperty.vue';
import PlanHeader from '../record/PlanHeader.vue';
import PlanSidebar from '../record/PlanSidebar.vue';
import SummaryProperty from '../record/SummaryProperty.vue';
import UpdatesFeed from '../record/UpdatesFeed.vue';
import ProjectsTab from './ProjectsTab.vue';

const props = defineProps<{ org: string; id: string }>();
const route = useRoute(),
  router = useRouter();
const initiative = useInitiative(
  () => props.org,
  () => props.id,
);
const n = computed(() => initiative.data.value);
const { canWrite } = useOrgRole(() => props.org);
const editor = usePlanEditor(
  'initiatives',
  () => props.org,
  () => props.id,
  n,
);
const error = editor.error;

type Tab = 'projects' | 'updates';
const tab = computed<Tab>({
  get: () => (route.query.tab === 'updates' ? 'updates' : 'projects'),
  set: (t) => {
    router.replace({ query: { ...route.query, tab: t === 'projects' ? undefined : t } });
  },
});
const tabs = computed(() => [
  { key: 'projects' as const, label: 'Projects', icon: Box, count: n.value?.projects?.length ?? 0 },
  { key: 'updates' as const, label: 'Updates', icon: MessageSquare },
]);
const view = ref<'list' | 'timeline'>('timeline');
const { open } = useCollapse({ description: true });
const { open: panels } = useCollapse({ details: true, progress: true });
const creating = ref(false);

async function remove() {
  const sure = await askToConfirm({
    title: `Delete the initiative “${n.value!.name}”?`,
    message: 'Its projects stay.',
    action: 'Delete',
    danger: true,
  });
  if (!sure) return;
  await editor.remove();
  router.replace(`/${props.org}/initiatives`);
}
</script>

<template>
  <div v-if="initiative.isError.value" class="p-10 text-center text-subtle">
    {{ initiative.error.value?.message }}
  </div>
  <UiDetailLayout v-else-if="n">
    <PlanHeader
      :parent="{ label: 'Initiatives', to: `/${org}/initiatives` }"
      :record="n"
      label="Initiative name"
      :editor="editor"
      :can-write="canWrite"
    />
    <DescriptionSection
      v-model:open="open.description"
      class="mt-4"
      :editor="editor"
      :can-write="canWrite"
      hint="Add a description… Why this matters and how you will know it worked"
    />
    <UiTabs v-model="tab" :tabs="tabs" class="mb-4" />
    <p v-if="error" class="mb-3 error-text" role="alert">{{ error }}</p>

    <ProjectsTab
      v-if="tab === 'projects'"
      v-model:view="view"
      :org="org"
      :initiative="n"
      :editor="editor"
      :can-write="canWrite"
      @create="creating = true"
    />
    <UpdatesFeed v-else :org="org" kind="initiatives" :id="n.id" :can-write="canWrite" />

    <template #aside>
      <PlanSidebar
        :open="panels"
        :record="n"
        kind="initiative"
        :can-write="canWrite"
        @status="(s) => editor.save({ status: s })"
        @update="tab = 'updates'"
        @remove="remove"
      >
        <template #details>
          <UiPropertyList>
            <PersonProperty
              label="Owner"
              :org="org"
              :person="n.owner"
              :editable="canWrite"
              @pick="(id) => editor.save({ owner_id: id })"
            />
            <DateProperty
              label="Target date"
              :value="n.target_date"
              :editable="canWrite"
              @change="(v) => editor.save({ target_date: v })"
            />
            <SummaryProperty :editor="editor" :editable="canWrite" />
            <IconProperty
              :icon="n.icon"
              :color="n.color"
              :editable="canWrite"
              @change="editor.save"
            />
          </UiPropertyList>
        </template>
        <template #progress
          >{{ n.progress.done }} of {{ n.progress.total }} work items done across
          {{ n.project_count }} {{ n.project_count === 1 ? 'project' : 'projects' }} ·
          {{ percent(n.progress) }}%</template
        >
      </PlanSidebar>
    </template>
    <template #dialogs
      ><PlanFormDialog
        v-if="creating"
        :org="org"
        kind="project"
        :initiative="n.id"
        @close="creating = false"
    /></template>
  </UiDetailLayout>
</template>
