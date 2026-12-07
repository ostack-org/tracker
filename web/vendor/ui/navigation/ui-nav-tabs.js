// @ts-check
// The same pill tabs, as links between pages. Its children follow the tabs.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

export class UiNavTabs extends Component {
  static props = { tabs: /** @type {import('./tabs.js').LinkTab[]} */ ([]), label: '' };

  setup() {
    return html`<nav
      class="-mx-1 flex items-center gap-1 overflow-x-auto border-b border-border pb-2"
      aria-label=${this.props.label}
    >
      ${each(
        this.props.tabs,
        (t) => t,
        (t) => html`<a
          href=${t.to}
          class=${`pill-tab ${t.active ? 'pill-active' : 'pill-idle'}`}
          aria-current=${t.active ? 'page' : null}
        >
          <ui-icon name=${t.icon} size="16"></ui-icon> ${t.label}
        </a>`,
      )}
      ${this.slot()}
    </nav>`;
  }
}
define('ui-nav-tabs', UiNavTabs);
