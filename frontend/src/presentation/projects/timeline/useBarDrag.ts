// Drag a bar to move it, or an edge to change one date. A press without
// movement opens the row.
import { onBeforeUnmount, ref } from 'vue';
import {
  barDays,
  dragDates,
  isDated,
  type DragMode,
  type Row,
} from '@/domain/projects/timelineRows';
import type { useTimelineDates } from '@/application/projects/useTimelineDates';

interface Drag {
  row: Row;
  mode: DragMode;
  x0: number;
  start: number;
  end: number;
  moved: boolean;
}

export function useBarDrag(options: {
  editable: () => boolean;
  px: () => number;
  open: (row: Row) => void;
  dates: ReturnType<typeof useTimelineDates>;
}) {
  const { dates } = options;
  const drag = ref<Drag | null>(null);
  function down(e: PointerEvent, row: Row, mode: DragMode) {
    if (!options.editable() || !isDated(row) || e.button !== 0) return;
    drag.value = { row, mode, x0: e.clientX, ...barDays(row), moved: false };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    e.preventDefault();
  }
  function move(e: PointerEvent) {
    const d = drag.value;
    if (!d) return;
    const by = Math.round((e.clientX - d.x0) / options.px());
    if (by !== 0) d.moved = true;
    dates.preview(d.row.id, dragDates(d, d.mode, by));
  }
  async function up() {
    window.removeEventListener('pointermove', move);
    const d = drag.value;
    drag.value = null;
    if (!d) return;
    const next = dates.pending.value[d.row.id];
    if (!d.moved || !next) {
      dates.discard(d.row.id);
      if (!d.moved) options.open(d.row);
      return;
    }
    await dates.save(d.row, next.start!, next.end!);
  }
  onBeforeUnmount(() => window.removeEventListener('pointermove', move));
  return { drag, down };
}
