// @ts-check
// The one-line summary in the details column, saved on leaving the field.
//   <summary-property .editor=${planEditor} ?editable=${…}>
import { Component, define, html } from '@ostack/core/reactive/index.js';

class SummaryProperty extends Component {
  static props = { editor: /** @type {import('@/application/projects/usePlanEditor.js').PlanEditor | null} */ (null), editable: false };

  setup() {
    this.classList.add('contents');
    const { summary, saveSummary } = /** @type {NonNullable<ReturnType<typeof this.props.editor.peek>>} */ (this.props.editor.peek());
    return html`<ui-property label="Summary"
      ><input
        class="field-inline"
        placeholder="None"
        aria-label="Summary"
        maxlength="255"
        .readOnly=${() => !this.props.editable()}
        .value=${summary}
        @input=${(/** @type {Event} */ e) => summary.set(/** @type {HTMLInputElement} */ (e.target).value)}
        @blur=${saveSummary}
        @keydown=${(/** @type {KeyboardEvent} */ e) => e.key === 'Enter' && /** @type {HTMLElement} */ (e.target).blur()}
    /></ui-property>`;
  }
}
define('summary-property', SummaryProperty);
