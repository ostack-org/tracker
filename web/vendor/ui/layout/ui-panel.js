// @ts-check
// A bordered, foldable box in a side column. It starts open unless told
// otherwise and emits update with its new state when folded or unfolded.
import { Component, define, html, signal, watch, when } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

export class UiPanel extends Component {
  static props = { title: '', open: true };

  setup() {
    this.classList.add('mb-4', 'block', 'rounded-md', 'border', 'border-border');
    const open = signal(this.props.open.peek());
    watch(this.props.open, (v) => open.set(v));
    const toggle = () => {
      open.update((v) => !v);
      this.emit('update', open.peek());
    };
    return html`<section>
      <button
        type="button"
        class="flex h-11 w-full items-center justify-between rounded-md px-4 text-sm font-semibold text-text hover:bg-hover"
        aria-expanded=${() => String(open())}
        @click=${toggle}
      >
        ${this.props.title}
        <ui-icon name=${() => (open() ? 'chevron-down' : 'chevron-right')} size="16" class="text-subtle"></ui-icon>
      </button>
      ${when(open, () => html`<div class="border-t border-border">${this.slot()}</div>`)}
    </section>`;
  }
}
define('ui-panel', UiPanel);
