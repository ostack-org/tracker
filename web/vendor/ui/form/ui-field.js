// @ts-check
// <ui-field label="Name" required><input class="input"></ui-field>: a labelled
// form control. Use as="div" when the control is not a single input; a kit
// control there that takes labelledby (the Markdown editor) is named by the caption.
import { Component, define, effect, html, when } from '@ostack/core/reactive/index.js';

let next = 0;

export class UiField extends Component {
  static props = { label: '', required: false, as: /** @type {'label' | 'div'} */ ('label'), help: '', error: '' };

  setup() {
    this.classList.add('block');
    const id = `field-${next++}`;
    const { label, required, help, error } = this.props;
    const caption = html`<span id=${`${id}-label`} class="field-label">${label} ${when(required, () => html`<span class="text-danger" aria-hidden="true">*</span>`)}</span>`;
    // What the control is told about itself: required, invalid and described by the
    // help and error text below it, so a screen reader reads them with the label.
    effect(() => {
      const pick = 'input:not([type="checkbox"], [type="radio"]), select, textarea';
      const control = this.slot()
        .filter((n) => n instanceof Element)
        .map((n) => (n.matches(pick) ? n : n.querySelector(pick)))
        .find(Boolean);
      if (!control) return;
      const described = [help() && `${id}-help`, error() && `${id}-error`].filter(Boolean).join(' ');
      if (required()) control.setAttribute('aria-required', 'true');
      else control.removeAttribute('aria-required');
      if (error()) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
      if (described) control.setAttribute('aria-describedby', described);
      else control.removeAttribute('aria-describedby');
    });
    const notes = html`${when(help, () => html`<span id=${`${id}-help`} class="mt-1 block text-xs text-subtle">${help}</span>`)}${when(
      error,
      () => html`<span id=${`${id}-error`} class="mt-1 block text-xs text-danger" role="alert">${error}</span>`,
    )}`;
    if (this.props.as.peek() === 'div')
      for (const n of this.slot())
        if (n instanceof HTMLElement && 'labelledby' in (/** @type {any} */ (customElements.get(n.localName))?.props ?? {})) n.setAttribute('labelledby', `${id}-label`);
    return this.props.as.peek() === 'div'
      ? html`<div class="block">${caption}${this.slot()}${notes}</div>`
      : html`<div class="block"><label class="block">${caption}${this.slot()}</label>${notes}</div>`;
  }
}
define('ui-field', UiField);
