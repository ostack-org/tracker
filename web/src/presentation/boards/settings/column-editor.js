// @ts-check
// One column: its name, statuses and WIP limits. Edits the draft it is given
// and tells the model through touchColumns. Emits grab and release for dragging.
//   <column-editor .model=${settings} .column=${draft} .index=${0}>
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { swap } from '@/domain/boards/settingsDraft.js';
import '@/presentation/issues/index.js';
import './board-add-status-menu.js';

class ColumnEditor extends Component {
  static props = {
    model: /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel | null} */ (null),
    column: /** @type {import('@/domain/boards/settingsDraft.js').ColumnDraft | null} */ (null),
    index: 0,
  };

  setup() {
    this.classList.add(...'flex w-56 shrink-0 flex-col rounded-lg bg-sunken p-2'.split(' '));
    const m = /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel} */ (this.props.model.peek());
    const c = /** @type {import('@/domain/boards/settingsDraft.js').ColumnDraft} */ (this.props.column.peek());
    const { index } = this.props;
    const status = (/** @type {string} */ id) => m.statuses().find((s) => s.id === id);
    /** @param {number} by */
    const move = (by) => {
      swap(m.columns.peek(), index.peek(), index.peek() + by);
      m.touchColumns();
    };
    /** @param {(c: import('@/domain/boards/settingsDraft.js').ColumnDraft) => void} change */
    const edit = (change) => (change(c), m.touchColumns());
    /** @param {Event} e */
    const limit = (e) => {
      const v = /** @type {HTMLInputElement} */ (e.target).value;
      return v === '' ? null : Number(v);
    };
    const small = btn({ variant: 'subtle', icon: true, compact: true });

    return html`<div class="flex items-center gap-1">
        <span class="cursor-grab text-subtlest" draggable="true" aria-hidden="true" title="Drag to reorder" @dragstart=${() => this.emit('grab')} @dragend=${() => this.emit('release')}>
          <ui-icon name="grip-vertical" size="16"></ui-icon>
        </span>
        <input
          class="col-name"
          aria-label=${() => `Column ${index() + 1} name`}
          .value=${() => c.name}
          @input=${(/** @type {Event} */ e) => (c.name = /** @type {HTMLInputElement} */ (e.target).value)}
        />
        <button type="button" class=${small} .disabled=${() => index() === 0} aria-label=${() => `Move column ${index() + 1} left`} @click=${() => move(-1)}>
          <ui-icon name="arrow-up" size="14" class="-rotate-90"></ui-icon>
        </button>
        <button type="button" class=${small} .disabled=${() => index() === m.columns().length - 1} aria-label=${() => `Move column ${index() + 1} right`} @click=${() => move(1)}>
          <ui-icon name="arrow-down" size="14" class="-rotate-90"></ui-icon>
        </button>
      </div>
      <div class="mt-2 flex min-h-12 flex-col gap-1">
        ${each(
          () => m.columns().find((x) => x.key === c.key)?.statuses ?? [],
          (id) => id,
          (id) => html`<div class="group flex items-center gap-1 rounded-md bg-surface px-2 py-1.5">
            ${() => {
              const s = status(id);
              return s
                ? html`<status-color-menu
                    name=${s.name}
                    category=${s.category}
                    .color=${s.color ?? null}
                    .disabled=${!m.canColor(s)}
                    @pick=${(/** @type {CustomEvent} */ e) => m.recolor(s, e.detail)}
                  ></status-color-menu>`
                : html`<span class="text-sm text-subtle">Unknown</span>`;
            }}
            <button
              type="button"
              class="ml-auto text-subtle opacity-0 group-hover:opacity-100"
              aria-label=${() => `Unmap ${status(id)?.name}`}
              @click=${() => edit((d) => (d.statuses = d.statuses.filter((s) => s !== id)))}
            >
              <ui-icon name="x" size="14"></ui-icon>
            </button>
          </div>`,
        )}
      </div>
      <board-add-status-menu .model=${m} .column=${c}></board-add-status-menu>
      <div class="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2">
        <label class="text-xs text-subtlest"
          >Min<input type="number" min="0" class="input mt-0.5 input-sm text-sm" placeholder="–" .value=${() => c.wip_min ?? ''} @input=${(/** @type {Event} */ e) => (c.wip_min = limit(e))}
        /></label>
        <label class="text-xs text-subtlest"
          >Max<input type="number" min="0" class="input mt-0.5 input-sm text-sm" placeholder="–" .value=${() => c.wip_max ?? ''} @input=${(/** @type {Event} */ e) => (c.wip_max = limit(e))}
        /></label>
      </div>
      <button
        type="button"
        class=${`${btn({ variant: 'subtle' })} mt-2 justify-start text-sm text-subtle`}
        .disabled=${() => m.columns().length === 1}
        @click=${() => (m.columns.set(m.columns.peek().filter((x) => x !== c)))}
      >
        <ui-icon name="trash2" size="14"></ui-icon> Delete column
      </button>`;
  }
}
define('column-editor', ColumnEditor);
