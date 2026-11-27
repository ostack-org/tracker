<script setup lang="ts">
// A Gantt timeline of projects. Expanding a project loads its work items and
// nests them as in the space hierarchy: epics, then stories and tasks, then
// sub-tasks. Drag a bar to move it, drag an edge to change one date, click
// an empty row to give it dates.
import { useQueries, useQueryClient } from '@tanstack/vue-query'
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Diamond } from 'lucide-vue-next'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError, patch } from '@/api/client'
import { fetchItems, org as orgPath } from '@/api/queries'
import type { Project, ProjectItem } from '@/api/types'
import StatusPill from '../StatusPill.vue'
import TypeIcon from '../TypeIcon.vue'
import PlanIcon from './PlanIcon.vue'
import PlanStatus from './PlanStatus.vue'

const props = withDefaults(defineProps<{ org: string; projects: Project[]; editable?: boolean; open?: string[] }>(), { editable: true })
const route = useRoute(), router = useRouter()
const qc = useQueryClient()

// --- dates as UTC day numbers ---
const DAY = 86_400_000
const parse = (s: string | null | undefined) => {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!) / DAY
}
const fmt = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const today = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / DAY)
const ymd = (n: number) => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: (d.getUTCDay() + 6) % 7 } }
const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / DAY
const longDate = (n: number) => new Date(n * DAY).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

// --- zoom ---
type Zoom = 'weeks' | 'months' | 'quarters'
const ZOOM = 'timeline-zoom'
const zoom = ref<Zoom>('months')
try { const z = localStorage.getItem(ZOOM); if (z === 'weeks' || z === 'months' || z === 'quarters') zoom.value = z } catch { /* private mode */ }
watch(zoom, (z) => { try { localStorage.setItem(ZOOM, z) } catch { /* private mode */ } })
const px = computed(() => ({ weeks: 28, months: 8, quarters: 3 })[zoom.value])

// --- expansion and items ---
const expanded = ref<Record<string, boolean>>(Object.fromEntries((props.open ?? []).map((id) => [id, true])))
watch(() => props.open, (ids) => ids?.forEach((id) => (expanded.value[id] ??= true)))
const openProjects = computed(() => props.projects.filter((p) => expanded.value[p.id]).map((p) => p.id))
const itemQueries = useQueries({
  queries: computed(() => openProjects.value.map((id) => ({ queryKey: ['project-items', props.org, id], queryFn: () => fetchItems(props.org, id) }))),
})
const items = computed(() => {
  const out: Record<string, ProjectItem[] | undefined> = {}
  openProjects.value.forEach((id, i) => (out[id] = itemQueries.value[i]?.data))
  return out
})

// --- local edits while a save is in flight ---
const pending = ref<Record<string, { start: number | null; end: number | null }>>({})

type Row = {
  id: string; kind: 'project' | 'item'; depth: number; project: Project; item?: ProjectItem
  kids: boolean; open: boolean; start: number | null; end: number | null; loading?: boolean
}
const rows = computed(() => {
  const out: Row[] = []
  for (const p of props.projects) {
    const open = !!expanded.value[p.id]
    const its = items.value[p.id]
    const d = pending.value[p.id] ?? { start: parse(p.start_date), end: parse(p.target_date) }
    out.push({ id: p.id, kind: 'project', depth: 0, project: p, kids: true, open, ...d, loading: open && !its })
    if (!open || !its) continue
    const ids = new Set(its.map((i) => i.id))
    const kids = new Map<string, ProjectItem[]>()
    const roots: ProjectItem[] = []
    for (const i of its) {
      if (i.parent_id && ids.has(i.parent_id)) kids.set(i.parent_id, [...(kids.get(i.parent_id) ?? []), i])
      else roots.push(i)
    }
    const walk = (list: ProjectItem[], depth: number) => {
      for (const i of list) {
        const k = kids.get(i.id) ?? []
        const o = expanded.value[i.id] ?? false
        const e = pending.value[i.id] ?? { start: parse(i.start_date), end: parse(i.due_date) }
        out.push({ id: i.id, kind: 'item', depth, project: p, item: i, kids: k.length > 0, open: o, ...e })
        if (o) walk(k, depth + 1)
      }
    }
    walk(roots, 1)
  }
  return out
})
const allOpen = computed(() => rows.value.filter((r) => r.kids).every((r) => r.open))
async function toggleAll() {
  if (allOpen.value) { expanded.value = {}; return }
  // Open projects first; once their items load, open every parent too.
  props.projects.forEach((p) => (expanded.value[p.id] = true))
  const lists = await Promise.all(props.projects.map((p) => qc.fetchQuery({ queryKey: ['project-items', props.org, p.id], queryFn: () => fetchItems(props.org, p.id) })))
  lists.flat().forEach((i) => { if (i.parent_id) expanded.value[i.parent_id] = true })
}

// --- range ---
const range = computed(() => {
  const ds: number[] = [today]
  for (const p of props.projects) {
    for (const s of [p.start_date, p.target_date, ...p.milestones.map((m) => m.target_date)]) { const n = parse(s); if (n !== null) ds.push(n) }
  }
  for (const list of Object.values(items.value)) for (const i of list ?? []) for (const s of [i.start_date, i.due_date]) { const n = parse(s); if (n !== null) ds.push(n) }
  const lo = Math.min(...ds, today - 30), hi = Math.max(...ds, today + 120)
  const a = ymd(lo - 21), b = ymd(hi + 60)
  const start = zoom.value === 'quarters' ? monthStart(a.y, a.m - (a.m % 3)) : monthStart(a.y, a.m)
  const end = monthStart(b.y, b.m + 1)
  return { start, days: end - start }
})
const width = computed(() => range.value.days * px.value)
const x = (n: number) => (n - range.value.start) * px.value

const header = computed(() => {
  const { start, days } = range.value
  const end = start + days
  const top: { left: number; width: number; label: string }[] = []
  const bottom: { left: number; width: number; label: string }[] = []
  const months: { s: number; e: number; y: number; m: number }[] = []
  for (let { y, m } = ymd(start); monthStart(y, m) < end; m++) {
    const s = monthStart(y, m), e = monthStart(y, m + 1)
    months.push({ s, e, y: ymd(s).y, m: ymd(s).m })
  }
  const name = (m: number, y: number, long: boolean) => new Date(Date.UTC(y, m, 1)).toLocaleDateString(undefined, { month: long ? 'long' : 'short', year: m === 0 || long ? 'numeric' : undefined, timeZone: 'UTC' })
  if (zoom.value === 'quarters') {
    for (const mo of months) {
      if (mo.m % 3 === 0) top.push({ left: x(mo.s), width: (monthStart(mo.y, mo.m + 3) - mo.s) * px.value, label: `Q${mo.m / 3 + 1} ${mo.y}` })
      bottom.push({ left: x(mo.s), width: (mo.e - mo.s) * px.value, label: name(mo.m, mo.y, false).replace(/\s\d{4}$/, '') })
    }
  } else {
    for (const mo of months) top.push({ left: x(mo.s), width: (mo.e - mo.s) * px.value, label: name(mo.m, mo.y, zoom.value === 'weeks') })
    let d = start + ((7 - ymd(start).wd) % 7)
    for (; d < end; d += 7) bottom.push({ left: x(d), width: 7 * px.value, label: String(ymd(d).d) })
  }
  return { top, bottom }
})

// --- scrolling ---
const scroller = ref<HTMLElement>()
const LEFT = 440 // the work item and status columns
function scrollToToday(smooth = false) {
  const el = scroller.value
  if (el) el.scrollTo({ left: Math.max(0, x(today) - (el.clientWidth - LEFT) / 3), behavior: smooth ? 'smooth' : 'auto' })
}
onMounted(() => scrollToToday())
watch(zoom, () => requestAnimationFrame(() => scrollToToday()))

// --- dragging ---
type Drag = { row: Row; mode: 'move' | 'start' | 'end'; x0: number; start: number; end: number; moved: boolean }
const drag = ref<Drag | null>(null)
const error = ref('')
function down(e: PointerEvent, row: Row, mode: Drag['mode']) {
  if (!props.editable || row.start === null && row.end === null || e.button !== 0) return
  const s = row.start ?? row.end!, en = row.end ?? row.start!
  drag.value = { row, mode, x0: e.clientX, start: s, end: en, moved: false }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up, { once: true })
  e.preventDefault()
}
function move(e: PointerEvent) {
  const d = drag.value
  if (!d) return
  const dx = Math.round((e.clientX - d.x0) / px.value)
  if (dx !== 0) d.moved = true
  let s = d.start, en = d.end
  if (d.mode === 'move') { s += dx; en += dx } else if (d.mode === 'start') { s = Math.min(s + dx, en) } else { en = Math.max(en + dx, s) }
  pending.value[d.row.id] = { start: s, end: en }
}
async function up() {
  window.removeEventListener('pointermove', move)
  const d = drag.value
  drag.value = null
  if (!d) return
  const next = pending.value[d.row.id]
  if (!d.moved || !next) { delete pending.value[d.row.id]; if (!d.moved) openRow(d.row); return }
  await save(d.row, next.start!, next.end!)
}
async function save(row: Row, start: number, end: number) {
  pending.value[row.id] = { start, end }
  error.value = ''
  try {
    if (row.kind === 'project') {
      await patch(`${orgPath(props.org)}/projects/${row.project.id}`, { start_date: fmt(start), target_date: fmt(end) })
      await Promise.all([qc.invalidateQueries({ queryKey: ['projects', props.org] }), qc.invalidateQueries({ queryKey: ['project', props.org] }), qc.invalidateQueries({ queryKey: ['initiative', props.org] })])
    } else {
      await patch(`${orgPath(props.org)}/issues/${row.item!.key}`, { start_date: fmt(start), due_date: fmt(end) })
      await Promise.all([qc.invalidateQueries({ queryKey: ['project-items', props.org, row.project.id] }), qc.invalidateQueries({ queryKey: ['issue', props.org, row.item!.key] })])
    }
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Could not change the dates.'
  } finally { delete pending.value[row.id] }
}

// Hovering an undated row shows where a click would put its bar.
const ghost = ref<{ id: string; day: number } | null>(null)
const ghostDays = (row: Row) => (row.kind === 'project' ? 28 : 7)
function hover(e: MouseEvent, row: Row) {
  if (!props.editable || row.start !== null || row.end !== null) { ghost.value = null; return }
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  ghost.value = { id: row.id, day: range.value.start + Math.floor((e.clientX - r.left) / px.value) }
}
function place(row: Row) {
  if (ghost.value?.id !== row.id) return
  const s = ghost.value.day
  ghost.value = null
  save(row, s, s + ghostDays(row) - 1)
}

function openRow(row: Row) {
  if (row.kind === 'project') router.push(`/${props.org}/projects/${row.project.id}`)
  else router.push({ query: { ...route.query, issue: row.item!.key } })
}
function toggle(row: Row) { expanded.value[row.id] = !row.open }

const barColor = (row: Row) => {
  if (row.kind === 'project') return row.project.color
  const c = row.item!.status.category
  return c === 'done' ? 'var(--bar-done)' : c === 'in_progress' ? 'var(--c-blue)' : 'var(--c-slate)'
}
const bar = (row: Row) => {
  const s = row.start ?? row.end!, e = row.end ?? row.start!
  return { left: `${x(s)}px`, width: `${Math.max(px.value, (e - s + 1) * px.value)}px` }
}
const barTitle = (row: Row) => {
  const s = row.start ?? row.end!, e = row.end ?? row.start!
  return `${row.kind === 'project' ? row.project.name : `${row.item!.key} ${row.item!.title}`}\n${longDate(s)} – ${longDate(e)}`
}
const doneShare = (row: Row) => (row.kind === 'project' && row.project.progress.total ? row.project.progress.done / row.project.progress.total : 0)

onBeforeUnmount(() => window.removeEventListener('pointermove', move))
</script>

<template>
  <div class="flex min-h-0 flex-col">
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <button class="btn btn-sm" @click="toggleAll">
        <component :is="allOpen ? ChevronsDownUp : ChevronsUpDown" :size="14" /> {{ allOpen ? 'Collapse all' : 'Expand all' }}
      </button>
      <button class="btn btn-sm" @click="scrollToToday(true)">Today</button>
      <div class="ml-auto flex rounded-md border border-border p-0.5" role="group" aria-label="Zoom">
        <button v-for="z in (['weeks', 'months', 'quarters'] as const)" :key="z" class="h-6 rounded px-2 text-xs font-medium"
          :class="zoom === z ? 'bg-selected text-selected-text' : 'text-subtle hover:bg-hover'" :aria-pressed="zoom === z" @click="zoom = z">
          {{ z[0]!.toUpperCase() + z.slice(1) }}
        </button>
      </div>
    </div>
    <p v-if="error" class="mb-2 text-sm text-danger" role="alert">{{ error }}</p>

    <div ref="scroller" class="timeline relative min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-surface" :class="drag && 'select-none'">
      <div class="relative" :style="{ width: `${LEFT + width}px` }">
        <!-- header -->
        <div class="sticky top-0 z-20 flex h-14 border-b border-border bg-surface">
          <div class="sticky left-0 z-10 flex shrink-0 items-end border-r border-border bg-surface text-xs font-medium text-subtlest" :style="{ width: `${LEFT}px` }">
            <div class="flex-1 px-3 pb-2">Work item</div><div class="w-[132px] px-3 pb-2">Status</div>
          </div>
          <div class="relative" :style="{ width: `${width}px` }">
            <div v-for="h in header.top" :key="`t${h.left}`" class="absolute top-0 h-7 truncate border-l border-border px-2 pt-1.5 text-xs font-semibold text-subtle" :style="{ left: `${h.left}px`, width: `${h.width}px` }">{{ h.label }}</div>
            <div v-for="h in header.bottom" :key="`b${h.left}`" class="absolute top-7 h-7 truncate border-l border-t border-border px-1.5 pt-1.5 text-[11px] text-subtlest" :style="{ left: `${h.left}px`, width: `${h.width}px` }">{{ h.label }}</div>
            <div class="absolute bottom-0 h-2 w-px bg-brand" :style="{ left: `${x(today) + px / 2}px` }" />
          </div>
        </div>

        <!-- grid lines and today -->
        <div class="pointer-events-none absolute bottom-0 top-14" :style="{ left: `${LEFT}px`, width: `${width}px` }">
          <div v-for="h in header.bottom" :key="`g${h.left}`" class="absolute inset-y-0 border-l border-border opacity-50" :style="{ left: `${h.left}px` }" />
          <div class="absolute inset-y-0 z-[5] w-0.5 -translate-x-1/2 bg-brand" :style="{ left: `${x(today) + px / 2}px` }" title="Today" />
        </div>

        <!-- rows -->
        <div v-for="row in rows" :key="row.id" class="group relative flex h-10 border-b border-border" :class="row.kind === 'project' && 'bg-sunken/40'">
          <div class="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-surface group-hover:bg-hover" :style="{ width: `${LEFT}px` }">
            <div class="flex min-w-0 flex-1 items-center gap-1.5 pr-2" :style="{ paddingLeft: `${8 + row.depth * 20}px` }">
              <button v-if="row.kids" class="btn btn-subtle btn-icon size-6! min-h-0! shrink-0 text-subtle" :aria-expanded="row.open"
                :aria-label="`${row.open ? 'Collapse' : 'Expand'} ${row.kind === 'project' ? row.project.name : row.item!.key}`" @click="toggle(row)">
                <component :is="row.open ? ChevronDown : ChevronRight" :size="16" />
              </button>
              <span v-else class="w-6 shrink-0" />
              <template v-if="row.kind === 'project'">
                <PlanIcon :icon="row.project.icon" :color="row.project.color" :size="20" />
                <button class="min-w-0 truncate text-left font-medium text-text hover:underline" @click="openRow(row)">{{ row.project.name }}</button>
                <span v-if="row.loading" class="text-xs text-subtlest">Loading…</span>
                <span v-else-if="row.open && !items[row.id]?.length" class="text-xs text-subtlest">No work items</span>
              </template>
              <template v-else>
                <TypeIcon :type="row.item!.type" />
                <button class="flex min-w-0 items-center gap-2 text-left hover:underline" @click="openRow(row)">
                  <span class="key shrink-0 text-subtle" :class="row.item!.status.category === 'done' && 'line-through'">{{ row.item!.key }}</span>
                  <span class="truncate text-text">{{ row.item!.title }}</span>
                </button>
              </template>
            </div>
            <div class="flex w-[132px] shrink-0 items-center px-3">
              <PlanStatus v-if="row.kind === 'project'" :status="row.project.status" class="max-w-full truncate" />
              <StatusPill v-else :name="row.item!.status.name" :category="row.item!.status.category" class="max-w-full truncate" />
            </div>
          </div>

          <div class="relative" :style="{ width: `${width}px` }" :class="editable && row.start === null && row.end === null && 'cursor-pointer'"
            @mousemove="hover($event, row)" @mouseleave="ghost = null" @click="place(row)">
            <div v-if="row.start !== null || row.end !== null" class="bar absolute top-2 h-6 overflow-hidden rounded-md shadow-raised"
              :class="[editable && 'cursor-grab active:cursor-grabbing', drag?.row.id === row.id && 'ring-2 ring-focus']"
              :style="{ ...bar(row), background: `color-mix(in srgb, ${barColor(row)} ${row.kind === 'project' ? 30 : 85}%, var(--surface))` }"
              :title="barTitle(row)" @pointerdown="down($event, row, 'move')">
              <div v-if="row.kind === 'project'" class="absolute inset-y-0 left-0" :style="{ width: `${doneShare(row) * 100}%`, background: row.project.color, opacity: 0.55 }" />
              <span class="relative block truncate px-2 text-xs leading-6 font-medium" :class="row.kind === 'project' ? 'text-text' : 'text-[var(--on-accent)]'">
                {{ row.kind === 'project' ? row.project.name : row.item!.title }}
              </span>
              <template v-if="editable">
                <span class="absolute inset-y-0 left-0 w-2 cursor-ew-resize" @pointerdown.stop="down($event, row, 'start')" />
                <span class="absolute inset-y-0 right-0 w-2 cursor-ew-resize" @pointerdown.stop="down($event, row, 'end')" />
              </template>
            </div>
            <div v-else-if="ghost?.id === row.id" class="pointer-events-none absolute top-2 h-6 rounded-md border border-dashed border-border-bold bg-hover"
              :style="{ left: `${x(ghost.day)}px`, width: `${ghostDays(row) * px}px` }" />
            <template v-if="row.kind === 'project'">
              <span v-for="m in row.project.milestones.filter((m) => m.target_date)" :key="m.id" class="absolute top-1/2 z-[6] -translate-x-1/2 -translate-y-1/2"
                :style="{ left: `${x(parse(m.target_date)!) + px / 2}px`, color: row.project.color }" :title="`${m.name}\n${longDate(parse(m.target_date)!)}`">
                <Diamond :size="14" fill="currentColor" stroke="var(--surface)" :stroke-width="2" />
              </span>
            </template>
          </div>
        </div>
        <div v-if="!projects.length" class="sticky left-0 p-10 text-center text-subtlest" :style="{ width: `${LEFT}px` }">No projects yet.</div>
      </div>
    </div>
  </div>
</template>
