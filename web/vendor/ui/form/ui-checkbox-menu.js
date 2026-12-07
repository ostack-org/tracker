// @ts-check
// A dropdown of checkboxes that shows how many values are picked. Give it
// .value (the picked values) and take update. .option may render an option's
// label instead of its text.
import { Component, computed, define, each, html, when } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import '../overlay/ui-popover.js';

/** @typedef {{ value: string, label: string }} Option */

export class UiCheckboxMenu extends Component {
  static props = {
    label: '',
    options: /** @type {Option[]} */ ([]),
    value: /** @type {string[]} */ ([]),
    /** @type {((option: Option) => unknown) | null} */
    option: null,
  };

  setup() {
    const picked = this.props.value;
    /** @param {string} v */
    const toggle = (v) => {
      const now = picked.peek();
      this.emit('update', now.includes(v) ? now.filter((x) => x !== v) : [...now, v]);
    };
    const render = this.props.option.peek();
    /** @param {import('@ostack/core/reactive/signals.js').Signal<boolean>} open */
    const trigger = (open) => html`<button
      type="button"
      class=${() => (picked().length > 0 || open() ? 'btn btn-selected' : 'btn')}
    >
      ${this.props.label}${when(
        () => picked().length > 0,
        () =>
          html`<span class="rounded-full bg-brand px-1.5 text-micro font-bold leading-4 text-on-brand"
            >${() => picked().length}</span
          >`,
      )}
      <ui-icon name="chevron-down" size="16"></ui-icon>
    </button>`;
    const content = () => html`${each(
        this.props.options,
        (o) => o.value,
        (o) => html`<label class="menu-item">
          <input
            type="checkbox"
            class="checkbox size-4"
            .checked=${computed(() => picked().includes(o.value))}
            @change=${() => toggle(o.value)}
          />
          ${render ? render(o) : html`<span class="truncate">${o.label}</span>`}
        </label>`,
      )}
      ${when(
        () => !this.props.options().length,
        () => html`<p class="px-3 py-2 text-subtlest">Nothing to filter</p>`,
      )}
      ${when(
        () => picked().length > 0,
        () => html`<button
          type="button"
          class="menu-item border-t border-border text-subtle"
          @click=${() => this.emit('update', [])}
        >
          Clear
        </button>`,
      )}`;
    return html`<ui-popover width="220" .trigger=${trigger} .content=${content}></ui-popover>`;
  }
}
define('ui-checkbox-menu', UiCheckboxMenu);
