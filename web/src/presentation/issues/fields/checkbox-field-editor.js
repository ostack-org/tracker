// @ts-check
import { computed, define, html } from '@ostack/core/reactive/index.js';
import { FieldEditorBase } from './editor-base.js';

class CheckboxFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { value, editable } = this.props;
    const locked = computed(() => !editable());
    return html`<label class=${() => `flex h-8 items-center gap-2 ${editable() ? 'cursor-pointer' : ''}`}>
      <input
        type="checkbox"
        class="size-4 accent-[var(--brand)]"
        .checked=${() => value() === true}
        .disabled=${locked}
        aria-label=${() => this.props.field()?.name ?? null}
        @change=${(/** @type {Event} */ e) => this.emit('save', /** @type {HTMLInputElement} */ (e.target).checked)}
      />
      <span class="text-sm text-subtle">${() => (value() === true ? 'Yes' : 'No')}</span>
    </label>`;
  }
}
define('checkbox-field-editor', CheckboxFieldEditor);
