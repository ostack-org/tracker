// @ts-check
// A native select with an icon for the chosen value. The children are its
// <option>s; one with slot="icon" is the icon. Give it .value and take update.
import { Component, define, effect, html } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';

export class UiIconSelect extends Component {
  static props = { value: '', label: '' };

  setup() {
    this.classList.add('relative', 'block');
    const select = document.createElement('select');
    select.className = 'input appearance-none pl-8';
    select.append(...this.slot());
    effect(() => {
      const label = this.props.label();
      if (label) select.setAttribute('aria-label', label);
      else select.removeAttribute('aria-label');
    });
    effect(() => (select.value = this.props.value()));
    select.addEventListener('change', () => this.emit('update', select.value));
    return html`<span class="pointer-events-none absolute left-2 top-1/2 flex -translate-y-1/2"
        >${this.slot('icon')}</span
      >${select}<ui-icon
        name="chevron-down"
        size="16"
        class="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-subtle"
      ></ui-icon>`;
  }
}
define('ui-icon-select', UiIconSelect);
