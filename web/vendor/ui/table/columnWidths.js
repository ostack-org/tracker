// @ts-check
// Resizable table columns, remembered in this browser. The first column takes
// what is left; a handle on the left edge of each other column moves the border
// by pointer, or by keyboard with the arrow keys (Shift for bigger steps).
import { computed, signal } from '@ostack/core/reactive/index.js';
import { readStored, writeStored } from '../lib/storage.js';
import { moveBorder, parseWidths } from './columns.js';

const STEP = 16;

/**
 * @param {string} storageKey
 * @param {number[]} defaults widths of the columns after the first
 * @param {number} firstMin the narrowest the first column may get
 */
export function useColumnWidths(storageKey, defaults, firstMin) {
  const widths = signal(parseWidths(readStored(storageKey), defaults));
  const save = () => writeStored(storageKey, JSON.stringify(widths.peek()));
  /** The table's narrowest width: past it, its box scrolls. */
  const minWidth = computed(() => firstMin + widths().reduce((a, b) => a + b, 0));
  /** @param {number} index the column (1 or more) whose left border moves @param {number} dx */
  const move = (index, dx) => widths.set(moveBorder(widths.peek(), index, dx));

  /** @param {number} index @param {PointerEvent} e */
  function drag(index, e) {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = /** @type {HTMLElement} */ (e.currentTarget);
    el.setPointerCapture(e.pointerId);
    const start = widths.peek();
    const x0 = e.clientX;
    const onMove = (/** @type {PointerEvent} */ m) => widths.set(moveBorder(start, index, m.clientX - x0));
    const onUp = () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      save();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
  }

  /** @param {number} index @param {KeyboardEvent} e */
  function keys(index, e) {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    move(index, dir * (e.shiftKey ? STEP * 4 : STEP));
    save();
  }

  /** Back to the defaults, on a double click of a handle. */
  function reset() {
    widths.set([...defaults]);
    save();
  }

  /** @param {number} index */
  const width = (index) => widths()[index - 1];
  return { widths, width, minWidth, drag, keys, reset };
}
