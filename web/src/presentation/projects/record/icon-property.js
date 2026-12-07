// @ts-check
// A record's mark in the details column. Emits change with { icon } or { color }.
//   <icon-property icon="box" color="…" ?editable=${…}>
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import '../marks/appearance-picker.js';
import '../marks/plan-icon.js';

class IconProperty extends Component {
  static props = { icon: '', color: '', editable: false };

  setup() {
    this.classList.add('contents');
    const { icon, color, editable } = this.props;
    return html`<ui-property label="Icon">
      ${when(
        editable,
        () => html`<ui-popover
          .width=${236}
          .trigger=${() => html`<button type="button" class="field-button" aria-label="Icon and colour">
            <plan-icon icon=${icon} color=${color} size="24"></plan-icon>
          </button>`}
        >
          <appearance-picker
            icon=${icon}
            color=${color}
            @icon=${(/** @type {CustomEvent<string>} */ e) => this.emit('change', { icon: e.detail })}
            @color=${(/** @type {CustomEvent<string>} */ e) => this.emit('change', { color: e.detail })}
          ></appearance-picker>
        </ui-popover>`,
        () => html`<div class="py-1.5"><plan-icon icon=${icon} color=${color} size="24"></plan-icon></div>`,
      )}
    </ui-property>`;
  }
}
define('icon-property', IconProperty);
