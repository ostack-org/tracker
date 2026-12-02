// @ts-check
// <ui-field label="Name" required><input class="input"></ui-field>: a labelled
// form control. Use as="div" when the control is not a single input.
import { Component, define, html, when } from '../../reactive/index.js';

export class UiField extends Component {
  static props = { label: '', required: false, as: /** @type {'label' | 'div'} */ ('label'), help: '' };

  setup() {
    this.classList.add('block');
    const caption = html`<span class="field-label" title=${() => this.props.help() || null}
      >${this.props.label} ${when(this.props.required, () => html`<span class="text-danger">*</span>`)}</span
    >`;
    return this.props.as.peek() === 'div'
      ? html`<div class="block">${caption}${this.slot()}</div>`
      : html`<label class="block">${caption}${this.slot()}</label>`;
  }
}
define('ui-field', UiField);
