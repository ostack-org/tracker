// @ts-check
// The handle on a column heading's left edge that resizes it, for a table
// whose widths come from useColumnWidths. Put it first in a relative <th>:
//
//   <th class="table-head relative">${columnResizer(columns, 1, 'Priority')}Priority</th>
import { html } from '@ostack/core/reactive/index.js';
import { MIN_COLUMN } from './columns.js';

/**
 * @param {ReturnType<typeof import('./columnWidths.js').useColumnWidths>} columns
 * @param {number} index the column (1 or more) whose left border it moves
 * @param {string} name the column's name, for its label
 */
export function columnResizer(columns, index, name) {
  return html`<div
    class="col-resize"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    aria-label=${`Resize ${name} column`}
    aria-valuenow=${() => columns.width(index)}
    aria-valuemin=${MIN_COLUMN}
    title="Drag, or use the arrow keys, to resize. Double-click to reset."
    @pointerdown=${(/** @type {PointerEvent} */ e) => columns.drag(index, e)}
    @keydown=${(/** @type {KeyboardEvent} */ e) => columns.keys(index, e)}
    @dblclick=${columns.reset}
  ></div>`;
}
