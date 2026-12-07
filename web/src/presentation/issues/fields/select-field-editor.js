// @ts-check
import { computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { FieldEditorBase, dotStyle, tint, triggerClass } from './editor-base.js';

class SelectFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { field, value, editable, variant } = this.props;
    const picked = computed(() => field()?.options.find((o) => o.id === value()));
    /** @param {import('@/domain/issues/types.js').FieldValue} v */
    const save = (v) => this.emit('save', v);
    const none = html`<span class="text-subtle">None</span>`;
    const chip = () => {
      const p = picked();
      return p ? html`<span class="chip" style=${() => tint(p.color)}>${p.name}</span>` : none;
    };

    return html`${when(
      editable,
      () => html`<ui-popover
        .width=${220}
        .trigger=${() =>
          html`<button type="button" class=${() => triggerClass(variant())}>
            ${chip}${() =>
              variant() === 'form' ? html`<ui-icon name="chevron-down" size="16" class="ml-auto text-subtle"></ui-icon>` : null}
          </button>`}
        .content=${(/** @type {() => void} */ close) => html`${menuItem(
            { selected: () => !value(), onClick: () => (close(), save(null)) },
            'None',
          )}${each(
            () => field()?.options,
            (o) => o.id,
            (o) =>
              menuItem(
                { selected: () => value() === o.id, check: true, onClick: () => (close(), save(o.id)) },
                html`<span class="size-2.5 rounded-full" style=${dotStyle(o.color)}></span>
                  <span class="flex-1 truncate">${o.name}</span>`,
              ),
          )}${when(() => !field()?.options.length, () => html`<p class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>`)}`}
      ></ui-popover>`,
      () => html`<div class="py-1.5">${chip}</div>`,
    )}`;
  }
}
define('select-field-editor', SelectFieldEditor);
