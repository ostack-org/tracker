<script setup lang="ts">
import { computed } from 'vue'
import type { Card, Field, FieldValue } from '@/api/types'
import Avatar from './Avatar.vue'
import ParentChip from './ParentChip.vue'
import PriorityIcon from './PriorityIcon.vue'
import TypeIcon from './TypeIcon.vue'
// A board card: type and key up top with the assignee, then the title, then
// a row of small outlined chips for the fields the board chose to show.
const props = withDefaults(defineProps<{ card: Card; showParent?: boolean; fields?: string[]; custom?: Field[] }>(), { fields: () => ['priority', 'due_date', 'parent'], custom: () => [] })
const overdue = (c: Card) => !!c.due_date && c.status.category !== 'done' && new Date(c.due_date) < new Date(new Date().toDateString())
const day = (d: string) => new Date(d.length === 10 ? `${d}T00:00` : d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

type Chip = { key: string; kind: 'priority' | 'due' | 'parent' | 'labels' | 'text'; text?: string; title?: string; labels?: string[] }
function show(f: Field, v: FieldValue | undefined): string | null {
  if (v == null || v === '' || v === false) return null
  const opt = (id: string) => f.options.find((o) => o.id === id)?.name ?? '?'
  switch (f.type) {
    case 'checkbox': return f.name
    case 'select': return opt(String(v))
    case 'multi_select': return Array.isArray(v) && v.length ? v.map(opt).join(', ') : null
    case 'date': return day(String(v))
    case 'number': {
      const label = f.options.find((o) => o.value === v)?.name // a scale step, like "M"
      if (label && label !== String(v)) return label
      return `${v} ${f.name.toLowerCase().includes('point') ? 'pts' : ''}`.trim()
    }
    case 'user': return null
    default: return String(v)
  }
}
const chips = computed(() => props.fields.flatMap((k): Chip[] => {
  const c = props.card
  if (k === 'priority') return c.priority ? [{ key: k, kind: 'priority' }] : []
  if (k === 'due_date') return c.due_date ? [{ key: k, kind: 'due' }] : []
  if (k === 'start_date') return c.start_date ? [{ key: k, kind: 'text', text: `Starts ${day(c.start_date)}` }] : []
  if (k === 'parent') return props.showParent && c.parent ? [{ key: k, kind: 'parent' }] : []
  if (k === 'labels') return c.labels?.length ? [{ key: k, kind: 'labels', labels: c.labels }] : []
  const f = props.custom.find((x) => x.id === k)
  const t = f && show(f, c.fields?.[k])
  return f && t ? [{ key: k, kind: 'text', text: t, title: f.name }] : []
}))
</script>

<template>
  <div class="group cursor-pointer rounded-xl border border-border bg-card px-3 pb-3 pt-2.5 transition hover:border-border-bold hover:bg-card-hover">
    <div class="mb-1.5 flex items-center gap-1.5">
      <TypeIcon :type="card.type" />
      <span class="key truncate text-subtlest" :class="card.status.category === 'done' && 'line-through'">{{ card.key }}</span>
      <span class="ml-auto" />
      <Avatar :person="card.assignee" :size="20" />
    </div>
    <div class="line-clamp-3 break-words text-[13px] font-medium leading-5" :class="card.status.category === 'done' ? 'text-subtle' : 'text-text'">{{ card.title }}</div>
    <div v-if="chips.length" class="mt-2.5 flex flex-wrap items-center gap-1.5">
      <template v-for="ch in chips" :key="ch.key">
        <span v-if="ch.kind === 'priority'" class="chip"><PriorityIcon :priority="card.priority" :size="12" />{{ card.priority }}</span>
        <span v-else-if="ch.kind === 'due'" class="chip" :class="overdue(card) && 'border-transparent! bg-danger-bg text-danger!'">{{ day(card.due_date!) }}</span>
        <ParentChip v-else-if="ch.kind === 'parent'" :parent="card.parent!" class="max-w-full" />
        <span v-for="l in ch.labels" v-else-if="ch.kind === 'labels'" :key="l" class="chip">{{ l }}</span>
        <span v-else class="chip max-w-full truncate" :title="ch.title">{{ ch.text }}</span>
      </template>
    </div>
  </div>
</template>
