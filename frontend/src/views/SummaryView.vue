<script setup lang="ts">
import { computed } from 'vue'
import { CalendarClock, CircleCheck, FilePlus2, Pencil } from 'lucide-vue-next'
import { useSearch } from '@/api/queries'
import type { Card } from '@/api/types'
import Avatar from '@/components/Avatar.vue'
import PriorityIcon from '@/components/PriorityIcon.vue'
import TypeIcon from '@/components/TypeIcon.vue'

const props = defineProps<{ org: string; space: string }>()
const issues = useSearch(() => props.org, () => ({ spaces: [props.space] }), 2000)
const all = computed<Card[]>(() => issues.data.value ?? [])
const DAY = 86_400_000
const weekAgo = Date.now() - 7 * DAY, weekAhead = Date.now() + 7 * DAY
const since = (d: string | null) => !!d && new Date(d).getTime() >= weekAgo

const stats = computed(() => [
  { icon: CircleCheck, n: all.value.filter((c) => c.status.category === 'done' && since(c.resolved_at)).length, label: 'completed', hint: 'in the last 7 days' },
  { icon: Pencil, n: all.value.filter((c) => since(c.updated_at)).length, label: 'updated', hint: 'in the last 7 days' },
  { icon: FilePlus2, n: all.value.filter((c) => since(c.created_at)).length, label: 'created', hint: 'in the last 7 days' },
  { icon: CalendarClock, n: all.value.filter((c) => c.due_date && c.status.category !== 'done' && new Date(c.due_date).getTime() <= weekAhead && new Date(c.due_date).getTime() >= Date.now() - DAY).length, label: 'due soon', hint: 'in the next 7 days' },
])

// Status overview: a donut by status, coloured by category.
const tones: Record<string, string[]> = { todo: ['var(--c-slate)', 'var(--border-bold)', 'var(--subtlest)'], in_progress: ['var(--bar-prog)', 'var(--c-orange)', 'var(--c-purple)'], done: ['var(--c-green)', 'var(--c-teal)', 'var(--c-yellow)'] }
const statuses = computed(() => {
  const m = new Map<string, { name: string; category: string; n: number }>()
  for (const c of all.value) { const s = m.get(c.status.name) ?? { name: c.status.name, category: c.status.category, n: 0 }; s.n++; m.set(c.status.name, s) }
  const order = { todo: 0, in_progress: 1, done: 2 } as Record<string, number>
  const used: Record<string, number> = {}
  return [...m.values()].sort((a, b) => order[a.category]! - order[b.category]! || b.n - a.n)
    .map((s) => ({ ...s, color: tones[s.category]![(used[s.category] = (used[s.category] ?? -1) + 1) % 3]! }))
})
const R = 70, C = 2 * Math.PI * R
const arcs = computed(() => {
  let off = 0
  const total = all.value.length || 1
  return statuses.value.map((s) => { const len = (s.n / total) * C; const a = { ...s, dash: `${Math.max(len - 2, 0.01)} ${C}`, off: -off }; off += len; return a })
})

const prioOrder = ['Highest', 'High', 'Medium', 'Low', 'Lowest']
const priorities = computed(() => {
  const m = new Map<string, number>()
  for (const c of all.value) m.set(c.priority ?? 'None', (m.get(c.priority ?? 'None') ?? 0) + 1)
  const names = [...prioOrder.filter((p) => m.has(p)), ...[...m.keys()].filter((p) => !prioOrder.includes(p))]
  return names.map((name) => ({ name, n: m.get(name) ?? 0 }))
})
const prioMax = computed(() => Math.max(1, ...priorities.value.map((p) => p.n)))
const prioColor = (p: string) => ({ Highest: 'var(--c-red)', High: 'var(--c-pink)', Medium: 'var(--c-orange)', Low: 'var(--c-blue)', Lowest: 'var(--c-cyan)' } as Record<string, string>)[p] ?? 'var(--c-slate)'

const share = <T extends { n: number }>(rows: Map<string, T>) => [...rows].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => ({ key: k, ...v, pct: Math.round((100 * v.n) / (all.value.length || 1)) }))
const types = computed(() => {
  const m = new Map<string, { n: number }>()
  for (const c of all.value) m.set(c.type, { n: (m.get(c.type)?.n ?? 0) + 1 })
  return share(m)
})
const workload = computed(() => {
  const m = new Map<string, { n: number; person: Card['assignee'] }>()
  for (const c of all.value) { const k = c.assignee?.id ?? ''; m.set(k, { n: (m.get(k)?.n ?? 0) + 1, person: c.assignee }) }
  return share(m)
})
const epics = computed(() => {
  const m = new Map<string, { title: string; done: number; prog: number; n: number }>()
  for (const c of all.value) {
    if (c.hierarchy_level !== 0 || !c.parent) continue
    const e = m.get(c.parent.key) ?? { title: c.parent.title, done: 0, prog: 0, n: 0 }
    e.n++; if (c.status.category === 'done') e.done++; else if (c.status.category === 'in_progress') e.prog++
    m.set(c.parent.key, e)
  }
  return [...m].map(([key, e]) => ({ key, ...e }))
})
</script>

<template>
  <div class="overflow-y-auto px-6 py-5 max-sm:px-4">
    <p v-if="issues.isError.value" class="text-danger">{{ issues.error.value?.message }}</p>
    <div class="mb-4 grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
      <div v-for="s in stats" :key="s.label" class="flex items-center gap-3 rounded-xl border border-border bg-raised p-4 shadow-raised">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-selected text-selected-text"><component :is="s.icon" :size="20" /></span>
        <div><div class="font-semibold text-text">{{ s.n }} {{ s.label }}</div><div class="text-sm text-subtle">{{ s.hint }}</div></div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
      <section class="rounded-xl border border-border bg-raised p-6 shadow-raised">
        <h2 class="text-base font-semibold text-text">Status overview</h2>
        <p class="mb-4 text-sm text-subtle">Get a snapshot of the status of your work items.</p>
        <div class="flex items-center gap-8 max-sm:flex-col">
          <svg viewBox="0 0 180 180" class="size-48 shrink-0" role="img" :aria-label="`${all.length} work items by status`">
            <circle cx="90" cy="90" :r="R" fill="none" style="stroke: var(--bar-todo)" stroke-width="18" stroke-linecap="butt" />
            <circle v-for="a in arcs" :key="a.name" cx="90" cy="90" :r="R" fill="none" :style="{ stroke: a.color }" stroke-width="18" stroke-linecap="butt" :stroke-dasharray="a.dash" :stroke-dashoffset="a.off" transform="rotate(-90 90 90)">
              <title>{{ a.name }}: {{ a.n }}</title>
            </circle>
            <text x="90" y="88" text-anchor="middle" class="fill-[var(--text)] text-[28px] font-semibold">{{ all.length }}</text>
            <text x="90" y="110" text-anchor="middle" class="fill-[var(--subtle)] text-[12px]">Total work items</text>
          </svg>
          <ul class="space-y-2 text-sm">
            <li v-for="s in statuses" :key="s.name" class="flex items-center gap-2"><span class="size-3 rounded-[3px]" :style="{ background: s.color }" /><span class="text-text">{{ s.name }}: {{ s.n }}</span></li>
          </ul>
        </div>
      </section>

      <section class="rounded-xl border border-border bg-raised p-6 shadow-raised">
        <h2 class="text-base font-semibold text-text">Priority breakdown</h2>
        <p class="mb-4 text-sm text-subtle">Get a holistic view of how work is being prioritized.</p>
        <div class="flex h-48 items-end gap-4 border-b border-border pb-px">
          <div v-for="p in priorities" :key="p.name" class="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span class="text-xs text-subtle">{{ p.n }}</span>
            <div class="w-full max-w-14 rounded-t-md" :style="{ height: `${(p.n / prioMax) * 85}%`, background: prioColor(p.name) }" :title="`${p.name}: ${p.n}`" />
          </div>
        </div>
        <div class="mt-2 flex gap-4">
          <div v-for="p in priorities" :key="p.name" class="flex flex-1 items-center justify-center gap-1 text-xs text-subtle"><PriorityIcon :priority="p.name" :size="14" />{{ p.name }}</div>
        </div>
      </section>

      <section class="rounded-xl border border-border bg-raised p-6 shadow-raised">
        <h2 class="text-base font-semibold text-text">Types of work</h2>
        <p class="mb-4 text-sm text-subtle">Get a breakdown of work items by their types.</p>
        <div class="grid grid-cols-[minmax(0,140px)_1fr] items-center gap-x-4 gap-y-3 text-sm">
          <span class="text-xs font-semibold text-subtle">Type</span><span class="text-xs font-semibold text-subtle">Distribution</span>
          <template v-for="t in types" :key="t.key">
            <span class="flex items-center gap-2 text-text"><TypeIcon :type="t.key" /> {{ t.key }}</span>
            <div class="h-6 overflow-hidden rounded-md bg-neutral" :title="`${t.n} work items`"><div class="flex h-full items-center rounded-md px-2 text-xs font-semibold text-[var(--on-accent)]" style="background: var(--brand)" :style="{ width: `${Math.max(t.pct, 8)}%` }">{{ t.pct }}%</div></div>
          </template>
        </div>
      </section>

      <section class="rounded-xl border border-border bg-raised p-6 shadow-raised">
        <h2 class="text-base font-semibold text-text">Team workload</h2>
        <p class="mb-4 text-sm text-subtle">Monitor the capacity of your team.</p>
        <div class="grid grid-cols-[minmax(0,180px)_1fr] items-center gap-x-4 gap-y-3 text-sm">
          <span class="text-xs font-semibold text-subtle">Assignee</span><span class="text-xs font-semibold text-subtle">Work distribution</span>
          <template v-for="w in workload" :key="w.key">
            <span class="flex min-w-0 items-center gap-2 text-text"><Avatar :person="w.person" :size="24" /><span class="truncate">{{ w.person?.display_name ?? 'Unassigned' }}</span></span>
            <div class="h-6 overflow-hidden rounded-md bg-neutral" :title="`${w.n} work items`"><div class="flex h-full items-center rounded-md px-2 text-xs font-semibold text-[var(--on-accent)]" style="background: var(--brand-2)" :style="{ width: `${Math.max(w.pct, 8)}%` }">{{ w.pct }}%</div></div>
          </template>
        </div>
      </section>

      <section v-if="epics.length" class="rounded-xl border border-border bg-raised p-6 shadow-raised lg:col-span-2">
        <h2 class="text-base font-semibold text-text">Epic progress</h2>
        <p class="mb-4 text-sm text-subtle">See how your epics are progressing at a glance.</p>
        <div class="space-y-3">
          <div v-for="e in epics" :key="e.key" class="grid grid-cols-[minmax(0,240px)_1fr] items-center gap-4 text-sm">
            <RouterLink :to="{ query: { issue: e.key } }" class="flex min-w-0 items-center gap-2"><TypeIcon type="Epic" /><span class="truncate text-text hover:underline">{{ e.title }}</span></RouterLink>
            <div class="flex h-6 overflow-hidden rounded-md" style="background: var(--bar-todo)" :title="`${e.done} done, ${e.prog} in progress, ${e.n - e.done - e.prog} to do`">
              <div class="flex items-center px-1.5 text-xs font-semibold text-[var(--on-accent)]" style="background: var(--bar-done)" :style="{ width: `${(100 * e.done) / e.n}%` }">{{ e.done ? Math.round((100 * e.done) / e.n) + '%' : '' }}</div>
              <div style="background: var(--bar-prog)" :style="{ width: `${(100 * e.prog) / e.n}%` }" />
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
