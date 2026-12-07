// @ts-check
// The form for a new work type, status or priority. Emits close.
import { Component, define, each, html, signal, when } from '@ostack/core/reactive/index.js';
import { autofocus, btn, typed } from '@ostack/ui/index.js';
import { optionColors } from '@/domain/issues/fieldDraft.js';
import { levelNames } from '@/domain/issues/hierarchy.js';
import { categoryLabels } from '@/domain/issues/status.js';
import { useSettings } from './context.js';

class AddRowForm extends Component {
  static props = { kind: /** @type {import('@/domain/issues/types.js').ConfigKind} */ ('types') };

  setup() {
    this.classList.add('block');
    const { config, createRow } = useSettings(this);
    const kind = this.props.kind.peek();
    const name = signal('');
    const level = signal(0);
    const category = signal('in_progress');
    const color = signal(/** @type {string} */ (optionColors[0]));
    const extras = () =>
      kind === 'types'
        ? { hierarchy_level: level.peek() }
        : kind === 'statuses'
          ? { category: category.peek() }
          : { color: color.peek(), sort_order: (config.data()?.priorities.length ?? 0) + 1 };
    /** @param {SubmitEvent} e */
    async function add(e) {
      e.preventDefault();
      const n = name.peek().trim();
      if (!n) return;
      if (await createRow(kind, { name: n, ...extras() })) form.emit('close');
    }
    const form = this;

    return html`<form class="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-border p-3" @submit=${add}>
      <ui-field label="Name" class="min-w-48 flex-1"
        ><input class="input" maxlength="60" .value=${name} @input=${typed(name)} ref=${autofocus}
      /></ui-field>
      ${when(
        kind === 'types',
        () => html`<ui-field label="Level">
          <select class="input w-56" @change=${(/** @type {Event} */ e) => level.set(Number(/** @type {HTMLSelectElement} */ (e.target).value))}>
            ${Object.entries(levelNames).map(
              ([v, l]) => html`<option value=${v} ?selected=${Number(v) === 0}>${l}</option>`,
            )}
          </select>
        </ui-field>`,
      )}
      ${when(
        kind === 'statuses',
        () => html`<ui-field label="Category">
          <select class="input w-40" @change=${typed(category)}>
            ${each(
              Object.entries(categoryLabels),
              ([v]) => v,
              ([v, l]) => html`<option value=${v} ?selected=${v === 'in_progress'}>${l}</option>`,
            )}
          </select>
        </ui-field>`,
      )}
      ${when(
        kind === 'priorities',
        () => html`<ui-field label="Color" as="div">
          <ui-swatch-picker
            class="flex h-8 items-center gap-1"
            .colors=${optionColors}
            .value=${color}
            @update=${(/** @type {CustomEvent} */ e) => color.set(e.detail)}
          ></ui-swatch-picker>
        </ui-field>`,
      )}
      <button type="submit" class=${btn({ variant: 'primary' })} .disabled=${() => !name().trim()}>Add</button>
      <button type="button" class=${btn({ variant: 'subtle' })} @click=${() => this.emit('close')}>Cancel</button>
    </form>`;
  }
}
define('add-row-form', AddRowForm);
