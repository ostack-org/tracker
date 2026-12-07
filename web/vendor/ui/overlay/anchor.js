// @ts-check
// Where a panel anchored to a trigger goes: below it, or above when there is
// more room there; kept 8px inside the window, and at least 160px tall.

/**
 * @typedef {{ align?: 'start' | 'end', width?: number | 'trigger' }} Placement
 * @typedef {{ top: number, left: number, minWidth: number, maxHeight: number }} Position
 */

/**
 * @param {DOMRect} r the trigger's box
 * @param {{ width: number, height: number }} panel the panel's size
 * @param {Placement} placement
 * @param {{ width: number, height: number }} view the window's size
 * @returns {Position}
 */
export function anchor(r, panel, { align, width }, view) {
  let left = align === 'end' ? r.right - panel.width : r.left;
  left = Math.max(8, Math.min(left, view.width - panel.width - 8));
  const below = view.height - r.bottom - 12;
  const above = r.top - 12;
  const up = panel.height > below && above > below;
  return {
    top: up ? Math.max(8, r.top - 4 - Math.min(panel.height, above)) : r.bottom + 4,
    left,
    minWidth: width === 'trigger' ? r.width : (width ?? 0),
    maxHeight: Math.max(160, up ? above : below),
  };
}
