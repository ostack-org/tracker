// @ts-check
// A heading edited in place: Enter or leaving it commits, Esc restores the
// original. Give it .value and take update; commit fires on leaving. The
// pencil after it is a visible label: hidden label text alone leaves sighted
// users, and Firefox's accessibility checker, without one.
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import { uid } from './ids.js';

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
    const id = uid('title');
    const variant = () => (this.props.size() === 'page' ? 'editable-title-page' : 'editable-title-dialog');
    // Read-only, it is plain text. Editable, a pencil after it is its visible
    // label: it shows the title can be changed, and clicking it starts editing.
    return when(
      this.props.readonly,
      () => html`<p class=${() => `border-2 border-transparent text-text ${variant()}`}>${this.props.value}</p>`,
      () => html`<textarea
          id=${id}
          rows="1"
          class=${() =>
            `resize-none rounded-md border-2 border-transparent bg-transparent text-text outline-none field-sizing-content hover:bg-hover focus:bg-input ${variant()}`}
          .value=${this.props.value}
          maxlength=${() => this.props.maxlength() || null}
          @input=${(/** @type {InputEvent} */ e) =>
            this.emit('update', /** @type {HTMLTextAreaElement} */ (e.target).value)}
          @focus=${() => this.emit('focus')}
          @blur=${() => this.emit('commit')}
          @keydown=${keydown}
        ></textarea
        ><label for=${id} class="title-pencil"
          ><ui-icon name="pencil" size="14"></ui-icon><span class="sr-only">${this.props.label}</span></label
        >`,
    );
  }
}
define('ui-editable-title', UiEditableTitle);
