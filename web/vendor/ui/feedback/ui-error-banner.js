// @ts-check
// <ui-error-banner @dismiss=${…}>Couldn’t save.</ui-error-banner>: a failed
// action, shown until dismissed.
import { Component, define, html } from '@ostack/core/reactive/index.js';

export class UiErrorBanner extends Component {
  setup() {
    this.classList.add(...'flex items-center gap-2 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger'.split(' '));
    this.setAttribute('role', 'alert');
    return html`${this.slot()}
      <button type="button" class="link ml-auto" @click=${() => this.emit('dismiss')}>Dismiss</button>`;
  }
}
define('ui-error-banner', UiErrorBanner);
