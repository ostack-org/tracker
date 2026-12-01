<script setup lang="ts">
// Create or edit a workflow on a diagram: statuses as boxes, transitions as
// the lines between them, and a panel for whatever is selected.
import { ArrowLeft, ChevronLeft } from 'lucide-vue-next';
import { computed, ref } from 'vue';
import { UiButton, UiErrorBanner, UiFullscreenDialog, type Tone, askToConfirm } from '@/shared/ui';
import { statusTone } from '@/domain/issues/status';
import type { Category } from '@/domain/issues/types';
import type { WorkflowDraft, WorkflowStatus } from '@/domain/issues/workflows';
import { useWorkflowEditor } from '@/application/issues/useWorkflowEditor';
import type { WorkflowSettings } from '@/application/issues/useWorkflowSettings';
import { useSettings } from '../context';
import AddStatusMenu from './AddStatusMenu.vue';
import AddTransitionMenu from './AddTransitionMenu.vue';
import OverviewPanel from './OverviewPanel.vue';
import StatusPanel from './StatusPanel.vue';
import TransitionPanel from './TransitionPanel.vue';
import WorkflowCanvas from './WorkflowCanvas.vue';

const props = defineProps<{
  draft: WorkflowDraft;
  /** Statuses the workflow already holds, which may include other spaces'. */
  known: WorkflowStatus[];
  workflows: WorkflowSettings;
  readonly: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const { config, error } = useSettings();

/** Every status this workflow may hold. */
const statuses = computed(() => {
  const out = new Map<string, { id: string; name: string; category: Category; tone: Tone }>();
  const colors = new Map((config.data.value?.statuses ?? []).map((s) => [s.id, s.color]));
  for (const s of props.known)
    out.set(s.id, {
      id: s.id,
      name: s.space ? `${s.name} (${s.space})` : s.name,
      category: s.category,
      tone: statusTone(s.category, colors.get(s.id)),
    });
  for (const s of config.data.value?.statuses ?? [])
    if (!out.has(s.id)) out.set(s.id, { ...s, tone: statusTone(s.category, s.color) });
  return out;
});
const nameOf = (id: string) => statuses.value.get(id)?.name ?? 'Unknown status';
const toneOf = (id: string): Tone => statuses.value.get(id)?.tone ?? 'todo';

const editor = useWorkflowEditor(props.draft, nameOf);
const { draft, selection } = editor;
const inWorkflow = computed(() => draft.statuses.map((id) => ({ id, name: nameOf(id) })));

const categories: { category: Category; label: string; tone: Tone }[] = [
  { category: 'todo', label: 'To do', tone: 'todo' },
  { category: 'in_progress', label: 'In progress', tone: 'prog' },
  { category: 'done', label: 'Done', tone: 'done' },
];
const outside = (category: Category) =>
  [...statuses.value.values()].filter(
    (s) => s.category === category && !draft.statuses.includes(s.id),
  );
const taken = computed(() => [...statuses.value.values()].map((s) => s.name));
async function create(name: string, category: Category) {
  const id = await props.workflows.createStatus(name, category);
  if (id) editor.addStatus(id);
}

const dialog = ref<InstanceType<typeof UiFullscreenDialog>>();
const canClose = async () =>
  props.readonly ||
  !editor.dirty.value ||
  (await askToConfirm({
    title: 'Discard your changes?',
    message: 'Your changes to this workflow will be lost.',
    action: 'Discard',
    danger: true,
  }));
const saving = ref(false);
async function save() {
  saving.value = true;
  const ok = await props.workflows.save(draft);
  saving.value = false;
  if (!ok) return;
  editor.markSaved();
  dialog.value?.close();
}
const blocked = computed(
  () => !draft.name.trim() || editor.lost.value.length > 0 || (!!draft.id && !editor.dirty.value),
);
const selected = computed(() => {
  const s = selection.value;
  if (s?.kind === 'status' && draft.statuses.includes(s.id)) return s;
  if (s?.kind === 'transition' && draft.transitions[s.index]) return s;
  return null;
});
const selectedStatus = computed(() =>
  selected.value?.kind === 'status' ? selected.value.id : null,
);
const summary = computed(() => {
  const n = draft.statuses.length,
    m = draft.transitions.length;
  return `${n} ${n === 1 ? 'status' : 'statuses'} · ${m} ${m === 1 ? 'transition' : 'transitions'}`;
});
</script>

<template>
  <UiFullscreenDialog
    ref="dialog"
    :title="draft.name || 'New workflow'"
    :can-close="canClose"
    @close="emit('close')"
  >
    <template #default="{ close }">
      <header class="flex items-center gap-2 border-b border-border px-3 py-2">
        <UiButton variant="subtle" icon aria-label="Back to settings" title="Back" @click="close"
          ><ArrowLeft :size="18"
        /></UiButton>
        <input
          v-model="draft.name"
          class="min-w-0 max-w-sm flex-1 rounded-md border-2 border-transparent bg-transparent px-1.5 py-0.5 text-base font-semibold text-text outline-none placeholder:text-subtlest hover:bg-hover focus:bg-input"
          maxlength="60"
          placeholder="Name the workflow"
          aria-label="Workflow name"
          :readonly="readonly"
        />
        <span class="hidden text-sm text-subtlest sm:inline">{{ summary }}</span>
        <span v-if="readonly" class="lozenge bg-neutral text-subtle">View only</span>
        <span v-else-if="editor.dirty.value" class="text-xs text-subtlest">Unsaved changes</span>

        <div class="ml-auto flex gap-2">
          <template v-if="!readonly">
            <UiButton variant="subtle" :disabled="!editor.dirty.value" @click="editor.discard"
              >Discard</UiButton
            >
            <UiButton variant="primary" :disabled="blocked || saving" @click="save">{{
              draft.id ? 'Save workflow' : 'Create workflow'
            }}</UiButton>
          </template>
          <UiButton v-else @click="close">Close</UiButton>
        </div>
      </header>

      <UiErrorBanner v-if="error" class="mx-4 mt-3" @dismiss="error = ''">{{
        error
      }}</UiErrorBanner>

      <div class="flex min-h-0 flex-1">
        <aside
          class="flex w-80 shrink-0 flex-col border-r border-border bg-panel"
          aria-label="Details"
        >
          <button
            v-if="selected"
            type="button"
            class="flex items-center gap-1 border-b border-border px-3 py-2 text-left text-xs text-subtle hover:text-text"
            @click="editor.select(null)"
          >
            <ChevronLeft :size="14" /> Whole workflow
          </button>
          <div class="min-h-0 flex-1 overflow-y-auto">
            <TransitionPanel
              v-if="selected?.kind === 'transition'"
              :key="`t${selected.index}`"
              :editor="editor"
              :index="selected.index"
              :statuses="inWorkflow"
              :readonly="readonly"
            />
            <StatusPanel
              v-else-if="selected?.kind === 'status'"
              :key="`s${selected.id}`"
              :editor="editor"
              :id="selected.id"
              :category="statuses.get(selected.id)?.category"
              :tone="toneOf(selected.id)"
              :name-of="nameOf"
              :readonly="readonly"
            />
            <OverviewPanel
              v-else
              :editor="editor"
              :statuses="inWorkflow"
              :name-of="nameOf"
              :tone-of="toneOf"
              :readonly="readonly"
            />
          </div>
        </aside>
        <main class="min-w-0 flex-1">
          <WorkflowCanvas :editor="editor" :name-of="nameOf" :tone-of="toneOf" :readonly="readonly">
            <template #dock>
              <AddStatusMenu
                v-for="c in categories"
                :key="c.category"
                :label="c.label"
                :tone="c.tone"
                :options="outside(c.category)"
                :taken="taken"
                @add="editor.addStatus"
                @create="create($event, c.category)"
              />
              <AddTransitionMenu
                :statuses="inWorkflow"
                :selected="selectedStatus"
                @add="editor.addTransition"
              />
            </template>
          </WorkflowCanvas>
        </main>
      </div>
    </template>
  </UiFullscreenDialog>
</template>
