// @ts-check
// Adds a status to a column; one that sits in another column moves here.
//   <board-add-status-menu .model=${settings} .column=${draft} @change=${…}>
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn, menuItem } from '@ostack/ui/index.js';
import { mapStatus } from '@/domain/boards/settingsDraft.js';
import '@/presentation/issues/index.js';

class AddStatusMenu extends Component {
  static props = {
    model: /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel | null} */ (null),
    column: /** @type {import('@/domain/boards/settingsDraft.js').ColumnDraft | null} */ (null),
  };

  setup() {
    this.classList.add('block');
    const model = /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel} */ (this.props.model.peek());
    const column = /** @type {import('@/domain/boards/settingsDraft.js').ColumnDraft} */ (this.props.column.peek());
    const choices = computed(() => model.statuses().filter((s) => !model.columns().find((c) => c.key === column.key)?.statuses.includes(s.id)));
    const isUnmapped = (/** @type {string} */ id) => model.unmapped().some((s) => s.id === id);

    return html`<ui-popover
      class="flex"
      .width=${220}
      .trigger=${() => html`<button type="button" class=${`${btn({ variant: 'subtle' })} mt-1 w-full justify-start text-sm`}>
        <ui-icon name="plus" size="14"></ui-icon> Add status
      </button>`}
      .content=${(/** @type {() => void} */ close) => html`${each(
          choices,
          (s) => s.id,
          (s) =>
            menuItem(
              { onClick: () => (close(), mapStatus(model.columns.peek(), column, s.id), model.touchColumns()) },
              html`<status-pill name=${s.name} category=${s.category}></status-pill>${isUnmapped(s.id) ? '' : html`<span class="ml-auto text-xs text-subtlest">moves here</span>`}`,
            ),
        )}
        ${when(() => choices().length === 0, () => html`<p class="px-3 py-1.5 text-sm text-subtlest">All statuses are here</p>`)}`}
    ></ui-popover>`;
  }
}
define('board-add-status-menu', AddStatusMenu);
