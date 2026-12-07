// @ts-check
// A row or grid of colour dots, one of which is chosen. .colors are CSS
// colours (usually var(--c-…)); give it .value and take update.
import { Component, define, each, html } from '@ostack/core/reactive/index.js';

export class UiSwatchPicker extends Component {
  static props = { colors: /** @type {string[]} */ ([]), value: '' };

  setup() {
    return html`${each(
      this.props.colors,
      (c) => c,
      (c) => html`<button
        type="button"
        class=${() =>
          `swatch size-5 rounded-full ${this.props.value() === c ? 'ring-2 ring-focus' : ''}`}
        style=${{ background: c }}
        aria-label=${c}
        aria-pressed=${() => String(this.props.value() === c)}
        @click=${() => this.emit('update', c)}
      ></button>`,
    )}`;
  }
}
define('ui-swatch-picker', UiSwatchPicker);
