// @ts-check
// Draws the open question from askToConfirm or askForText. Added once, at the root.
import { Component, define, each, effect, html, signal, watch } from '@ostack/core/reactive/index.js';
import '../form/ui-field.js';
import { acceptQuestion, dismissQuestion, question } from './dialogs.js';
import './ui-modal.js';

/** @typedef {import('./dialogs.js').Question} Question */

/**
 * @param {Question} q
 * @param {() => void} remove called once its dialog has left
 */
function questionDialog(q, remove) {
  const text = signal(q.kind === 'text' ? (q.value ?? '') : '');
  // Focus moves into the dialog and back to where it was afterwards.
  const before = /** @type {HTMLElement | null} */ (document.activeElement);
  /** @type {import('./ui-modal.js').UiModal | null} */
  let modal = null;
  // Answered, dismissed or replaced: the dialog leaves.
  effect(() => {
    if (question() !== q) modal?.close();
  });
  /** @param {import('./ui-modal.js').UiModal} el */
  const opened = (el) => {
    modal = el;
    requestAnimationFrame(() => {
      if (q.kind === 'text') el.querySelector('input')?.select();
      else el.querySelectorAll('[slot=footer] button')[q.danger ? 0 : 1]?.focus();
    });
  };
  const closed = () => {
    // Cancel, Esc and the close button leave it unanswered.
    if (question.peek() === q) dismissQuestion();
    if (before?.isConnected) before.focus();
    remove();
  };
  const accept = () => acceptQuestion(text.peek());
  /** @param {SubmitEvent} e */
  const submit = (e) => {
    e.preventDefault();
    accept();
  };
  return html`<ui-modal title=${q.title} size="sm" @close=${closed} ref=${opened}>
    ${q.kind === 'text'
      ? html`<form id="question" @submit=${submit}>
          <ui-field label=${q.label}>
            <input
              class="input"
              .value=${text}
              @input=${(/** @type {InputEvent} */ e) => text.set(/** @type {HTMLInputElement} */ (e.target).value)}
            />
          </ui-field>
        </form>`
      : q.message
        ? html`<p class="text-sm text-subtle">${q.message}</p>`
        : null}
    <div slot="footer" class="flex gap-2">
      <button type="button" class="btn btn-subtle" data-close>Cancel</button>
      ${q.kind === 'text'
        ? html`<button type="submit" form="question" class="btn btn-primary">${q.action}</button>`
        : html`<button type="button" class=${q.danger ? 'btn btn-danger' : 'btn btn-primary'} @click=${accept}>
            ${q.action}
          </button>`}
    </div>
  </ui-modal>`;
}

export class UiDialogHost extends Component {
  setup() {
    // Every question still on screen: a replaced one plays its leave while the
    // next comes in.
    const shown = signal(/** @type {Question[]} */ ([]));
    watch(question, (q) => q && shown.update((list) => [...list, q]), { immediate: true });
    return html`${each(
      shown,
      (q) => q,
      (q) => questionDialog(q, () => shown.update((list) => list.filter((x) => x !== q))),
    )}`;
  }
}
define('ui-dialog-host', UiDialogHost);
