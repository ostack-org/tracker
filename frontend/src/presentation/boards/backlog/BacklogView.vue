<script setup lang="ts">
import { Plus, Settings } from 'lucide-vue-next';
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { FilterBar } from '@/presentation/issues';
import { UiButton, UiErrorBanner } from '@/shared/ui';
import { useIssueLink } from '@/shared/composables/useIssueLink';
import { useBacklogPlan } from '@/application/boards/useBacklogPlan';
import { useQuickAdd } from '@/application/boards/useQuickAdd';
import { useSprintForm } from '@/application/boards/useSprintForm';
import CreateIssueDialog from '../create/CreateIssueDialog.vue';
import BoardSettingsDialog from '../settings/BoardSettingsDialog.vue';
import { useCardDrag } from '../useCardDrag';
import BacklogSection from './BacklogSection.vue';
import { provideBacklog } from './context';
import SprintDialog from './SprintDialog.vue';

const props = defineProps<{ org: string; space: string; board: string }>();
const router = useRouter();
const plan = useBacklogPlan(
  () => props.org,
  () => props.board,
);
const { board, backlog, canEdit, canAdmin, filter, lists, error } = plan;
const settingsOpen = ref(false),
  newIssue = ref(false);
const { openIssue } = useIssueLink();
const boardLink = computed(() => `/${props.org}/spaces/${props.space}/boards/${props.board}`);
const quick = useQuickAdd(
  () => props.org,
  () => board.data.value!.space,
  { added: plan.refresh, error: plan.fail },
);
const sprintForm = useSprintForm(() => props.org, {
  saved: plan.refresh,
  started: () => router.push(boardLink.value),
  error: (m) => {
    error.value = m;
  },
});
const included = computed(
  () => lists.value.find((l) => l.id === sprintForm.sprint?.id)?.all.length ?? 0,
);

const drag = useCardDrag();
provideBacklog({
  org: () => props.org,
  boardLink: () => boardLink.value,
  plan,
  drag,
  quick,
  sprintForm,
  collapsed: reactive<Record<string, boolean>>({}),
  drop: (to) => {
    const d = drag.take();
    if (d) plan.move(d.key, d.from, to, d.index);
  },
  open: openIssue,
});
</script>

<template>
  <div class="flex h-full flex-col">
    <div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
      <FilterBar :f="filter" placeholder="Search backlog" />
      <div class="ml-auto flex items-center gap-2">
        <UiButton
          v-if="canAdmin"
          icon
          aria-label="Board settings"
          title="Board settings"
          @click="settingsOpen = true"
          ><Settings :size="16"
        /></UiButton>
        <UiButton v-if="canEdit" variant="primary" @click="newIssue = true"
          ><Plus :size="16" :stroke-width="2.5" /> Create</UiButton
        >
      </div>
    </div>
    <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-8 max-sm:px-4">
      <UiErrorBanner v-if="error" @dismiss="error = ''">{{ error }}</UiErrorBanner>
      <p v-if="backlog.isError.value" class="error-text" role="alert">
        {{ backlog.error.value?.message }}
      </p>
      <div v-if="backlog.isPending.value" class="text-subtlest">Loading…</div>

      <BacklogSection v-for="l in lists" :key="l.id" :list="l" />
    </div>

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
      @close="newIssue = false"
    />
    <SprintDialog v-if="sprintForm.sprint" :model="sprintForm" :included="included" />
  </div>
</template>
