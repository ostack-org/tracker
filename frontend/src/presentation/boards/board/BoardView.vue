<script setup lang="ts">
import { computed, ref } from 'vue';
import { IssueTable } from '@/presentation/issues';
import { UiButton, UiErrorBanner } from '@/shared/ui';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { useAgentRuns } from '@/application/agents';
import { useBoardCards } from '@/application/boards/useBoardCards';
import { useSprintCompletion } from '@/application/boards/useSprintCompletion';
import { groupColumns, hasColumns, type GroupBy } from '@/domain/boards/columns';
import CreateIssueDialog from '../create/CreateIssueDialog.vue';
import BoardSettingsDialog from '../settings/BoardSettingsDialog.vue';
import { useCardDrag } from '../useCardDrag';
import BoardColumns from './BoardColumns.vue';
import BoardToolbar from './BoardToolbar.vue';
import CompleteSprintDialog from './CompleteSprintDialog.vue';
import { provideBoard } from './context';
import Swimlanes from './Swimlanes.vue';

const props = defineProps<{ org: string; space: string; board: string }>();
const model = useBoardCards(
  () => props.org,
  () => props.board,
  () => props.space,
);
const { board, cards, canEdit, canAdmin, all, filter, visible, sprint, error } = model;
const { openIssue } = useIssueLink();
const agents = useAgentRuns(() => props.org);
const settingsOpen = ref(false),
  newIssue = ref(false);

// Group by: none, or sub-tasks gathered under their parent (Jira's default).
const groupBy = ref<GroupBy>('subtask');
const columns = computed(() =>
  groupColumns(
    board.data.value?.columns ?? [],
    visible.value,
    all.value,
    groupBy.value === 'subtask',
  ),
);
const collapsed = ref<Record<string, boolean>>({});
const listMode = computed(() => !hasColumns(board.data.value?.type ?? 'kanban'));
const completion = useSprintCompletion(
  () => props.org,
  () => props.board,
  () => sprint.value?.id,
);
const backlogLink = computed(
  () => `/${props.org}/spaces/${props.space}/boards/${props.board}/backlog`,
);

const drag = useCardDrag();
provideBoard({
  drag,
  canEdit: () => canEdit.value,
  cardProps: () => ({
    fields: board.data.value?.settings.card_fields,
    custom: model.config.data.value?.fields ?? [],
  }),
  drop: (column, shown) => {
    const d = drag.take();
    if (d) model.move(d.key, column, shown, d.index);
  },
  open: openIssue,
  agentRun: (key) => agents.runOf(key),
});
</script>

<template>
  <div class="flex h-full flex-col">
    <BoardToolbar
      v-model:group-by="groupBy"
      :filter="filter"
      :list-mode="listMode"
      :sprint="sprint"
      :can-edit="canEdit"
      :can-admin="canAdmin"
      @complete="completion.completing = true"
      @settings="settingsOpen = true"
      @create="newIssue = true"
    />

    <UiErrorBanner v-if="error" class="mx-6 mb-3" @dismiss="error = ''">{{ error }}</UiErrorBanner>
    <p v-if="cards.isError.value || board.isError.value" class="px-6 error-text" role="alert">
      {{ (cards.error.value ?? board.error.value)?.message }}
    </p>

    <div
      v-if="board.data.value?.type === 'scrum' && cards.data.value && !sprint"
      class="mx-6 flex flex-col items-center rounded-md border border-border p-12 text-center"
    >
      <p class="mb-1 text-base font-semibold text-text">Get started in the backlog</p>
      <p class="mb-4 max-w-md text-subtle">Plan and start a sprint to see work here.</p>
      <UiButton variant="primary" :to="backlogLink">Go to Backlog</UiButton>
    </div>

    <div v-else-if="listMode" class="min-h-0 flex-1 overflow-auto px-6 pb-6">
      <IssueTable :cards="visible" empty="Nothing matches this list." />
    </div>

    <Swimlanes
      v-else-if="board.data.value && groupBy === 'assignee'"
      v-model:collapsed="collapsed"
      :board-columns="board.data.value.columns"
      :columns="columns"
      :visible="visible"
    />

    <BoardColumns
      v-else-if="board.data.value"
      :board-columns="board.data.value.columns"
      :columns="columns"
      :truncated="!!cards.data.value?.truncated"
      @create="newIssue = true"
    />

    <BoardSettingsDialog
      v-if="settingsOpen && board.data.value"
      :org="org"
      :board="board.data.value"
      @close="settingsOpen = false"
    />
    <CreateIssueDialog
      v-if="newIssue && board.data.value"
      :org="org"
      :space="board.data.value.space"
      :spaces="board.data.value.criteria.spaces"
      :board="props.board"
      :sprint="sprint?.id"
      @close="newIssue = false"
    />
    <CompleteSprintDialog
      v-if="completion.completing && sprint"
      :sprint="sprint"
      :cards="all"
      :completion="completion"
    />
  </div>
</template>
