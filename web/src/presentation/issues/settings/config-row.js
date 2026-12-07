// @ts-check
// One work type, status or priority. Emits rename and done.
import { Component, computed, define, each, effect, html, when } from '@ostack/core/reactive/index.js';
import { askToConfirm, autofocus, btn, typed } from '@ostack/ui/index.js';
import { levelNames } from '@/domain/issues/hierarchy.js';
import { categoryLabels } from '@/domain/issues/status.js';
import { signal } from '@ostack/core/reactive/index.js';
import '../marks/priority-icon.js';
import '../marks/status-color-menu.js';
import '../marks/type-icon.js';
import { useSettings } from './context.js';
import './scope-badge.js';

class ConfigRow extends Component {
  static props = {
    kind: /** @type {import('@/domain/issues/types.js').ConfigKind} */ ('types'),
    row: /** @type {any} */ (null),
    renaming: false,
  };

  setup() {
    this.classList.add('block');
    const { mine, updateRow, removeRow } = useSettings(this);
    const { kind, row, renaming } = this.props;
    const level = computed(() => row()?.hierarchy_level);
    const category = computed(() => row()?.category);

    const name = signal('');
    // Enter and the blur that follows must save once.
    let open = false;
    effect(() => {
      open = renaming();
      if (open) name.set(row().name);
    });
    const done = () => this.emit('done');
    const save = () => {
      if (!open) return;
      open = false;
      done();
      const n = name.peek().trim();
      if (n) updateRow(kind.peek(), row.peek().id, { name: n });
    };
    const cancel = () => {
      open = false;
      done();
    };
    async function remove() {
      const { id, name: title } = row.peek();
      if (await askToConfirm({ title: `Delete “${title}”?`, action: 'Delete', danger: true }))
        removeRow(kind.peek(), id);
    }

    const label = () => html`${when(
      () => kind() === 'statuses' && category(),
      () => html`<status-color-menu
        .name=${computed(() => row().name)}
        .category=${category}
        .color=${computed(() => row().color ?? null)}
        .disabled=${computed(() => !mine(row()))}
        @pick=${(/** @type {CustomEvent} */ e) => updateRow('statuses', row.peek().id, { color: e.detail ?? '' })}
      ></status-color-menu>`,
      () => html`<span class="text-sm text-text">${() => row().name}</span>`,
    )}<span class="flex-1"></span>`;

    return html`<div class="flex min-h-11 items-center gap-3 border-b border-border px-3 py-1.5">
      ${when(
        () => kind() === 'types',
        () => html`<type-icon .type=${computed(() => row().name)}></type-icon>`,
      )}
      ${when(
        () => kind() === 'priorities',
        () => html`<priority-icon .priority=${computed(() => row().name)}></priority-icon>`,
      )}
      ${when(
        renaming,
        () => html`<input
          class="input input-sm flex-1"
          aria-label=${() => `Rename ${row().name}`}
          .value=${name}
          @input=${typed(name)}
          @keydown=${(/** @type {KeyboardEvent} */ e) => (e.key === 'Enter' ? save() : e.key === 'Escape' ? cancel() : null)}
          @blur=${save}
          ref=${autofocus}
        />`,
        label,
      )}
      ${when(
        () => kind() === 'types' && level() !== undefined,
        () => html`<span class="text-xs text-subtle">${() => levelNames[level()] ?? `Level ${level()}`}</span>`,
      )}
      ${when(
        () => kind() === 'statuses' && category(),
        () =>
          html`${when(
            () => mine(row()),
            () => html`<select
              class="input input-sm w-36 text-xs"
              aria-label=${() => `${row().name} category`}
              @change=${(/** @type {Event} */ e) =>
                updateRow('statuses', row.peek().id, { category: /** @type {HTMLSelectElement} */ (e.target).value })}
            >
              ${each(
                Object.entries(categoryLabels),
                ([v]) => v,
                ([v, l]) => html`<option value=${v} ?selected=${() => category() === v}>${l}</option>`,
              )}
            </select>`,
            () => html`<span class="text-xs text-subtle">${() => categoryLabels[category()]}</span>`,
          )}`,
      )}
      <scope-badge .own=${computed(() => row().space_specific)}></scope-badge>
      ${when(
        () => mine(row()) && !renaming(),
        () => html`<button
            type="button"
            class=${btn({ variant: 'subtle', icon: true, compact: true })}
            aria-label=${() => `Rename ${row().name}`}
            @click=${() => this.emit('rename')}
          >
            <ui-icon name="pencil" size="14"></ui-icon></button
          ><button
            type="button"
            class=${btn({ variant: 'subtle', icon: true, compact: true })}
            aria-label=${() => `Delete ${row().name}`}
            @click=${remove}
          >
            <ui-icon name="trash2" size="14"></ui-icon>
          </button>`,
      )}
    </div>`;
  }
}
define('config-row', ConfigRow);
