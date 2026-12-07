// @ts-check
// A modal panel with a title and a close button. Add it to show it; it emits
// close after its leave transition, and its owner then removes it.
//
//   ${when(editing, () => html`<ui-modal title="Rename" size="sm" @close=${() => editing.set(false)}>
//     <form id="rename">…</form>
//     <button slot="footer" class="btn" data-close>Cancel</button>
//   </ui-modal>`)}
//
// Sizes: sm for a question or a short form, md for most forms, lg for forms
// with columns or tabs. Anything marked data-close closes it, as does close().
import { Component, define, html, when } from '@ostack/core/reactive/index.js';
import '../icons/ui-icon.js';
import { openDialog } from './dialog.js';

export class UiModal extends Component {
  static props = { title: '', size: /** @type {'sm' | 'md' | 'lg'} */ ('md') };

  /** @type {() => Promise<void>} */
  close = async () => {};

  setup() {
    /** @param {HTMLDialogElement} dialog */
    const opened = (dialog) => (this.close = openDialog(this, dialog));
    /** @param {MouseEvent} e */
    const outside = (e) => {
      // A press on the backdrop lands on the dialog itself, outside its box.
      const d = /** @type {HTMLDialogElement} */ (e.currentTarget);
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close();
    };
    /** @param {Event} e */
    const marked = (e) => e.target instanceof Element && e.target.closest('[data-close]') && this.close();
    return html`<dialog
      class=${() => `modal modal-${this.props.size()}`}
      aria-label=${this.props.title}
      ref=${opened}
      @mousedown=${outside}
      @click=${marked}
    >
      <div class="flex items-center justify-between px-6 pb-2 pt-6">
        <h2 class="page-title">${this.props.title}</h2>
        <button type="button" class="btn btn-subtle btn-icon" aria-label="Close" @click=${() => this.close()}>
          <ui-icon name="x" size="18"></ui-icon>
        </button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-6 py-2">${this.slot()}</div>
      ${when(
        () => this.hasSlot('footer'),
        () => html`<div class="flex items-center justify-end gap-2 px-6 pb-6 pt-4">${this.slot('footer')}</div>`,
        () => html`<div class="pb-4"></div>`,
      )}
    </dialog>`;
  }
}
define('ui-modal', UiModal);
