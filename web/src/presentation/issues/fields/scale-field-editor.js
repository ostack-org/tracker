// @ts-check
// A number picked from a scale, like story points.
import { computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { FieldEditorBase, triggerClass } from './editor-base.js';

class ScaleFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { field, value, editable, variant } = this.props;
    const step = computed(() => field()?.options.find((o) => o.value === value()));
    /** @param {import('@/domain/issues/types.js').FieldValue} v */
    const save = (v) => this.emit('save', v);
    const shown = () =>
      step() ? html`<span class="chip">${() => step()?.name}</span>` : value() != null ? html`<span class="text-sm">${() => String(value())}</span>` : html`<span class="text-subtle">None</span>`;

    return html`${when(
      editable,
      () => html`<ui-popover
        .width=${180}
        .trigger=${() =>
          html`<button type="button" class=${() => triggerClass(variant())} aria-label=${() => field()?.name ?? null}>
            ${shown}${() =>
              variant() === 'form' ? html`<ui-icon name="chevron-down" size="16" class="ml-auto text-subtle"></ui-icon>` : null}
          </button>`}
        .content=${(/** @type {() => void} */ close) => html`${menuItem(
            { selected: () => value() == null, onClick: () => (close(), save(null)) },
            'None',
          )}${each(
            () => field()?.options,
            (o) => o.id,
            (o) =>
              menuItem(
                { selected: () => step()?.id === o.id, check: true, onClick: () => (close(), save(o.value ?? null)) },
                html`<span class="flex-1 truncate">${o.name}</span>${o.name !== String(o.value)
                    ? html`<span class="text-xs text-subtlest">${o.value}</span>`
                    : null}`,
              ),
          )}`}
      ></ui-popover>`,
      () => html`<div class="py-1.5">${shown}</div>`,
    )}`;
  }
}
define('scale-field-editor', ScaleFieldEditor);
