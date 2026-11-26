<script setup lang="ts">
// A table of work items, as in the list view.
import { ChevronDown, ChevronUp } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Card } from '@/api/types'
import { shortDate } from '@/lib/format'
import Avatar from './Avatar.vue'
import ParentChip from './ParentChip.vue'
import PriorityIcon from './PriorityIcon.vue'
import StatusPill from './StatusPill.vue'
import TypeIcon from './TypeIcon.vue'

const props = defineProps<{ cards: Card[]; empty?: string; showSpace?: boolean }>()
const route = useRoute(), router = useRouter()
const open = (key: string) => router.push({ query: { ...route.query, issue: key } })

type Col = 'key' | 'title' | 'status' | 'assignee' | 'priority' | 'updated' | 'due'
const sort = ref<{ by: Col; asc: boolean } | null>(null)
const prio: Record<string, number> = { Highest: 0, High: 1, Medium: 2, Low: 3, Lowest: 4 }
const statusOrder = { todo: 0, in_progress: 1, done: 2 }
function value(c: Card, by: Col): string | number {
  switch (by) {
        case 'key': { const [s, n] = c.key.split('-'); return `${s}-${String(n).padStart(8, '0')}` }
    case 'title': return c.title.toLowerCase()
    case 'status': return statusOrder[c.status.category] * 1000 + c.status.name.charCodeAt(0)
    case 'assignee': return c.assignee?.display_name.toLowerCase() ?? '￿'
    case 'priority': return prio[c.priority ?? ''] ?? 9
    case 'updated': return c.updated_at
    case 'due': return c.due_date ?? '￿'
  }
}
const rows = computed(() => {
  const s = sort.value
  if (!s) return props.cards
  return [...props.cards].sort((a, b) => { const x = value(a, s.by), y = value(b, s.by); return (x < y ? -1 : x > y ? 1 : 0) * (s.asc ? 1 : -1) })
})
function by(c: Col) { sort.value = sort.value?.by === c ? (sort.value.asc ? { by: c, asc: false } : null) : { by: c, asc: c !== 'updated' } }
const cols: { id: Col; label: string; cls: string }[] = [
  { id: 'key', label: 'Key', cls: 'w-32 pl-4' }, { id: 'title', label: 'Summary', cls: 'min-w-72' },
  { id: 'status', label: 'Status', cls: 'w-36' }, { id: 'assignee', label: 'Assignee', cls: 'w-48' }, { id: 'due', label: 'Due date', cls: 'w-28' },
  { id: 'priority', label: 'Priority', cls: 'w-28' }, { id: 'updated', label: 'Updated', cls: 'w-32' },
]
</script>

<template>
  <div class="overflow-auto">
    <table class="w-full min-w-[960px] border-collapse text-sm">
      <thead class="sticky top-0 z-10 bg-surface">
        <tr>
          <th v-for="c in cols" :key="c.id" class="table-head" :class="c.cls">
            <button type="button" class="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-hover" @click="by(c.id)">
              {{ c.label }}
              <component :is="sort?.asc ? ChevronUp : ChevronDown" v-if="sort?.by === c.id" :size="14" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in rows" :key="c.id" class="group h-11 cursor-pointer border-b border-border/60 hover:bg-hover" @click="open(c.key)">
          <td class="pl-4 pr-3"><div class="flex items-center gap-2"><TypeIcon :type="c.type" /><span class="key text-subtlest group-hover:text-subtle" :class="c.status.category === 'done' && 'line-through'">{{ c.key }}</span></div></td>
          <td class="px-3">
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate font-medium" :class="c.status.category === 'done' ? 'text-subtle' : 'text-text'">{{ c.title }}</span>
              <ParentChip v-if="c.parent" :parent="c.parent" class="max-w-48 shrink-0" />
            </div>
          </td>
          <td class="px-3"><StatusPill :name="c.status.name" :category="c.status.category" /></td>
          <td class="px-3"><div class="flex items-center gap-2"><Avatar :person="c.assignee" :size="20" /><span class="truncate text-subtle" :class="!c.assignee && 'text-subtlest'">{{ c.assignee?.display_name ?? 'Unassigned' }}</span></div></td>
          <td class="whitespace-nowrap px-3 text-subtle">{{ c.due_date ? shortDate(c.due_date) : '' }}</td>
          <td class="px-3"><div v-if="c.priority" class="flex items-center gap-1.5 text-subtle"><PriorityIcon :priority="c.priority" :size="14" /> {{ c.priority }}</div></td>
          <td class="whitespace-nowrap px-3 text-subtle">{{ shortDate(c.updated_at) }}</td>
        </tr>
        <tr v-if="!rows.length"><td :colspan="cols.length" class="p-10 text-center text-subtlest">{{ empty ?? 'No work items' }}</td></tr>
      </tbody>
    </table>
  </div>
</template>
