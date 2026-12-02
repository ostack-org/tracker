// @ts-check
// Small helpers for form controls in templates.
//
//   <input class="input" .value=${name} @input=${typed(name)} ref=${autofocus}>

/**
 * An input handler that writes the control's value into a signal.
 * @param {{ set(value: string): void }} target
 * @returns {(e: Event) => void}
 */
export const typed = (target) => (e) =>
  target.set(/** @type {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} */ (e.target).value);

/**
 * A ref that focuses the element once it is on the page. The autofocus
 * attribute works only for the first page load and for dialogs.
 * @param {HTMLElement} el
 */
export const autofocus = (el) => requestAnimationFrame(() => el.isConnected && el.focus());
