// @ts-check
// A scrum board's backlog: its sprints and unplanned work, cards dragged between.
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { navigate } from '@ostack/core/router/index.js';
import { btn } from '@ostack/ui/index.js';
import { useIssueLink } from '@/shared/composables/issueLink.js';
import { errorMessage } from '@/shared/domain/errors.js';
import { useBacklogPlan } from '@/application/boards/useBacklogPlan.js';
import { useQuickAdd } from '@/application/boards/useQuickAdd.js';
import { useSprintForm } from '@/application/boards/useSprintForm.js';
import { useCardDrag } from '../use-card-drag.js';
import '@/presentation/issues/index.js';
import '../create/create-issue-dialog.js';
import '../settings/board-settings-dialog.js';
import './backlog-section.js';
import './sprint-dialog.js';

class BacklogView extends Component {
  static props = { org: '', space: '', board: '' };

  /** @type {import('./context.js').BacklogContext | undefined} */
  context;

  setup() {
    this.classList.add('flex', 'h-full', 'flex-col');
    const { org, space, board: boardId } = this.props;
    const plan = useBacklogPlan(() => org(), () => boardId());
    const { board, backlog, canEdit, canAdmin, filter, lists, error } = plan;
    const settingsOpen = signal(false);
    const newIssue = signal(false);
    const { openIssue } = useIssueLink();
    const boardLink = computed(() => `/${org()}/spaces/${space()}/boards/${boardId()}`);
    const quick = useQuickAdd(() => org(), () => board.data()?.space ?? space(), { added: plan.refresh, error: plan.fail });
    const planned = computed(() => (backlog.data()?.sprints ?? []).map((s) => s.sprint));
    const sprintForm = useSprintForm(() => org(), () => boardId(), () => planned.peek(), {
      saved: plan.refresh,
      started: () => navigate(boardLink.peek()),
      error: (m) => error.set(m),
    });
    const included = computed(() => lists().find((l) => l.id === sprintForm.sprint()?.id)?.all.length ?? 0);
    const drag = useCardDrag();

    this.context = {
      org: () => org(),
      boardLink: () => boardLink(),
      plan,
      drag,
      quick,
      sprintForm,
      collapsed: signal({}),
      drop: (to) => {
        const d = drag.take();
        if (d) plan.move(d.key, d.from, to, d.index);
      },
      open: openIssue,
    };

    return html`<div class="flex items-center gap-2 px-6 py-4 max-sm:px-4">
        <filter-bar .f=${filter} placeholder="Search backlog"></filter-bar>
        <div class="ml-auto flex items-center gap-2">
          ${when(
            canAdmin,
            () => html`<button type="button" class=${btn({ icon: true })} aria-label="Board settings" title="Board settings" @click=${() => settingsOpen.set(true)}>
              <ui-icon name="settings" size="16"></ui-icon>
            </button>`,
          )}
          ${when(
            canEdit,
            () => html`<button type="button" class=${btn({ variant: 'primary' })} @click=${() => newIssue.set(true)}>
              <ui-icon name="plus" size="16" stroke="2.5"></ui-icon> Create
            </button>`,
          )}
        </div>
      </div>
      <div class="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 pb-8 max-sm:px-4">
        ${when(error, () => html`<ui-error-banner @dismiss=${() => error.set('')}>${error}</ui-error-banner>`)}
        ${when(backlog.error, () => html`<p class="error-text" role="alert">${() => errorMessage(backlog.error())}</p>`)}
        ${when(() => backlog.loading() && !backlog.data(), () => html`<div class="text-subtlest">Loading…</div>`)}
        ${each(lists, (l) => l.id, (l) => html`<backlog-section .list=${computed(() => lists().find((x) => x.id === l.id) ?? l)}></backlog-section>`)}
      </div>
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
          @close=${() => newIssue.set(false)}
        ></create-issue-dialog>`,
      )}
      ${when(
        sprintForm.mode,
        () => html`<sprint-dialog .model=${sprintForm} .included=${included}></sprint-dialog>`,
      )}`;
  }
}
define('backlog-view', BacklogView);
