// @ts-check
// A space's avatar: a coloured tile with its first letter.
//   <space-icon .space=${space} size="20">
import { Component, define, html } from '@ostack/core/reactive/index.js';

export class SpaceIcon extends Component {
  static props = { /** @type {{ key: string, name?: string } | null} */ space: null, size: 24 };

  setup() {
    this.classList.add('contents');
    return html`<ui-letter-tile
      seed=${() => this.props.space()?.key ?? ''}
      name=${() => this.props.space()?.name ?? this.props.space()?.key ?? ''}
      .size=${this.props.size}
    ></ui-letter-tile>`;
  }
}
define('space-icon', SpaceIcon);
