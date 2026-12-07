// @ts-check
// A coloured tile with a name's first letter; the seed fixes the colour.
import { Component, define, effect, html } from '@ostack/core/reactive/index.js';
import { pickColor, tokenColors } from '../lib/colors.js';

const palette = tokenColors('blue', 'purple', 'orange', 'green', 'pink', 'cyan', 'teal', 'red');

export class UiLetterTile extends Component {
  static props = { seed: '', name: '', size: 24 };

  setup() {
    this.classList.add(
      ...'avatar inline-flex shrink-0 select-none items-center justify-center rounded-lg font-bold'.split(' '),
    );
    effect(() => {
      const size = this.props.size();
      this.title = this.props.name();
      Object.assign(this.style, {
        width: `${size}px`,
        height: `${size}px`,
        fontSize: `${Math.round(size * 0.5)}px`,
        background: pickColor(this.props.seed(), palette, 3),
      });
    });
    return html`${() => this.props.name()[0]?.toUpperCase() ?? ''}`;
  }
}
define('ui-letter-tile', UiLetterTile);
