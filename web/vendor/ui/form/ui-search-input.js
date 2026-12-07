// @ts-check
// A text box with a magnifier. The magnifier is its visible label, with the
// label text beside it for screen readers. Its classes set its width. Two-way like every
// kit control: give it .value and take update events.
//
//   <ui-search-input class="w-64" label="Search" .value=${q} @update=${(e) => q.set(e.detail)}>
import { Component, define, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import { uid } from './ids.js';

export class UiSearchInput extends Component {
  static props = { value: '', label: '', placeholder: '', size: /** @type {'md' | 'sm'} */ ('md') };

  setup() {
    this.classList.add('relative', 'block');
    const sm = () => this.props.size() === 'sm';
    const id = uid('search');
    return html`<label
        for=${id}
        class=${() => `absolute left-2 top-1/2 flex -translate-y-1/2 cursor-text ${sm() ? 'text-subtlest' : 'text-subtle'}`}
        ><ui-icon name="search" size=${() => (sm() ? 14 : 16)}></ui-icon><span class="sr-only">${this.props.label}</span></label
      ><input
        id=${id}
        type="search"
        class=${() => (sm() ? 'input input-sm pl-7 text-compact' : 'input pl-8')}
        .value=${this.props.value}
        placeholder=${() => this.props.placeholder() || this.props.label()}
        @input=${(/** @type {InputEvent} */ e) =>
          this.emit('update', /** @type {HTMLInputElement} */ (e.target).value)}
      />`;
  }

  focus() {
    this.querySelector('input')?.focus();
  }
}
define('ui-search-input', UiSearchInput);
