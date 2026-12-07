// @ts-check
// Underlined tabs inside dialogs. Give it .tabs and .value and take update.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import { roveTabs } from './roving.js';

export class UiUnderlineTabs extends Component {
  static props = { tabs: /** @type {import('./tabs.js').Tab[]} */ ([]), value: '' };

  setup() {
    this.classList.add('flex', 'gap-1', 'border-b', 'border-border');
    this.setAttribute('role', 'tablist');
    roveTabs(this);
    return html`${each(
      this.props.tabs,
      (t) => t.key,
      (t) => html`<button
        type="button"
        role="tab"
        class="tab"
        aria-selected=${() => String(this.props.value() === t.key)}
        @click=${() => this.emit('update', t.key)}
      >
        ${t.label}
      </button>`,
    )}`;
  }
}
define('ui-underline-tabs', UiUnderlineTabs);
