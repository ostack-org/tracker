// @ts-check
// Column widths of a table whose first column takes the space left over. A
// border between two columns moves: next to the first column only the column
// after it changes; elsewhere one column grows as much as its neighbour shrinks.

export const MIN_COLUMN = 64;

/**
 * Moves the border on the left of column `index` (1 or more) by dx pixels.
 * `widths` holds the fixed columns, so widths[index - 1] is column `index`.
 * @param {number[]} widths
 * @param {number} index
 * @param {number} dx
 * @param {number} [min]
 * @returns {number[]}
 */
export function moveBorder(widths, index, dx, min = MIN_COLUMN) {
  const next = [...widths];
  const at = index - 1;
  if (at === 0) {
    next[0] = Math.max(min, widths[0] - dx);
    return next;
  }
  // The border can't push either neighbour below the minimum.
  const d = Math.max(min - widths[at - 1], Math.min(dx, widths[at] - min));
  next[at - 1] = widths[at - 1] + d;
  next[at] = widths[at] - d;
  return next;
}

/**
 * Stored widths, if they still fit the columns; otherwise the defaults.
 * @param {string | null} stored
 * @param {number[]} defaults
 * @param {number} [min]
 */
export function parseWidths(stored, defaults, min = MIN_COLUMN) {
  try {
    const v = JSON.parse(stored ?? '');
    if (Array.isArray(v) && v.length === defaults.length && v.every((n) => Number.isFinite(n))) return v.map((n) => Math.max(min, Math.round(n)));
  } catch {
    /* not stored, or not ours */
  }
  return [...defaults];
}
