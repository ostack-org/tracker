// @ts-check
// Text, URL, number and date: saved as you leave the input.
import { computed, define, html, signal, watch, when } from '@ostack/core/reactive/index.js';
import { typed } from '@ostack/ui/index.js';
import { FieldEditorBase } from './editor-base.js';

class InputFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { field, value, editable, variant } = this.props;
    const inputType = computed(() => (['number', 'date', 'url'].includes(field()?.type ?? '') ? /** @type {string} */ (field()?.type) : 'text'));
    const draft = signal('');
    const reset = () => draft.set(value.peek() == null || typeof value.peek() === 'object' ? '' : String(value.peek()));
    watch(value, reset, { immediate: true });
    const commit = () => {
      const t = draft.peek().trim();
      const current = value.peek() == null ? '' : String(value.peek());
      if (t === current) return;
      this.emit('save', t === '' ? null : field.peek()?.type === 'number' ? Number(t) : t);
    };
    const readonly = computed(() => !editable());
    /** @param {Event} e */
    const blur = (e) => /** @type {HTMLInputElement} */ (e.target).blur();
    /** @param {KeyboardEvent} e */
    const keys = (e) => {
      if (e.key === 'Enter') (e.preventDefault(), blur(e));
      else if (e.key === 'Escape') (reset(), blur(e));
    };

    return html`${when(
      () => field()?.type === 'url' && !editable() && !!value(),
      () => html`<a href=${() => String(value())} target="_blank" rel="noopener noreferrer" class="link block truncate py-1.5"
        >${() => String(value())}</a
      >`,
      () => html`<input
        type=${inputType}
        step=${() => (field()?.type === 'number' ? 'any' : null)}
        class=${() => (variant() === 'inline' ? 'field-inline' : 'input')}
        .value=${draft}
        .readOnly=${readonly}
        placeholder=${() => (editable() ? (variant() === 'inline' ? 'None' : null) : 'None')}
        aria-label=${() => field()?.name ?? null}
        @input=${typed(draft)}
        @blur=${commit}
        @change=${() => field.peek()?.type === 'date' && commit()}
        @keydown=${keys}
      />`,
    )}`;
  }
}
define('input-field-editor', InputFieldEditor);
