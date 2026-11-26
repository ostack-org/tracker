// Native drag and drop over lists of cards: tracks what is dragged and where
// it would land, so a view can draw a drop marker and handle the drop.
import { ref } from 'vue'

export interface Drop { list: string; index: number }

export function useCardDrag() {
  const dragging = ref<string | null>(null) // card key
  const from = ref<string | null>(null) // list id
  const over = ref<Drop | null>(null)

  function start(e: DragEvent, key: string, list: string) {
    dragging.value = key
    from.value = list
    e.dataTransfer?.setData('text/plain', key)
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
  }
  // The index among the list's cards (ignoring the dragged one) at the pointer.
  function move(e: DragEvent, list: string) {
    if (!dragging.value) return
    e.preventDefault()
    const el = e.currentTarget as HTMLElement
    const cards = [...el.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c.dataset.card !== dragging.value)
    let index = cards.length
    for (const [i, c] of cards.entries()) {
      const r = c.getBoundingClientRect()
      if (e.clientY < r.top + r.height / 2) { index = i; break }
    }
    if (over.value?.list !== list || over.value.index !== index) over.value = { list, index }
  }
  function leave(e: DragEvent) {
    const el = e.currentTarget as HTMLElement
    if (!el.contains(e.relatedTarget as Node)) over.value = null
  }
  function end() { dragging.value = null; from.value = null; over.value = null }

  // Where the card lands relative to its new neighbours, for the rank API.
  function neighbours<T extends { key: string }>(cards: T[], index: number): { before?: string; after?: string } {
    const rest = cards.filter((c) => c.key !== dragging.value)
    if (rest[index]) return { before: rest[index]!.key }
    if (rest[index - 1]) return { after: rest[index - 1]!.key }
    return {}
  }
  return { dragging, from, over, start, move, leave, end, neighbours }
}
