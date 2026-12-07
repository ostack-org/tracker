// @ts-check
// Questions the app asks in its own dialog rather than the browser's. One is
// open at a time; <ui-dialog-host>, added once at the root, draws it.
import { signal } from '@ostack/core/reactive/index.js';

/**
 * @typedef {object} ConfirmQuestion
 * @property {string} title
 * @property {string} [message]
 * @property {string} action what the confirming button says, e.g. "Delete"
 * @property {boolean} [danger] for what can't be undone: a red button, with Cancel focused first
 *
 * @typedef {object} TextQuestion
 * @property {string} title
 * @property {string} label
 * @property {string} [value]
 * @property {string} action
 *
 * @typedef {(ConfirmQuestion & { kind: 'confirm', answer: (value: boolean) => void })
 *   | (TextQuestion & { kind: 'text', answer: (value: string | null) => void })} Question
 */

/** @type {import('@ostack/core/reactive/signals.js').Signal<Question | null>} */
export const question = signal(/** @type {Question | null} */ (null));

/** Closes the open question unanswered, as Cancel does. */
export function dismissQuestion() {
  const q = question.peek();
  question.set(null);
  if (q?.kind === 'confirm') q.answer(false);
  else q?.answer(null);
}

/**
 * Answers the open question.
 * @param {string} [text] the text question's answer
 */
export function acceptQuestion(text) {
  const q = question.peek();
  question.set(null);
  if (q?.kind === 'confirm') q.answer(true);
  else q?.answer(text ?? '');
}

/**
 * @param {ConfirmQuestion} q
 * @returns {Promise<boolean>}
 */
export function askToConfirm(q) {
  dismissQuestion();
  return new Promise((answer) => question.set({ ...q, kind: 'confirm', answer }));
}

/**
 * Resolves to null when cancelled.
 * @param {TextQuestion} q
 * @returns {Promise<string | null>}
 */
export function askForText(q) {
  dismissQuestion();
  return new Promise((answer) => question.set({ ...q, kind: 'text', answer }));
}
