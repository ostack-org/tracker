// @ts-check
// In a space: whether a row is the space's own or comes from the template.
//   <scope-badge .own=${row.space_specific}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import { useSettings } from './context.js';

class ScopeBadge extends Component {
  static props = { own: false };

  setup() {
    const { space } = useSettings(this);
    const own = this.props.own;
    return html`${when(
      () => space(),
      () => html`<span class=${() => `lozenge ${own() ? 'bg-selected text-text' : 'bg-neutral text-subtle'}`}
        >${() => (own() ? space() : 'Template')}</span
      >`,
    )}`;
  }
}
define('scope-badge', ScopeBadge);
