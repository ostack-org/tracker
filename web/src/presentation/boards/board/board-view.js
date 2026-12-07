// @ts-check
// A kanban or scrum board: toolbar, then columns (or swimlanes, or a table
// for the other board types).
import { Component, computed, define, html, signal, when } from '@ostack/core/reactive/index.js';
import { announce, btn } from '@ostack/ui/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useAgentRuns } from '@/application/agents/index.js';
import { useBoardCards } from '@/application/boards/useBoardCards.js';
import { useSprintCompletion } from '@/application/boards/useSprintCompletion.js';
import { groupColumns, hasColumns } from '@/domain/boards/columns.js';
import { useCardDrag } from '../use-card-drag.js';
import '@/presentation/issues/index.js';
import '../create/create-issue-dialog.js';
import '../settings/board-settings-dialog.js';
import './board-columns.js';
import './board-toolbar.js';
import './complete-sprint-dialog.js';
import './swimlanes.js';

class BoardView extends Component {
  static props = { org: '', space: '', board: '' };

  /** @type {import('./context.js').BoardContext | undefined} */
  context;

  setup() {
    this.classList.add('flex', 'h-full', 'flex-col');
    const { org, space, board: boardId } = this.props;
    const model = useBoardCards(() => org(), () => boardId(), () => space());
    const { board, cards, canEdit, canAdmin, all, filter, visible, sprint, error } = model;
    const { openIssue } = useIssueLink();
    const agents = useAgentRuns(org);
    const settingsOpen = signal(false);
    const newIssue = signal(false);

    // Group by: none, or sub-tasks gathered under their parent (Jira's default).
    const groupBy = signal(/** @type {import('@/domain/boards/columns.js').GroupBy} */ ('subtask'));
    const columns = computed(() => groupColumns(board.data()?.columns ?? [], visible(), all(), groupBy() === 'subtask'));
    const boardColumns = computed(() => board.data()?.columns ?? []);
    const listMode = computed(() => !hasColumns(board.data()?.type ?? 'kanban'));
    const completion = useSprintCompletion(() => org(), () => boardId(), () => sprint()?.id);
    const backlogLink = computed(() => `/${org()}/spaces/${space()}/boards/${boardId()}/backlog`);
    const loadError = computed(() => cards.error() ?? board.error());

    const drag = useCardDrag();
    this.context = {
      drag,
      canEdit: () => canEdit(),
      cardProps: () => ({ fields: board.data.peek()?.settings.card_fields, custom: model.config.data.peek()?.fields ?? [] }),
      drop: (column, shown) => {
        const d = drag.take();
        if (d) model.move(d.key, column, shown, d.index);
      },
      open: openIssue,
      columns: () => boardColumns(),
      moveTo: (key, column) => {
        const shown = columns()[column]?.flat ?? [];
        model.move(key, column, shown, shown.length);
        const name = boardColumns().find((c) => c.id === column)?.name ?? '';
        announce(`${key} moved to ${name}`);
      },
      agentRun: (key) => agents.runOf(key),
    };

    const body = () => {
      const b = board.data();
      if (b?.type === 'scrum' && cards.data() && !sprint())
        return html`<div class="mx-6 flex flex-col items-center rounded-md border border-border p-12 text-center">
          <p class="mb-1 text-base font-semibold text-text">Get started in the backlog</p>
          <p class="mb-4 max-w-md text-subtle">Plan and start a sprint to see work here.</p>
          <a href=${backlogLink.peek()} class=${btn({ variant: 'primary' })}>Go to Backlog</a>
        </div>`;
      if (listMode())
        return html`<div class="min-h-0 flex-1 overflow-auto px-6 pb-6">
          <issue-table .cards=${visible} empty="Nothing matches this list."></issue-table>
        </div>`;
      if (!b) return '';
      return groupBy() === 'assignee'
        ? html`<swim-lanes .boardColumns=${boardColumns} .columns=${columns} .visible=${visible}></swim-lanes>`
        : html`<board-columns
            .boardColumns=${boardColumns}
            .columns=${columns}
            .truncated=${computed(() => !!cards.data()?.truncated)}
            @create=${() => newIssue.set(true)}
          ></board-columns>`;
    };

    return html`<board-toolbar
        .filter=${filter}
        .listMode=${listMode}
        .sprint=${sprint}
        .canEdit=${canEdit}
        .canAdmin=${canAdmin}
        .groupBy=${groupBy}
        @group=${(/** @type {CustomEvent} */ e) => groupBy.set(e.detail)}
        @complete=${() => completion.completing.set(true)}
        @settings=${() => settingsOpen.set(true)}
        @create=${() => newIssue.set(true)}
      ></board-toolbar>
      ${when(error, () => html`<ui-error-banner class="mx-6 mb-3" @dismiss=${() => error.set('')}>${error}</ui-error-banner>`)}
      ${when(loadError, () => html`<p class="px-6 error-text" role="alert">${() => errorMessage(loadError())}</p>`)}
      ${body}
      ${when(
        () => settingsOpen() && !!board.data(),
        () => html`<board-settings-dialog org=${org.peek()} .board=${board.data.peek()} @close=${() => settingsOpen.set(false)}></board-settings-dialog>`,
      )}
      ${when(
        () => newIssue() && !!board.data(),
        () => html`<create-issue-dialog
          org=${org.peek()}
          space=${board.data.peek()?.space ?? ''}
          .spaces=${board.data.peek()?.criteria.spaces}
          board=${boardId.peek()}
          sprint=${sprint.peek()?.id ?? ''}
          @close=${() => newIssue.set(false)}
        ></create-issue-dialog>`,
      )}
      ${when(
        () => completion.completing() && !!sprint(),
        () => html`<complete-sprint-dialog
          .sprint=${sprint.peek()}
          .cards=${all}
          .completion=${completion}
          @close=${() => completion.completing.set(false)}
        ></complete-sprint-dialog>`,
      )}`;
  }
}
define('board-view', BoardView);
