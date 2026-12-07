// @ts-check
// Drag a bar to move it, or an edge to change one date. A press without
// movement opens the row.
import { onCleanup, signal } from '@ostack/core/reactive/index.js';
import { barDays, dragDates, isDated } from '@/domain/projects/timelineRows.js';

/**
 * @typedef {import('@/domain/projects/timelineRows.js').Row} Row
 * @typedef {import('@/domain/projects/timelineRows.js').DragMode} DragMode
 * @typedef {{ row: Row, mode: DragMode, x0: number, start: number, end: number, moved: boolean }} Drag
 */

/**
 * @param {{ editable: () => boolean, px: () => number, open: (row: Row) => void, dates: ReturnType<typeof import('@/application/projects/useTimelineDates.js').useTimelineDates> }} options
 */
export function useBarDrag(options) {
  const { dates } = options;
  const drag = signal(/** @type {Drag | null} */ (null));
  /** @param {PointerEvent} e @param {Row} row @param {DragMode} mode */
  function down(e, row, mode) {
    if (!options.editable() || !isDated(row) || e.button !== 0) return;
    drag.set({ row, mode, x0: e.clientX, ...barDays(row), moved: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    e.preventDefault();
  }
  /** @param {PointerEvent} e */
  function move(e) {
    const d = drag.peek();
    if (!d) return;
    const by = Math.round((e.clientX - d.x0) / options.px());
    if (by !== 0) d.moved = true;
    dates.preview(d.row.id, dragDates(d, d.mode, by));
  }
  async function up() {
    window.removeEventListener('pointermove', move);
    const d = drag.peek();
    drag.set(null);
    if (!d) return;
    const next = dates.pending.peek()[d.row.id];
    if (!d.moved || !next) {
      dates.discard(d.row.id);
      if (!d.moved) options.open(d.row);
      return;
    }
    await dates.save(d.row, /** @type {number} */ (next.start), /** @type {number} */ (next.end));
  }
  onCleanup(() => window.removeEventListener('pointermove', move));
  return { drag, down };
}
