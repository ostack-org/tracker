// @ts-check
// <ui-lozenge tone="done" dot>Done</ui-lozenge>: a small rounded label, tinted
// by a status tone, a palette colour or "danger".
import { Component, attrs, define, html, when } from '@ostack/core/reactive/index.js';
import { softTone } from './tones.js';

export class UiLozenge extends Component {
  static props = { tone: '', dot: false };

  setup() {
    this.classList.add('lozenge');
    attrs(this, {
      style: () => {
        const tone = this.props.tone();
        if (!tone) return null;
        if (tone === 'danger') return { background: 'var(--danger-bg)', color: 'var(--danger)' };
        return softTone(tone);
      },
    });
    return html`${when(this.props.dot, () => html`<span class="size-1.5 shrink-0 rounded-full bg-current"></span>`)}${this.slot()}`;
  }
}
define('ui-lozenge', UiLozenge);
