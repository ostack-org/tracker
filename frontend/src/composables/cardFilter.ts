// The board/backlog toolbar filters: text, assignees, types and parents.
import { computed, ref, type Ref } from 'vue'
import type { Card, Person } from '@/api/types'

export function useCardFilter(cards: Ref<Card[]>) {
  const text = ref(''), assignees = ref<string[]>([]), types = ref<string[]>([]), parents = ref<string[]>([])
  const people = computed(() => {
    const m = new Map<string, Person>()
    for (const c of cards.value) if (c.assignee) m.set(c.assignee.id, c.assignee)
    return [...m.values()].sort((a, b) => a.display_name.localeCompare(b.display_name))
  })
  const hasUnassigned = computed(() => cards.value.some((c) => !c.assignee))
  const typeOptions = computed(() => [...new Set(cards.value.map((c) => c.type))].sort().map((t) => ({ value: t, label: t })))
  const parentOptions = computed(() => {
    const m = new Map<string, string>()
    for (const c of cards.value) if (c.parent && c.hierarchy_level >= 0) m.set(c.parent.key, c.parent.title)
    return [...m].map(([value, label]) => ({ value, label }))
  })
  const active = computed(() => !!(text.value.trim() || assignees.value.length || types.value.length || parents.value.length))
  function match(c: Card) {
    const q = text.value.trim().toLowerCase()
    if (q && !c.title.toLowerCase().includes(q) && !c.key.toLowerCase().includes(q)) return false
    if (assignees.value.length && !assignees.value.includes(c.assignee?.id ?? 'none')) return false
    if (types.value.length && !types.value.includes(c.type)) return false
    if (parents.value.length && !(c.parent && parents.value.includes(c.parent.key))) return false
    return true
  }
  function toggleAssignee(id: string) {
    assignees.value = assignees.value.includes(id) ? assignees.value.filter((x) => x !== id) : [...assignees.value, id]
  }
  function clear() { text.value = ''; assignees.value = []; types.value = []; parents.value = [] }
  return { text, assignees, types, parents, people, hasUnassigned, typeOptions, parentOptions, active, match, toggleAssignee, clear }
}
