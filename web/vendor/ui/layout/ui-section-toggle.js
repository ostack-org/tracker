// @ts-check
// A section heading that folds its section. It renders a <button>; listen for
// its click and pass open back.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

export class UiSectionToggle extends Component {
  static props = { open: false };

  setup() {
    return html`<button
      type="button"
      class="flex items-center gap-1 rounded-md font-semibold text-text hover:bg-hover"
      aria-expanded=${() => String(this.props.open())}
    >
      <ui-icon name=${() => (this.props.open() ? 'chevron-down' : 'chevron-right')} size="16" class="text-subtle"></ui-icon>
      ${this.slot()}
    </button>`;
  }
}
define('ui-section-toggle', UiSectionToggle);
