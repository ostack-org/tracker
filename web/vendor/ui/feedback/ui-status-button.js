// @ts-check
// <ui-status-button tone="prog" ?open=${…}>In progress</ui-status-button>: the
// bold, toned status control at the top of a details column. It renders a
// <button>, so clicks and focus work as usual.
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import { boldTone } from './tones.js';

export class UiStatusButton extends Component {
  static props = { tone: /** @type {import('./tones.js').Tone} */ ('todo'), open: false };

  setup() {
    return html`<button
      type="button"
      class="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-3 text-sm font-medium transition hover:brightness-110"
      style=${() => boldTone(this.props.tone())}
      aria-expanded=${() => String(this.props.open())}
    >
      ${this.slot()}
      <ui-icon name="chevron-down" size="16" class=${() => (this.props.open() ? 'rotate-180' : '')}></ui-icon>
    </button>`;
  }
}
define('ui-status-button', UiStatusButton);
