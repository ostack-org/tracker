// @ts-check
// A heading edited in place: Enter or leaving it commits, Esc restores the
// original. Give it .value and take update; commit fires on leaving.
import { Component, define, html } from '../../reactive/index.js';

export class UiEditableTitle extends Component {
  static props = {
    value: '',
    original: '',
    label: '',
    readonly: false,
    maxlength: 0,
    size: /** @type {'page' | 'dialog'} */ ('page'),
  };

  setup() {
    this.classList.add('flex', 'min-w-0', 'flex-1');
    /** @param {KeyboardEvent} e */
    const keydown = (e) => {
      const el = /** @type {HTMLTextAreaElement} */ (e.target);
      if (e.key === 'Enter') {
        e.preventDefault();
        el.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        el.value = this.props.original.peek();
        this.emit('update', el.value);
        el.blur();
      }
    };
    return html`<textarea
      rows="1"
      class=${() =>
        `resize-none rounded-md border-2 border-transparent bg-transparent text-text outline-none field-sizing-content hover:bg-hover focus:bg-input ${
          this.props.size() === 'page'
            ? 'editable-title-page'
            : 'editable-title-dialog'
        }`}
      .value=${this.props.value}
      ?readonly=${this.props.readonly}
      aria-label=${this.props.label}
      maxlength=${() => this.props.maxlength() || null}
      @input=${(/** @type {InputEvent} */ e) =>
        this.emit('update', /** @type {HTMLTextAreaElement} */ (e.target).value)}
      @focus=${() => this.emit('focus')}
      @blur=${() => this.emit('commit')}
      @keydown=${keydown}
    ></textarea>`;
  }
}
define('ui-editable-title', UiEditableTitle);
