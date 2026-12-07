// @ts-check
// A compact switch between a few views of the same thing. Give it .options and
// .value and take update.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

export class UiSegmented extends Component {
  static props = {
    options: /** @type {import('./tabs.js').Tab[]} */ ([]),
    value: '',
    label: '',
    size: /** @type {'md' | 'sm'} */ ('md'),
  };

  setup() {
    this.classList.add('flex', 'rounded-md', 'border', 'border-border', 'p-0.5');
    this.setAttribute('role', 'group');
    this.setAttribute('aria-label', this.props.label.peek());
    const on = (/** @type {string} */ key) => this.props.value() === key;
    return html`${each(
      this.props.options,
      (o) => o.key,
      (o) => html`<button
        type="button"
        class=${() =>
          `rounded px-2 font-medium ${
            this.props.size() === 'sm' ? 'h-6 text-xs' : 'inline-flex h-7 items-center gap-1.5 text-sm'
          } ${on(o.key) ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover'}`}
        aria-pressed=${() => String(on(o.key))}
        @click=${() => this.emit('update', o.key)}
      >
        ${o.icon ? html`<ui-icon name=${o.icon} size="15"></ui-icon>` : null} ${o.label}
      </button>`,
    )}`;
  }
}
define('ui-segmented', UiSegmented);
