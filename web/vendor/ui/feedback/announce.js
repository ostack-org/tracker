// @ts-check
// Says something to screen reader users without moving focus or showing it:
// "PAY-3 moved to Done". One polite live region serves the whole page.

/** @type {HTMLElement | null} */
let region = null;

/** @param {string} text */
export function announce(text) {
  if (!region) {
    region = document.createElement('div');
    region.className = 'sr-only';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  // Clearing first makes the same sentence read again.
  region.textContent = '';
  setTimeout(() => region && (region.textContent = text), 50);
}
