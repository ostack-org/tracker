// @ts-check
// Pick an icon and a colour. Emits icon (a name) and color.
//   <appearance-picker icon="box" color="var(--c-blue)" @icon=${…} @color=${…}>
import { Component, define, each, html } from '@ostack/core/reactive/index.js';
import { swatches } from '@ostack/ui/lib/colors.js';
import { iconNames } from '@/domain/projects/plan.js';
import './plan-icon.js';

class AppearancePicker extends Component {
  static props = { icon: '', color: '' };

  setup() {
    this.classList.add('block', 'p-2');
    const { icon, color } = this.props;
    return html`<div class="mb-2 grid grid-cols-6 gap-1">
        ${iconNames.map(
          (k) => html`<button
            type="button"
            class=${() => `flex size-8 items-center justify-center rounded-md hover:bg-hover ${icon() === k ? 'bg-selected' : ''}`}
            aria-label=${k}
            @click=${() => this.emit('icon', k)}
          >
            <plan-icon icon=${k} color=${color} size="24"></plan-icon>
          </button>`,
        )}
      </div>
      <ui-swatch-picker
        class="grid grid-cols-10 gap-1"
        .colors=${swatches}
        .value=${color}
        @update=${(/** @type {CustomEvent<string>} */ e) => this.emit('color', e.detail)}
      ></ui-swatch-picker>`;
  }
}
define('appearance-picker', AppearancePicker);
