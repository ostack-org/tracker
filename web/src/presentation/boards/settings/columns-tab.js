// @ts-check
// The columns of a board as cards to edit, drag and add to, and the statuses
// no column has yet.
//   <columns-tab .model=${settings}>
import { Component, computed, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { MAX_COLUMNS, reorder } from '@/domain/boards/settingsDraft.js';
import '@/presentation/issues/index.js';
import './column-editor.js';

class ColumnsTab extends Component {
  static props = { model: /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel | null} */ (null) };

  setup() {
    this.classList.add('block');
    const m = /** @type {import('@/application/boards/useBoardSettings.js').BoardSettingsModel} */ (this.props.model.peek());
    // Drag a column's handle to reorder.
    const dragging = signal(/** @type {number | null} */ (null));
    /** @param {number} i */
    function dropOn(i) {
      const from = dragging.peek();
      dragging.set(null);
      if (from !== null && from !== i) (reorder(m.columns.peek(), from, i), m.touchColumns());
    }

    return html`<p class="mb-3 text-sm text-subtle">Each status belongs to one column. Cards in an unmapped status don’t show on the board.</p>
      <div class="flex gap-3 overflow-x-auto pb-3">
        ${each(
          m.columns,
          (c) => c.key,
          (c) => {
            const index = computed(() => m.columns().indexOf(c));
            return html`<column-editor
              .model=${m}
              .column=${c}
              .index=${index}
              class=${() => (dragging() === index() ? 'opacity-50' : '')}
              @dragover=${(/** @type {Event} */ e) => e.preventDefault()}
              @drop=${() => dropOn(index.peek())}
              @grab=${() => dragging.set(index.peek())}
              @release=${() => dragging.set(null)}
            ></column-editor>`;
          },
        )}
        <button
          type="button"
          class=${`${btn()} h-auto w-40 shrink-0 flex-col justify-center border-dashed`}
          .disabled=${() => m.columns().length >= MAX_COLUMNS}
          @click=${() => m.addColumn()}
        >
          <ui-icon name="plus" size="18"></ui-icon> Add column
        </button>
      </div>
      ${when(
        () => m.unmapped().length > 0,
        () => html`<div class="mt-2 rounded-lg bg-sunken p-3">
          <p class="mb-2 text-xs font-medium text-subtlest">Unmapped statuses</p>
          <div class="flex flex-wrap gap-1.5">
            ${each(
              m.unmapped,
              (s) => s.id,
              (s) => html`<status-pill name=${s.name} category=${s.category} .color=${s.color ?? null}></status-pill>`,
            )}
          </div>
        </div>`,
      )}`;
  }
}
define('columns-tab', ColumnsTab);
