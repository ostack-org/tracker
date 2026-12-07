// @ts-check
// Pill tabs under a page header, switching what the page shows. Give it .tabs
// and .value (the chosen key) and take update.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import { roveTabs } from './roving.js';

export class UiTabs extends Component {
  static props = { tabs: /** @type {import('./tabs.js').Tab[]} */ ([]), value: '' };

  setup() {
    this.classList.add(...'-mx-1 flex items-center gap-1 overflow-x-auto border-b border-border pb-2'.split(' '));
    this.setAttribute('role', 'tablist');
    roveTabs(this);
    const on = (/** @type {string} */ key) => this.props.value() === key;
    return html`${each(
      this.props.tabs,
      (t) => t.key,
      (t) => html`<button
        type="button"
        role="tab"
        aria-selected=${() => String(on(t.key))}
        class=${() => `pill-tab ${on(t.key) ? 'pill-active' : 'pill-idle'}`}
        @click=${() => this.emit('update', t.key)}
      >
        ${t.icon ? html`<ui-icon name=${t.icon} size="16"></ui-icon>` : null} ${t.label}${t.count !== undefined
          ? html`<span class="text-xs text-subtlest">${t.count}</span>`
          : null}
      </button>`,
    )}`;
  }
}
define('ui-tabs', UiTabs);
