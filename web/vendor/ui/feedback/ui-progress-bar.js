// @ts-check
// <ui-progress-bar .done=${40} .started=${20}>: a thin bar of done and started
// shares, as percentages of the whole. Leave started at -1 to show done alone.
import { Component, define, html, when } from '@ostack/core/reactive/index.js';

export class UiProgressBar extends Component {
  static props = { done: 0, started: -1 };

  setup() {
    this.classList.add(...'flex h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-bar-todo'.split(' '));
    return html`<div class="h-full bg-bar-done" style=${() => ({ width: `${this.props.done()}%` })}></div>
      ${when(
        () => this.props.started() >= 0,
        () => html`<div class="h-full bg-bar-prog" style=${() => ({ width: `${this.props.started()}%` })}></div>`,
      )}`;
  }
}
define('ui-progress-bar', UiProgressBar);
