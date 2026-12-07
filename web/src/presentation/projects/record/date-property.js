// @ts-check
// A date in the details column, edited in place. Emits change (a date or null).
//   <date-property label="Target date" .value=${…} ?editable=${…}>
import { Component, define, html } from '@ostack/core/reactive/index.js';

class DateProperty extends Component {
  static props = { label: '', value: /** @type {string | null} */ (null), editable: false };

  setup() {
    this.classList.add('contents');
    const { label, value, editable } = this.props;
    return html`<ui-property .label=${label}
      ><input
        type="date"
        class="field-inline"
        .value=${() => value() ?? ''}
        .readOnly=${() => !editable()}
        aria-label=${label}
        @change=${(/** @type {Event} */ e) => this.emit('change', /** @type {HTMLInputElement} */ (e.target).value || null)}
    /></ui-property>`;
  }
}
define('date-property', DateProperty);
