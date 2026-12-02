// @ts-check
// A text box with a magnifier. Its classes set its width. Two-way like every
// kit control: give it .value and take update events.
//
//   <ui-search-input class="w-64" label="Search" .value=${q} @update=${(e) => q.set(e.detail)}>
import { Component, define, html } from '../../reactive/index.js';
import '../icons/ui-icon.js';

export class UiSearchInput extends Component {
  static props = { value: '', label: '', placeholder: '', size: /** @type {'md' | 'sm'} */ ('md') };

  setup() {
    this.classList.add('relative', 'block');
    const sm = () => this.props.size() === 'sm';
    return html`<ui-icon
        name="search"
        size=${() => (sm() ? 14 : 16)}
        class=${() =>
          `pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 ${sm() ? 'text-subtlest' : 'text-subtle'}`}
      ></ui-icon
      ><input
        type="search"
        class=${() => (sm() ? 'input input-sm pl-7 text-compact' : 'input pl-8')}
        .value=${this.props.value}
        placeholder=${() => this.props.placeholder() || this.props.label()}
        aria-label=${this.props.label}
        @input=${(/** @type {InputEvent} */ e) =>
          this.emit('update', /** @type {HTMLInputElement} */ (e.target).value)}
      />`;
  }

  focus() {
    this.querySelector('input')?.focus();
  }
}
define('ui-search-input', UiSearchInput);
