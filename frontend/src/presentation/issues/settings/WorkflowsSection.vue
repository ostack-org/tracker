<script setup lang="ts">
// The workflows of the organization or space and, in a space, which one each
// work type follows.
import { Plus } from 'lucide-vue-next';
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { UiButton, askToConfirm } from '@/shared/ui';
import { useWorkflowSettings } from '@/application/issues/useWorkflowSettings';
import { byLevel } from '@/domain/issues/hierarchy';
import {
  blankDraft,
  draftOf,
  plain,
  type Workflow,
  type WorkflowDraft,
  type WorkflowScheme,
  type WorkflowStatus,
} from '@/domain/issues/workflows';
import { useSettings } from './context';

/** Loaded on first use: the diagram library is large. */
const WorkflowEditor = defineAsyncComponent(() => import('./workflow/WorkflowEditor.vue'));

const settings = useSettings();
const { config, canWrite, space } = settings;
const workflows = useWorkflowSettings(settings);
const list = computed(() => workflows.list.data.value?.workflows ?? []);
const orgDefault = computed(() => list.value.find((w) => w.default));

const editing = ref<{ draft: WorkflowDraft; known: WorkflowStatus[]; readonly: boolean } | null>(
  null,
);
function edit(w: Workflow) {
  editing.value = { draft: draftOf(w), known: w.statuses, readonly: !workflows.editable(w) };
}
function add() {
  const statuses = config.data.value?.statuses ?? [];
  editing.value = { draft: blankDraft(statuses), known: [], readonly: false };
}
async function remove(w: Workflow) {
  if (
    await askToConfirm({
      title: `Delete the workflow “${w.name}”?`,
      action: 'Delete',
      danger: true,
    })
  )
    await workflows.remove(w.id);
}

/** The space's picks, edited here and saved together. */
const scheme = ref<WorkflowScheme>({ default: null, types: [] });
watch(
  () => workflows.list.data.value?.scheme,
  (s) => {
    if (s) scheme.value = plain(s);
  },
  { immediate: true },
);
const types = computed(() => byLevel(config.data.value?.issue_types ?? []));
const pickOf = (type: string) => scheme.value.types.find((t) => t.type === type)?.workflow ?? '';
function pick(type: string, workflow: string) {
  const rest = scheme.value.types.filter((t) => t.type !== type);
  scheme.value.types = workflow ? [...rest, { type, workflow }] : rest;
}
const fallback = computed(
  () => list.value.find((w) => w.id === scheme.value.default)?.name ?? orgDefault.value?.name ?? '',
);
const dirty = computed(
  () => JSON.stringify(scheme.value) !== JSON.stringify(workflows.list.data.value?.scheme),
);
const usage = (w: Workflow) => {
  const s = workflows.list.data.value?.scheme;
  if (!s) return [];
  return types.value.filter(
    (t) =>
      (s.types.find((x) => x.type === t.id)?.workflow ?? s.default ?? orgDefault.value?.id) ===
      w.id,
  );
};
</script>

<template>
  <section>
    <div class="mb-1 flex items-center gap-2">
      <h2 class="section-title">Workflows</h2>
      <UiButton v-if="canWrite" variant="primary" size="sm" class="ml-auto" @click="add"
        ><Plus :size="14" /> Add</UiButton
      >
    </div>
    <p class="mb-3 text-sm text-subtle">
      A workflow is the statuses work items move through and the transitions between them. Rules on
      a transition decide who can take it, what must be true first, and what changes after.
      <template v-if="space()">Workflows added here are for {{ space() }} only.</template>
      <template v-else>Work types follow the default unless their space picks another.</template>
    </p>

    <div class="mb-6 overflow-hidden rounded-lg border border-border">
      <div
        v-for="w in list"
        :key="w.id"
        class="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5 last:border-b-0"
      >
        <button type="button" class="font-medium text-text hover:underline" @click="edit(w)">
          {{ w.name }}
        </button>
        <span v-if="w.default" class="lozenge bg-selected text-text">Default</span>
        <span v-if="space()" class="lozenge bg-neutral text-subtle">{{
          w.space ?? 'Organization'
        }}</span>
        <span class="text-xs text-subtlest"
          >{{ w.statuses.length }} statuses · {{ w.transitions.length }} transitions<template
            v-if="space() && usage(w).length"
          >
            · used by
            {{
              usage(w)
                .map((t) => t.name)
                .join(', ')
            }}</template
          ></span
        >
        <span class="ml-auto flex gap-1">
          <UiButton size="sm" variant="subtle" @click="edit(w)">{{
            workflows.editable(w) ? 'Edit' : 'View'
          }}</UiButton>
          <UiButton
            v-if="!space() && canWrite && !w.default && !w.space"
            size="sm"
            variant="subtle"
            @click="workflows.makeDefault(w.id)"
            >Make default</UiButton
          >
          <UiButton
            v-if="workflows.editable(w) && !w.default"
            size="sm"
            variant="subtle"
            @click="remove(w)"
            >Delete</UiButton
          >
        </span>
      </div>
      <p v-if="workflows.list.isPending.value" class="px-4 py-3 text-sm text-subtlest">Loading…</p>
    </div>

    <template v-if="space()">
      <h3 class="group-title mb-1">Workflow per work type</h3>
      <p class="mb-3 text-sm text-subtle">
        Switching a type is refused while its items are in statuses the new workflow lacks.
      </p>
      <div class="overflow-hidden rounded-lg border border-border">
        <div class="flex items-center gap-3 border-b border-border px-4 py-2">
          <span class="flex-1 text-sm text-subtle">Types not listed below</span>
          <select
            v-model="scheme.default"
            class="input w-56 text-sm"
            :disabled="!canWrite"
            aria-label="Workflow for other types"
          >
            <option :value="null">Organization default ({{ orgDefault?.name }})</option>
            <option v-for="w in list" :key="w.id" :value="w.id">{{ w.name }}</option>
          </select>
        </div>
        <div
          v-for="t in types"
          :key="t.id"
          class="flex items-center gap-3 border-b border-border px-4 py-2 last:border-b-0"
        >
          <span class="flex-1 text-sm text-text">{{ t.name }}</span>
          <select
            :value="pickOf(t.id)"
            class="input w-56 text-sm"
            :disabled="!canWrite"
            :aria-label="`Workflow for ${t.name}`"
            @change="pick(t.id, ($event.target as HTMLSelectElement).value)"
          >
            <option value="">Same as other types ({{ fallback }})</option>
            <option v-for="w in list" :key="w.id" :value="w.id">{{ w.name }}</option>
          </select>
        </div>
      </div>
      <div v-if="canWrite" class="mt-3 flex justify-end">
        <UiButton variant="primary" :disabled="!dirty" @click="workflows.setScheme(scheme)"
          >Save</UiButton
        >
      </div>
    </template>

    <WorkflowEditor
      v-if="editing"
      :draft="editing.draft"
      :known="editing.known"
      :readonly="editing.readonly"
      :workflows="workflows"
      @close="editing = null"
    />
  </section>
</template>
