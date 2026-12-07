// @ts-check
// Above a board: filter, time left in the sprint, grouping and actions.
// Emits complete, settings, create and group (a GroupBy).
import { Component, computed, define, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { groupLabels } from '@/domain/boards/columns.js';
import { timeRemaining } from '@/domain/boards/sprint.js';
import '@/presentation/issues/index.js';

class BoardToolbar extends Component {
  static props = {
    filter: /** @type {import('@/application/issues/useCardFilter.js').CardFilterModel | null} */ (null),
    listMode: false,
    sprint: /** @type {import('@/domain/boards/types.js').Sprint | undefined} */ (undefined),
    canEdit: false,
    canAdmin: false,
    groupBy: /** @type {import('@/domain/boards/columns.js').GroupBy} */ ('subtask'),
  };

  setup() {
    this.classList.add(...'flex flex-wrap items-center gap-2 px-6 py-4 max-sm:px-4'.split(' '));
    const { filter, listMode, sprint, canEdit, canAdmin, groupBy } = this.props;
    const remaining = computed(() => timeRemaining(sprint(), Date.now()));

    return html`<filter-bar .f=${filter} .placeholder=${computed(() => (listMode() ? 'Search list' : 'Search board'))}></filter-bar>
      <div class="ml-auto flex items-center gap-2">
        ${when(
          () => !!sprint() && !!remaining(),
          () => html`<span
            class="flex items-center gap-1 text-sm text-subtle"
            title=${() => `${sprint()?.name}${sprint()?.goal ? `: ${sprint()?.goal}` : ''}`}
            ><ui-icon name="clock" size="16"></ui-icon> ${remaining}</span
          >`,
        )}
        ${when(
          () => !!sprint() && canEdit(),
          () => html`<button type="button" class=${btn()} @click=${() => this.emit('complete')}>Complete sprint</button>`,
        )}
        ${when(
          () => !listMode(),
          () => html`<ui-popover
            align="end"
            .width=${200}
            .trigger=${(/** @type {() => boolean} */ open) => html`<button type="button" class=${() => btn({ selected: open() })}>
              Group: ${() => groupLabels[groupBy()]} <ui-icon name="chevron-down" size="16"></ui-icon>
            </button>`}
            .content=${(/** @type {() => void} */ close) =>
              Object.entries(groupLabels).map(([k, label]) =>
                menuItem({ selected: () => groupBy() === k, onClick: () => (close(), this.emit('group', k)) }, label),
              )}
          ></ui-popover>`,
        )}
        ${when(
          canAdmin,
          () => html`<button type="button" class=${btn({ icon: true })} aria-label="Board settings" title="Board settings" @click=${() => this.emit('settings')}>
            <ui-icon name="settings" size="16"></ui-icon>
          </button>`,
        )}
        ${when(
          canEdit,
          () => html`<button type="button" class=${btn({ variant: 'primary' })} @click=${() => this.emit('create')}>
            <ui-icon name="plus" size="16" stroke="2.5"></ui-icon> Create
          </button>`,
        )}
      </div>`;
  }
}
define('board-toolbar', BoardToolbar);
