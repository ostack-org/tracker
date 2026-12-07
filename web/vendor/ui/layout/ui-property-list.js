// @ts-check
// Name and value pairs, as in a details panel. Fill it with <ui-property>.
// grid puts labels beside values (side panels); stacked puts them above
// (dialogs). A property reads the layout from the list around it.
import { Component, define, effect, html } from '@ostack/core/reactive/index.js';

/** @typedef {'grid' | 'stacked'} PropertyLayout */

export class UiPropertyList extends Component {
  static props = { layout: /** @type {PropertyLayout} */ ('grid') };

  setup() {
    /** @type {HTMLElement | null} */
    let dl = null;
    effect(() => {
      const grid = this.props.layout() === 'grid';
      this.dataset.layout = this.props.layout();
      if (dl) dl.className = grid ? 'property-grid' : 'flex flex-col pb-4 text-sm';
    });
    return html`<dl
      class=${this.props.layout.peek() === 'grid' ? 'property-grid' : 'flex flex-col pb-4 text-sm'}
      ref=${(/** @type {HTMLElement} */ el) => (dl = el)}
    >
      ${this.slot()}
    </dl>`;
  }
}
define('ui-property-list', UiPropertyList);

/**
 * One name and value. A <dt> and <dd> must be children of the <dl>, so this
 * element steps out of the way with display: contents. value-class replaces
 * the value's layout where it is not a single control.
 */
export class UiProperty extends Component {
  static props = { label: '', help: '', valueClass: '' };

  setup() {
    this.classList.add('contents');
    const grid = (this.closest('ui-property-list')?.getAttribute('data-layout') ?? 'grid') === 'grid';
    return html`<dt
        class=${grid ? 'self-start py-2.5 text-sm font-medium text-subtle' : 'pt-3 pb-1 text-xs font-medium text-subtlest'}
        title=${() => this.props.help() || null}
      >
        ${this.props.label}
      </dt>
      <dd class=${() => this.props.valueClass() || (grid ? 'property-value min-w-0' : null)}>${this.slot()}</dd>`;
  }
}
define('ui-property', UiProperty);
