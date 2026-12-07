// @ts-check
import { computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import { menuItem } from '@ostack/ui/index.js';
import { FieldEditorBase, dotStyle, tint, triggerClass } from './editor-base.js';

class MultiSelectFieldEditor extends FieldEditorBase {
  setup() {
    this.classList.add('block');
    const { field, value, editable, variant } = this.props;
    const picked = computed(() => /** @type {string[]} */ (Array.isArray(value()) ? value() : []));
    /** @param {string} id */
    const option = (id) => field()?.options.find((o) => o.id === id);
    /** @param {string} id */
    const toggle = (id) => {
      const next = picked.peek().includes(id) ? picked.peek().filter((x) => x !== id) : [...picked.peek(), id];
      this.emit('save', next.length ? next : null);
    };
    const chips = () => html`${each(
      picked,
      (id) => id,
      (id) => html`<span class="chip" style=${() => tint(option(id)?.color)}>${() => option(id)?.name ?? '?'}</span>`,
    )}${when(() => !picked().length, () => html`<span class="text-subtle">None</span>`)}`;

    return html`${when(
      editable,
      () => html`<ui-popover
        .width=${220}
        .trigger=${() =>
          html`<button type="button" class=${() => `${triggerClass(variant())} flex-wrap`}>
            ${chips}${() =>
              variant() === 'form' ? html`<ui-icon name="chevron-down" size="16" class="ml-auto text-subtle"></ui-icon>` : null}
          </button>`}
        .content=${() => html`${each(
            () => field()?.options,
            (o) => o.id,
            (o) =>
              menuItem(
                { selected: () => picked().includes(o.id), check: true, onClick: () => toggle(o.id) },
                html`<span class="size-2.5 rounded-full" style=${dotStyle(o.color)}></span>
                  <span class="flex-1 truncate">${o.name}</span>`,
              ),
          )}${when(picked, () =>
            menuItem(
              { onClick: () => this.emit('save', null) },
              html`<span class="flex items-center gap-2 text-subtle"><ui-icon name="x" size="16"></ui-icon> Clear</span>`,
            ),
          )}${when(
            () => !field()?.options.length,
            () => html`<p class="px-3 py-1.5 text-sm text-subtlest">No options yet</p>`,
          )}`}
      ></ui-popover>`,
      () => html`<div class="flex flex-wrap gap-1 py-1.5">${chips}</div>`,
    )}`;
  }
}
define('multi-select-field-editor', MultiSelectFieldEditor);
