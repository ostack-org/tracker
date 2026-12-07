// @ts-check
// Drag a document onto a group (or between documents) to move it; drag group
// headers to reorder groups.
import { signal } from '@ostack/core/reactive/index.js';
import { accepts } from '@/domain/documents/ordering.js';

/**
 * @param {() => boolean} canEdit
 * @param {(item: import('@/domain/documents/ordering.js').DragItem, target: string) => void} move
 */
export function useDocDrag(canEdit, move) {
  const item = signal(/** @type {import('@/domain/documents/ordering.js').DragItem | null} */ (null));
  const over = signal('');
  /** @param {DragEvent} e @param {import('@/domain/documents/ordering.js').DragItem} dragged */
  function start(e, dragged) {
    if (!canEdit()) return e.preventDefault();
    item.set(dragged);
    const t = /** @type {DataTransfer} */ (e.dataTransfer);
    t.effectAllowed = 'move';
    t.setData('text/plain', dragged.id);
  }
  function end() {
    item.set(null);
    over.set('');
  }
  /** @param {DragEvent} e @param {string} target */
  function enter(e, target) {
    const dragged = item.peek();
    if (!dragged || !accepts(target, dragged)) return;
    e.preventDefault();
    /** @type {DataTransfer} */ (e.dataTransfer).dropEffect = 'move';
    over.set(target);
  }
  /** @param {Event} [e] */
  function drop(e) {
    e?.preventDefault();
    const dragged = item.peek();
    const target = over.peek();
    end();
    if (dragged && target) move(dragged, target);
  }
  return { item, over, start, end, enter, drop };
}
