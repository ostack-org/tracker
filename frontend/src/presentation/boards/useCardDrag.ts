// Native drag and drop over lists of cards: tracks what is dragged and where
// it would land, so a view can draw a drop marker and handle the drop.
import { ref } from 'vue';

export interface Drop {
  list: string;
  index: number;
}
export type CardDrag = ReturnType<typeof useCardDrag>;

export function useCardDrag() {
  const dragging = ref<string | null>(null); // card key
  const from = ref<string | null>(null); // list id
  const over = ref<Drop | null>(null);

  function start(e: DragEvent, key: string, list: string) {
    dragging.value = key;
    from.value = list;
    e.dataTransfer?.setData('text/plain', key);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  // The index among the list's cards (ignoring the dragged one) at the pointer.
  function move(e: DragEvent, list: string) {
    if (!dragging.value) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    const cards = [...el.querySelectorAll<HTMLElement>('[data-card]')].filter(
      (c) => c.dataset.card !== dragging.value,
    );
    let index = cards.length;
    for (const [i, c] of cards.entries()) {
      const r = c.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    if (over.value?.list !== list || over.value.index !== index) over.value = { list, index };
  }
  function leave(e: DragEvent) {
    const el = e.currentTarget as HTMLElement;
    if (!el.contains(e.relatedTarget as Node)) over.value = null;
  }
  function end() {
    dragging.value = null;
    from.value = null;
    over.value = null;
  }
  /** Ends the drag and says what was dropped where, if anything. */
  function take() {
    const key = dragging.value,
      source = from.value,
      at = over.value;
    end();
    return key && source && at ? { key, from: source, index: at.index } : null;
  }
  /** Whether the drop marker goes before this card (null: at the end of the list). */
  function markerAt(list: string, cards: { key: string }[], key: string | null) {
    if (over.value?.list !== list) return false;
    const rest = cards.filter((c) => c.key !== dragging.value);
    const i =
      key === null
        ? rest.length
        : key === dragging.value
          ? -1
          : rest.findIndex((c) => c.key === key);
    return over.value.index === i;
  }
  return { dragging, over, start, move, leave, end, take, markerAt };
}
