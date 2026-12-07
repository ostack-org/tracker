// @ts-check
// Native drag and drop over lists of cards: tracks what is dragged and where
// it would land, so a view can draw a drop marker and handle the drop.
import { signal } from '@ostack/core/reactive/index.js';

/** @typedef {ReturnType<typeof useCardDrag>} CardDrag */

export function useCardDrag() {
  const dragging = signal(/** @type {string | null} */ (null)); // card key
  const from = signal(/** @type {string | null} */ (null)); // list id
  const over = signal(/** @type {{ list: string, index: number } | null} */ (null));

  /** @param {DragEvent} e @param {string} key @param {string} list */
  function start(e, key, list) {
    dragging.set(key);
    from.set(list);
    e.dataTransfer?.setData('text/plain', key);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  // The index among the list's cards (ignoring the dragged one) at the pointer.
  /** @param {DragEvent} e @param {string} list */
  function move(e, list) {
    const key = dragging.peek();
    if (!key) return;
    e.preventDefault();
    const el = /** @type {HTMLElement} */ (e.currentTarget);
    const cards = [...el.querySelectorAll('[data-card]')].filter((c) => /** @type {HTMLElement} */ (c).dataset.card !== key);
    let index = cards.length;
    for (const [i, c] of cards.entries()) {
      const r = c.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    const at = over.peek();
    if (at?.list !== list || at.index !== index) over.set({ list, index });
  }
  /** @param {DragEvent} e */
  function leave(e) {
    const el = /** @type {HTMLElement} */ (e.currentTarget);
    if (!el.contains(/** @type {Node} */ (e.relatedTarget))) over.set(null);
  }
  function end() {
    dragging.set(null);
    from.set(null);
    over.set(null);
  }
  /** Ends the drag and says what was dropped where, if anything. */
  function take() {
    const key = dragging.peek();
    const source = from.peek();
    const at = over.peek();
    end();
    return key && source && at ? { key, from: source, index: at.index } : null;
  }
  /**
   * Whether the drop marker goes before this card (null: at the end of the list).
   * @param {string} list @param {{ key: string }[]} cards @param {string | null} key
   */
  function markerAt(list, cards, key) {
    const at = over();
    if (at?.list !== list) return false;
    const rest = cards.filter((c) => c.key !== dragging());
    const i = key === null ? rest.length : key === dragging() ? -1 : rest.findIndex((c) => c.key === key);
    return at.index === i;
  }
  return { dragging, over, start, move, leave, end, take, markerAt };
}
