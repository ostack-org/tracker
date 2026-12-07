// @ts-check
// The choices of a select field. Edits the objects of .options in place and
// emits update with the list when one is removed. .pending is the text of the
// "add an option" box; Enter emits add.
import { Component, define, each, html, when } from '@ostack/core/reactive/index.js';
import { btn } from '@ostack/ui/index.js';
import { optionColors } from '@/domain/issues/fieldDraft.js';

class ChoiceOptionsEditor extends Component {
  static props = {
    options: /** @type {import('@/domain/issues/types.js').FieldOption[]} */ ([]),
    existing: false,
    pending: '',
  };

  setup() {
    this.classList.add('block');
    const { options, existing } = this.props;
    return html`<span class="field-label">Options</span>
      <div class="flex flex-col gap-1">
        ${each(
          options,
          (o) => o,
          (o, n) => html`<div class="flex items-center gap-2">
            <input
              type="color"
              class="size-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
              .value=${o.color ?? optionColors[0]}
              aria-label=${`${o.name} color`}
              @input=${(/** @type {Event} */ e) => (o.color = /** @type {HTMLInputElement} */ (e.target).value)}
            />
            <input
              class="input input-sm"
              .value=${o.name}
              aria-label=${`Option ${n + 1}`}
              @input=${(/** @type {Event} */ e) => (o.name = /** @type {HTMLInputElement} */ (e.target).value)}
            />
            <button
              type="button"
              class=${btn({ variant: 'subtle', icon: true, compact: true })}
              aria-label=${`Remove ${o.name}`}
              @click=${() => this.emit('update', options.peek().filter((x) => x !== o))}
            >
              <ui-icon name="x" size="14"></ui-icon>
            </button>
          </div>`,
        )}
        <input
          class="input input-sm"
          placeholder="Add an option and press Enter"
          .value=${this.props.pending}
          @input=${(/** @type {Event} */ e) => this.emit('pending', /** @type {HTMLInputElement} */ (e.target).value)}
          @keydown=${(/** @type {KeyboardEvent} */ e) => e.key === 'Enter' && (e.preventDefault(), this.emit('add'))}
        />
      </div>
      ${when(existing, () => html`<p class="mt-1 text-xs text-subtlest">Removing an option clears it from the work items that use it.</p>`)}`;
  }
}
define('choice-options-editor', ChoiceOptionsEditor);
