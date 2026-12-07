// @ts-check
// A dialog that takes the whole window, for editors that need the room. Add it
// to show it; it emits close after its leave transition. .canClose may keep it
// open, say to ask about unsaved changes first. Anything marked data-close
// closes it, as does close().
import { Component, define, html } from '@ostack/core/reactive/index.js';
import { openDialog } from './dialog.js';

export class UiFullscreenDialog extends Component {
  static props = {
    title: '',
    /** @type {(() => boolean | Promise<boolean>) | null} */
    canClose: null,
  };

  /** @type {() => Promise<void>} */
  close = async () => {};

  setup() {
    /** @param {HTMLDialogElement} dialog */
    const opened = (dialog) =>
      (this.close = openDialog(this, dialog, () => this.props.canClose.peek()?.() ?? true));
    /** @param {Event} e */
    const marked = (e) => e.target instanceof Element && e.target.closest('[data-close]') && this.close();
    return html`<dialog class="modal modal-full flex-col" aria-label=${this.props.title} ref=${opened} @click=${marked}>
      ${this.slot()}
    </dialog>`;
  }
}
define('ui-fullscreen-dialog', UiFullscreenDialog);
