// Drag a document onto a group (or between documents) to move it; drag group
// headers to reorder groups.
import { ref } from 'vue';
import { accepts, type DragItem } from '@/domain/documents/ordering';

export function useDocDrag(canEdit: () => boolean, move: (item: DragItem, target: string) => void) {
  const item = ref<DragItem | null>(null);
  const over = ref('');
  function start(e: DragEvent, dragged: DragItem) {
    if (!canEdit()) return e.preventDefault();
    item.value = dragged;
    e.dataTransfer!.effectAllowed = 'move';
    e.dataTransfer!.setData('text/plain', dragged.id);
  }
  function end() {
    item.value = null;
    over.value = '';
  }
  function enter(e: DragEvent, target: string) {
    if (!item.value || !accepts(target, item.value)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'move';
    over.value = target;
  }
  function drop() {
    const dragged = item.value,
      target = over.value;
    end();
    if (dragged && target) move(dragged, target);
  }
  return { item, over, start, end, enter, drop };
}
