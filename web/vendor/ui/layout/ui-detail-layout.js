// @ts-check
// A record's page: its content, and a details column (slot="aside") that moves
// below on narrow screens. slot="dialogs" holds the page's dialogs.
import { Component, define, html } from '@ostack/core/reactive/index.js';

export class UiDetailLayout extends Component {
  setup() {
    this.classList.add(...'flex h-full min-h-0 max-lg:flex-col max-lg:overflow-y-auto'.split(' '));
    return html`<div
        class="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5 max-lg:overflow-visible max-sm:px-4"
      >
        ${this.slot()}
      </div>
      <aside
        class="detail-aside shrink-0 overflow-y-auto border-l border-border px-6 py-6 text-sm max-lg:overflow-visible max-lg:border-l-0 max-lg:border-t max-sm:px-4"
      >
        ${this.slot('aside')}
      </aside>
      ${this.slot('dialogs')}`;
  }
}
define('ui-detail-layout', UiDetailLayout);
